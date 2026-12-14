ALTER TABLE public.inventory_transactions
    ADD COLUMN IF NOT EXISTS return_of_transaction_id uuid
        REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT;

ALTER TABLE public.inventory_transaction_items
    ADD COLUMN IF NOT EXISTS return_of_transaction_item_id uuid
        REFERENCES public.inventory_transaction_items(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_inventory_transactions_return_of
    ON public.inventory_transactions (return_of_transaction_id)
    WHERE return_of_transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_inventory_transaction_items_return_of
    ON public.inventory_transaction_items (return_of_transaction_item_id)
    WHERE return_of_transaction_item_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.post_material_return(
    p_issue_transaction_id uuid,
    p_reference_number text,
    p_notes text,
    p_created_by uuid,
    p_lines jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_transaction_id uuid;
    v_transaction_code text;
    v_issue record;
    v_issue_line record;
    v_inventory_item record;
    v_line jsonb;
    v_issue_item_id uuid;
    v_quantity numeric;
    v_returned_quantity numeric;
    v_previous_quantity numeric;
    v_new_quantity numeric;
    v_tracking_method text;
    v_item_length numeric;
    v_item_length_unit text;
    v_item_unit_cost numeric;
BEGIN
    IF p_created_by IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.app_users
        WHERE id = p_created_by
          AND status = 'approved'
          AND role IN ('admin', 'manager')
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '42501',
            MESSAGE = 'An approved administrator or manager is required.';
    END IF;

    IF p_issue_transaction_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'An original material issue is required.';
    END IF;

    SELECT id, transaction_code, job_id
    INTO v_issue
    FROM public.inventory_transactions
    WHERE id = p_issue_transaction_id
      AND transaction_type = 'ISSUE'
      AND status = 'POSTED'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select a posted material issue to return.';
    END IF;

    IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Return lines must be a JSON array.';
    END IF;

    IF jsonb_array_length(p_lines) < 1
       OR jsonb_array_length(p_lines) > 100 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A return must contain between 1 and 100 lines.';
    END IF;

    IF length(coalesce(p_reference_number, '')) > 100
       OR length(coalesce(p_notes, '')) > 2000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Return reference or notes exceed the allowed length.';
    END IF;

    v_transaction_code :=
        'RET-' ||
        to_char(clock_timestamp(), 'YYYYMMDD-HH24MISSMS') ||
        '-' ||
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

    INSERT INTO public.inventory_transactions (
        transaction_code,
        transaction_type,
        transaction_date,
        reference_number,
        job_id,
        return_of_transaction_id,
        status,
        notes,
        created_by
    )
    VALUES (
        v_transaction_code,
        'RETURN',
        now(),
        nullif(btrim(p_reference_number), ''),
        v_issue.job_id,
        v_issue.id,
        'POSTED',
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_transaction_id;

    FOR v_line IN
        SELECT value
        FROM jsonb_array_elements(p_lines)
        ORDER BY value->>'issue_item_id'
    LOOP
        v_item_length := NULL;
        v_item_length_unit := NULL;
        v_item_unit_cost := NULL;

        IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
           OR jsonb_typeof(v_line->'issue_item_id') IS DISTINCT FROM 'string'
           OR jsonb_typeof(v_line->'quantity') IS DISTINCT FROM 'number' THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Each return line needs an issue line and quantity.';
        END IF;

        v_issue_item_id := nullif(v_line->>'issue_item_id', '')::uuid;
        v_quantity := (v_line->>'quantity')::numeric;

        IF v_issue_item_id IS NULL
           OR v_quantity <= 0
           OR v_quantity > 10000000 THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'A return line contains an invalid issue line or quantity.';
        END IF;

        SELECT
            id,
            product_id,
            inventory_item_id,
            movement_type,
            quantity,
            length,
            length_unit,
            unit_cost
        INTO v_issue_line
        FROM public.inventory_transaction_items
        WHERE id = v_issue_item_id
          AND transaction_id = v_issue.id
        FOR UPDATE;

        IF NOT FOUND OR v_issue_line.movement_type <> 'OUT' THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'A selected line does not belong to this material issue.';
        END IF;

        SELECT tracking_method
        INTO v_tracking_method
        FROM public.products
        WHERE id = v_issue_line.product_id;

        IF v_tracking_method = 'INDIVIDUAL' THEN
            IF v_issue_line.inventory_item_id IS NULL
               OR v_issue_line.quantity <> 1
               OR v_quantity <> 1 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Return individual inventory pieces one at a time.';
            END IF;

            SELECT id, product_id, current_length, length_unit, unit_cost, status, voided_at
            INTO v_inventory_item
            FROM public.inventory_items
            WHERE id = v_issue_line.inventory_item_id
            FOR UPDATE;

            IF NOT FOUND
               OR v_inventory_item.product_id <> v_issue_line.product_id
               OR v_inventory_item.status <> 'ISSUED'
               OR v_inventory_item.voided_at IS NOT NULL THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'This individual piece is no longer available to return.';
            END IF;

            SELECT coalesce(sum(return_line.quantity), 0)
            INTO v_returned_quantity
            FROM public.inventory_transaction_items AS return_line
            JOIN public.inventory_transactions AS return_transaction
              ON return_transaction.id = return_line.transaction_id
            WHERE return_line.return_of_transaction_item_id = v_issue_line.id
              AND return_transaction.transaction_type = 'RETURN'
              AND return_transaction.status = 'POSTED';

            IF v_returned_quantity > 0 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'This individual piece has already been returned.';
            END IF;

            v_item_length := v_inventory_item.current_length;
            v_item_length_unit := v_inventory_item.length_unit;
            v_item_unit_cost := coalesce(
                v_inventory_item.unit_cost,
                v_issue_line.unit_cost
            );

            UPDATE public.inventory_items
            SET status = 'AVAILABLE'
            WHERE id = v_inventory_item.id;
        ELSIF v_tracking_method = 'BULK' THEN
            IF v_issue_line.inventory_item_id IS NOT NULL THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'The bulk issue line has an invalid inventory piece.';
            END IF;

            SELECT coalesce(sum(return_line.quantity), 0)
            INTO v_returned_quantity
            FROM public.inventory_transaction_items AS return_line
            JOIN public.inventory_transactions AS return_transaction
              ON return_transaction.id = return_line.transaction_id
            WHERE return_line.return_of_transaction_item_id = v_issue_line.id
              AND return_transaction.transaction_type = 'RETURN'
              AND return_transaction.status = 'POSTED';

            IF v_returned_quantity + v_quantity > v_issue_line.quantity THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'The return quantity cannot exceed the unreturned issue quantity.';
            END IF;
        ELSE
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'The material has an unsupported tracking method.';
        END IF;

        INSERT INTO public.inventory_balances (product_id, quantity)
        VALUES (v_issue_line.product_id, 0)
        ON CONFLICT (product_id) DO NOTHING;

        SELECT quantity
        INTO v_previous_quantity
        FROM public.inventory_balances
        WHERE product_id = v_issue_line.product_id
        FOR UPDATE;

        v_new_quantity := v_previous_quantity + v_quantity;
        UPDATE public.inventory_balances
        SET quantity = v_new_quantity,
            updated_at = now()
        WHERE product_id = v_issue_line.product_id;

        INSERT INTO public.stock_movements (
            product_id,
            movement_type,
            quantity,
            previous_quantity,
            new_quantity,
            notes,
            created_by
        )
        VALUES (
            v_issue_line.product_id,
            'IN',
            v_quantity,
            v_previous_quantity,
            v_new_quantity,
            'Material return ' || v_transaction_code || ' for issue ' || v_issue.transaction_code,
            p_created_by
        );

        INSERT INTO public.inventory_transaction_items (
            transaction_id,
            inventory_item_id,
            product_id,
            movement_type,
            quantity,
            length,
            length_unit,
            unit_cost,
            notes,
            return_of_transaction_item_id
        )
        VALUES (
            v_transaction_id,
            v_issue_line.inventory_item_id,
            v_issue_line.product_id,
            'IN',
            v_quantity,
            coalesce(v_item_length, v_issue_line.length),
            coalesce(v_item_length_unit, v_issue_line.length_unit),
            coalesce(v_item_unit_cost, v_issue_line.unit_cost),
            'Returned from issue ' || v_issue.transaction_code,
            v_issue_line.id
        );
    END LOOP;

    RETURN v_transaction_id;
END;
$$;

REVOKE ALL ON FUNCTION public.post_material_return(uuid, text, text, uuid, jsonb)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_material_return(uuid, text, text, uuid, jsonb)
    TO service_role;
