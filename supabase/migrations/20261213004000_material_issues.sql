ALTER TABLE public.inventory_transactions
    ADD COLUMN IF NOT EXISTS job_id uuid
        REFERENCES public.jobs(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_inventory_transactions_job
    ON public.inventory_transactions (job_id, transaction_date DESC)
    WHERE job_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.post_material_issue(
    p_job_id uuid,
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
    v_job record;
    v_line jsonb;
    v_product record;
    v_item record;
    v_product_id uuid;
    v_quantity numeric;
    v_issue_quantity numeric;
    v_unit_cost numeric;
    v_previous_quantity numeric;
    v_new_quantity numeric;
    v_item_ids uuid[];
    v_selected_count integer;
    v_seen_item_count integer;
    v_total_piece_count integer := 0;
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

    IF p_job_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A workshop job is required.';
    END IF;

    SELECT id, job_code, status
    INTO v_job
    FROM public.jobs
    WHERE id = p_job_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_job.status IN ('COMPLETED', 'CANCELLED') THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select an open workshop job.';
    END IF;

    IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Issue lines must be a JSON array.';
    END IF;

    IF jsonb_array_length(p_lines) < 1
       OR jsonb_array_length(p_lines) > 100 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'An issue must contain between 1 and 100 lines.';
    END IF;

    IF length(coalesce(p_reference_number, '')) > 100
       OR length(coalesce(p_notes, '')) > 2000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Issue reference or notes exceed the allowed length.';
    END IF;

    v_transaction_code :=
        'ISS-' ||
        to_char(clock_timestamp(), 'YYYYMMDD-HH24MISSMS') ||
        '-' ||
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

    INSERT INTO public.inventory_transactions (
        transaction_code,
        transaction_type,
        transaction_date,
        reference_number,
        job_id,
        status,
        notes,
        created_by
    )
    VALUES (
        v_transaction_code,
        'ISSUE',
        now(),
        nullif(btrim(p_reference_number), ''),
        p_job_id,
        'POSTED',
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_transaction_id;

    FOR v_line IN
        SELECT value
        FROM jsonb_array_elements(p_lines)
        ORDER BY value->>'product_id'
    LOOP
        IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
           OR jsonb_typeof(v_line->'product_id') IS DISTINCT FROM 'string' THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Each issue line needs a material.';
        END IF;

        v_product_id := nullif(v_line->>'product_id', '')::uuid;
        IF v_product_id IS NULL THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Select a valid material for every issue line.';
        END IF;

        SELECT id, tracking_method, cost_price
        INTO v_product
        FROM public.products
        WHERE id = v_product_id
          AND is_active = true
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'A selected material is missing or inactive.';
        END IF;

        IF v_product.tracking_method = 'INDIVIDUAL' THEN
            IF v_line ? 'quantity'
               OR jsonb_typeof(v_line->'inventory_item_ids') IS DISTINCT FROM 'array' THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Select the individual inventory pieces to issue.';
            END IF;

            SELECT array_agg(item_id::uuid)
            INTO v_item_ids
            FROM jsonb_array_elements_text(v_line->'inventory_item_ids')
                AS selected_items(item_id);

            IF v_item_ids IS NULL THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Select at least one available inventory piece.';
            END IF;

            v_selected_count := cardinality(v_item_ids);
            IF v_selected_count > 500 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'No more than 500 individual pieces can be issued on one line.';
            END IF;

            SELECT count(DISTINCT item_id)
            INTO v_seen_item_count
            FROM unnest(v_item_ids) AS selected_items(item_id);

            IF v_seen_item_count <> v_selected_count THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'An inventory piece cannot appear more than once in an issue.';
            END IF;

            v_seen_item_count := 0;
            FOR v_item IN
                SELECT
                    id,
                    product_id,
                    inventory_code,
                    item_type,
                    current_length,
                    length_unit,
                    status,
                    unit_cost,
                    voided_at
                FROM public.inventory_items
                WHERE id = ANY(v_item_ids)
                ORDER BY id
                FOR UPDATE
            LOOP
                IF v_item.product_id <> v_product_id
                   OR v_item.status <> 'AVAILABLE'
                   OR v_item.item_type NOT IN ('ORIGINAL', 'OFFCUT')
                   OR v_item.voided_at IS NOT NULL THEN
                    RAISE EXCEPTION USING
                        ERRCODE = '22023',
                        MESSAGE = 'One or more selected pieces are unavailable or belong to another material.';
                END IF;

                v_seen_item_count := v_seen_item_count + 1;
                INSERT INTO public.inventory_transaction_items (
                    transaction_id,
                    inventory_item_id,
                    product_id,
                    movement_type,
                    quantity,
                    length,
                    length_unit,
                    unit_cost,
                    notes
                )
                VALUES (
                    v_transaction_id,
                    v_item.id,
                    v_product_id,
                    'OUT',
                    1,
                    v_item.current_length,
                    v_item.length_unit,
                    coalesce(v_item.unit_cost, v_product.cost_price),
                    'Issued to job ' || v_job.job_code
                );
            END LOOP;

            IF v_seen_item_count <> v_selected_count THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'One or more selected inventory pieces no longer exist.';
            END IF;

            UPDATE public.inventory_items
            SET status = 'ISSUED'
            WHERE id = ANY(v_item_ids);

            v_issue_quantity := v_selected_count;
            v_total_piece_count := v_total_piece_count + v_selected_count;
            IF v_total_piece_count > 5000 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'An issue cannot contain more than 5000 individual pieces.';
            END IF;
        ELSIF v_product.tracking_method = 'BULK' THEN
            IF v_line ? 'inventory_item_ids'
               OR jsonb_typeof(v_line->'quantity') IS DISTINCT FROM 'number' THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Enter a quantity for the bulk material.';
            END IF;

            v_quantity := (v_line->>'quantity')::numeric;
            IF v_quantity <= 0 OR v_quantity > 10000000 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Bulk issue quantity is outside the allowed range.';
            END IF;

            v_issue_quantity := v_quantity;
            v_unit_cost := coalesce(v_product.cost_price, 0);

            INSERT INTO public.inventory_transaction_items (
                transaction_id,
                product_id,
                movement_type,
                quantity,
                unit_cost,
                notes
            )
            VALUES (
                v_transaction_id,
                v_product_id,
                'OUT',
                v_issue_quantity,
                v_unit_cost,
                'Issued to job ' || v_job.job_code
            );
        ELSE
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'The material has an unsupported tracking method.';
        END IF;

        INSERT INTO public.inventory_balances (product_id, quantity)
        VALUES (v_product_id, 0)
        ON CONFLICT (product_id) DO NOTHING;

        SELECT quantity
        INTO v_previous_quantity
        FROM public.inventory_balances
        WHERE product_id = v_product_id
        FOR UPDATE;

        IF v_previous_quantity < v_issue_quantity THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Available stock is lower than the requested issue quantity.';
        END IF;

        v_new_quantity := v_previous_quantity - v_issue_quantity;
        UPDATE public.inventory_balances
        SET quantity = v_new_quantity,
            updated_at = now()
        WHERE product_id = v_product_id;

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
            v_product_id,
            'OUT',
            v_issue_quantity,
            v_previous_quantity,
            v_new_quantity,
            'Material issue ' || v_transaction_code || ' for job ' || v_job.job_code,
            p_created_by
        );
    END LOOP;

    RETURN v_transaction_id;
END;
$$;

REVOKE ALL ON FUNCTION public.post_material_issue(uuid, text, text, uuid, jsonb)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_material_issue(uuid, text, text, uuid, jsonb)
    TO service_role;
