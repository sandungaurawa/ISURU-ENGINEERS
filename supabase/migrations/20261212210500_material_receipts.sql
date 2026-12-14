ALTER TABLE public.inventory_transactions
    ADD COLUMN IF NOT EXISTS supplier_id uuid;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'inventory_transactions_supplier_id_fkey'
          AND conrelid = 'public.inventory_transactions'::regclass
    ) THEN
        ALTER TABLE public.inventory_transactions
            ADD CONSTRAINT inventory_transactions_supplier_id_fkey
            FOREIGN KEY (supplier_id)
            REFERENCES public.suppliers(id)
            ON DELETE RESTRICT;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_inventory_transactions_supplier
    ON public.inventory_transactions (supplier_id)
    WHERE supplier_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.post_material_receipt(
    p_supplier_id uuid,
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
    v_line jsonb;
    v_product_id uuid;
    v_product record;
    v_quantity numeric;
    v_unit_cost numeric;
    v_length numeric;
    v_length_unit text;
    v_previous_quantity numeric;
    v_new_quantity numeric;
    v_piece_index integer;
    v_piece_id uuid;
    v_line_count integer := 0;
    v_piece_count integer := 0;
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

    IF p_supplier_id IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM public.suppliers
        WHERE id = p_supplier_id
          AND is_active = true
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The selected supplier is missing or inactive.';
    END IF;

    IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Receipt lines must be a JSON array.';
    END IF;

    v_line_count := jsonb_array_length(p_lines);

    IF v_line_count < 1 OR v_line_count > 100 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A receipt must contain between 1 and 100 lines.';
    END IF;

    IF length(coalesce(p_reference_number, '')) > 100
       OR length(coalesce(p_notes, '')) > 2000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Receipt reference or notes exceed the allowed length.';
    END IF;

    v_transaction_code :=
        'RCV-' ||
        to_char(clock_timestamp(), 'YYYYMMDD-HH24MISSMS') ||
        '-' ||
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

    INSERT INTO public.inventory_transactions (
        transaction_code,
        transaction_type,
        transaction_date,
        reference_number,
        supplier_id,
        status,
        notes,
        created_by
    )
    VALUES (
        v_transaction_code,
        'RECEIPT',
        now(),
        nullif(btrim(p_reference_number), ''),
        p_supplier_id,
        'POSTED',
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_transaction_id;

    FOR v_line IN
        SELECT value FROM jsonb_array_elements(p_lines)
    LOOP
        IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
           OR jsonb_typeof(v_line->'product_id') IS DISTINCT FROM 'string'
           OR jsonb_typeof(v_line->'quantity') IS DISTINCT FROM 'number'
           OR jsonb_typeof(v_line->'unit_cost') IS DISTINCT FROM 'number' THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Each receipt line needs a product, quantity, and unit cost.';
        END IF;

        v_product_id := nullif(v_line->>'product_id', '')::uuid;
        v_quantity := (v_line->>'quantity')::numeric;
        v_unit_cost := (v_line->>'unit_cost')::numeric;

        IF v_product_id IS NULL
           OR v_quantity <= 0
           OR v_quantity > 10000000
           OR v_unit_cost < 0
           OR v_unit_cost > 1000000000000 THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Receipt quantity or cost is outside the allowed range.';
        END IF;

        SELECT id, tracking_method, cost_price, length, length_unit, dimension_unit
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

        IF v_line ? 'unit_cost' THEN
            v_unit_cost := (v_line->>'unit_cost')::numeric;
        ELSE
            v_unit_cost := v_product.cost_price;
        END IF;

        IF v_unit_cost < 0 OR v_unit_cost > 1000000000000 THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Unit cost is outside the allowed range.';
        END IF;

        IF v_product.tracking_method = 'INDIVIDUAL' THEN
            IF v_quantity <> trunc(v_quantity) OR v_quantity > 500 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Individual materials must be received as a whole number of at most 500 pieces per line.';
            END IF;

            v_piece_count := v_piece_count + v_quantity::integer;
            IF v_piece_count > 5000 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'A receipt cannot create more than 5000 individual pieces.';
            END IF;

            IF jsonb_typeof(v_line->'length') = 'number' THEN
                v_length := (v_line->>'length')::numeric;
            ELSIF v_product.length IS NOT NULL THEN
                v_length := v_product.length;
            ELSE
                v_length := NULL;
            END IF;

            IF v_length IS NOT NULL AND v_length <= 0 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Piece length must be greater than zero.';
            END IF;

            v_length_unit := coalesce(
                nullif(btrim(v_line->>'length_unit'), ''),
                nullif(btrim(v_product.length_unit), ''),
                nullif(btrim(v_product.dimension_unit), '')
            );

            IF v_length IS NOT NULL AND (
                v_length_unit IS NULL
                OR lower(v_length_unit) NOT IN (
                    'mm', 'cm', 'm', 'meter', 'meters',
                    'in', 'inch', 'inches', 'ft', 'feet', 'foot'
                )
            ) THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'A supported length unit is required for measured pieces.';
            END IF;
        ELSIF v_product.tracking_method <> 'BULK' THEN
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

        v_new_quantity := v_previous_quantity + v_quantity;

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
            'IN',
            v_quantity,
            v_previous_quantity,
            v_new_quantity,
            'Material receipt ' || v_transaction_code,
            p_created_by
        );

        IF v_product.tracking_method = 'INDIVIDUAL' THEN
            FOR v_piece_index IN 1..v_quantity::integer
            LOOP
                INSERT INTO public.inventory_items (
                    inventory_code,
                    product_id,
                    item_type,
                    original_length,
                    current_length,
                    length_unit,
                    quantity,
                    status,
                    unit_cost,
                    received_at
                )
                VALUES (
                    'INV-' || replace(gen_random_uuid()::text, '-', ''),
                    v_product_id,
                    'ORIGINAL',
                    v_length,
                    v_length,
                    v_length_unit,
                    1,
                    'AVAILABLE',
                    v_unit_cost,
                    now()
                )
                RETURNING id INTO v_piece_id;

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
                    v_piece_id,
                    v_product_id,
                    'IN',
                    1,
                    v_length,
                    v_length_unit,
                    v_unit_cost,
                    nullif(btrim(v_line->>'notes'), '')
                );
            END LOOP;
        ELSE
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
                'IN',
                v_quantity,
                v_unit_cost,
                nullif(btrim(v_line->>'notes'), '')
            );
        END IF;
    END LOOP;

    RETURN v_transaction_id;
END;
$$;

REVOKE ALL ON FUNCTION public.post_material_receipt(uuid, text, text, uuid, jsonb)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_material_receipt(uuid, text, text, uuid, jsonb)
    TO service_role;
