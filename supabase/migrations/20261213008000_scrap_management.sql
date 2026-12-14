ALTER TABLE public.material_scrap
    ADD COLUMN IF NOT EXISTS sold_weight_kg numeric(12,3) NOT NULL DEFAULT 0;

ALTER TABLE public.material_scrap
    ADD COLUMN IF NOT EXISTS source_issue_item_id uuid
        REFERENCES public.inventory_transaction_items(id) ON DELETE RESTRICT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'material_scrap_sold_weight_check'
          AND conrelid = 'public.material_scrap'::regclass
    ) THEN
        ALTER TABLE public.material_scrap
            ADD CONSTRAINT material_scrap_sold_weight_check
            CHECK (sold_weight_kg >= 0 AND sold_weight_kg <= weight_kg);
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_material_scrap_source_issue
    ON public.material_scrap (source_issue_item_id)
    WHERE source_issue_item_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.material_scrap_sales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_code varchar(50) NOT NULL UNIQUE,
    scrap_id uuid NOT NULL
        REFERENCES public.material_scrap(id) ON DELETE RESTRICT,
    transaction_id uuid NOT NULL
        REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
    weight_kg numeric(12,3) NOT NULL CHECK (weight_kg > 0),
    selling_price_per_kg numeric(12,2) NOT NULL
        CHECK (selling_price_per_kg >= 0),
    total_value numeric(12,2) NOT NULL CHECK (total_value >= 0),
    buyer_name varchar(150),
    reference_number varchar(100),
    notes text,
    sold_by uuid NOT NULL REFERENCES public.app_users(id) ON DELETE RESTRICT,
    sold_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_material_scrap_sales_scrap
    ON public.material_scrap_sales (scrap_id, sold_at DESC);

ALTER TABLE public.material_scrap_sales ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.record_material_scrap(
    p_product_id uuid,
    p_weight_kg numeric,
    p_cost_per_kg numeric,
    p_selling_price_per_kg numeric,
    p_inventory_item_id uuid,
    p_source_issue_item_id uuid,
    p_issue_transaction_id uuid,
    p_notes text,
    p_created_by uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_scrap_id uuid;
    v_scrap_code text;
    v_transaction_id uuid;
    v_transaction_code text;
    v_usage_record_id uuid;
    v_usage_code text;
    v_issue_transaction_id uuid;
    v_issue record;
    v_issue_line record;
    v_product record;
    v_item record;
    v_previous_quantity numeric;
    v_new_quantity numeric;
    v_previous_usage numeric;
    v_previous_returns numeric;
    v_job_id uuid;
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

    IF p_product_id IS NULL
       OR p_weight_kg IS NULL
       OR p_weight_kg < 0.001
       OR p_weight_kg > 999999999.999
       OR p_cost_per_kg IS NULL
       OR p_cost_per_kg < 0
       OR p_cost_per_kg > 9999999999.99
       OR (p_selling_price_per_kg IS NOT NULL
           AND (p_selling_price_per_kg < 0
                OR p_selling_price_per_kg > 9999999999.99)) THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Enter a valid product, scrap weight, and prices.';
    END IF;

    IF p_inventory_item_id IS NOT NULL
       AND p_source_issue_item_id IS NOT NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Scrap can be linked to an inventory piece or a bulk issue line, not both.';
    END IF;

    IF p_source_issue_item_id IS NOT NULL
       AND p_issue_transaction_id IS NOT NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A bulk issue line already identifies its original issue.';
    END IF;

    IF length(coalesce(p_notes, '')) > 2000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Scrap notes exceed the allowed length.';
    END IF;

    IF p_source_issue_item_id IS NOT NULL THEN
        SELECT transaction_id
        INTO v_issue_transaction_id
        FROM public.inventory_transaction_items
        WHERE id = p_source_issue_item_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'The selected bulk issue line does not exist.';
        END IF;

        SELECT id, transaction_code, job_id
        INTO v_issue
        FROM public.inventory_transactions
        WHERE id = v_issue_transaction_id
          AND transaction_type = 'ISSUE'
          AND status = 'POSTED'
        FOR UPDATE;

        IF NOT FOUND OR v_issue.job_id IS NULL THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Select a posted bulk issue linked to a workshop job.';
        END IF;

        SELECT id, product_id, inventory_item_id, movement_type, quantity, unit_cost
        INTO v_issue_line
        FROM public.inventory_transaction_items
        WHERE id = p_source_issue_item_id
          AND transaction_id = v_issue.id
        FOR UPDATE;

        IF NOT FOUND
           OR v_issue_line.inventory_item_id IS NOT NULL
           OR v_issue_line.movement_type <> 'OUT' THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Select a valid bulk material issue line.';
        END IF;

        v_job_id := v_issue.job_id;
    ELSIF p_issue_transaction_id IS NOT NULL THEN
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
                MESSAGE = 'Select a posted material issue.';
        END IF;

        v_job_id := v_issue.job_id;
    END IF;

    SELECT id, tracking_method, unit, cost_price
    INTO v_product
    FROM public.products
    WHERE id = p_product_id
      AND is_active = true
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The selected material is inactive or missing.';
    END IF;

    IF p_source_issue_item_id IS NOT NULL THEN
        IF v_product.id <> v_issue_line.product_id
           OR v_product.tracking_method <> 'BULK'
           OR lower(btrim(v_product.unit)) NOT IN ('kg', 'kilogram', 'kilograms') THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Bulk scrap must be linked to an issued material measured in kilograms.';
        END IF;

        SELECT coalesce(sum(quantity), 0)
        INTO v_previous_usage
        FROM public.material_usage_items
        WHERE issue_item_id = v_issue_line.id;

        SELECT coalesce(sum(return_line.quantity), 0)
        INTO v_previous_returns
        FROM public.inventory_transaction_items AS return_line
        JOIN public.inventory_transactions AS return_transaction
          ON return_transaction.id = return_line.transaction_id
        WHERE return_line.return_of_transaction_item_id = v_issue_line.id
          AND return_transaction.transaction_type = 'RETURN'
          AND return_transaction.status = 'POSTED';

        IF v_previous_usage + v_previous_returns + p_weight_kg
           > v_issue_line.quantity THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Scrap weight exceeds the unreturned bulk issue quantity.';
        END IF;
    END IF;

    IF p_inventory_item_id IS NOT NULL THEN
        SELECT id, product_id, item_type, status, unit_cost, voided_at
        INTO v_item
        FROM public.inventory_items
        WHERE id = p_inventory_item_id
        FOR UPDATE;

        IF NOT FOUND
           OR v_item.product_id <> p_product_id
           OR v_item.item_type NOT IN ('ORIGINAL', 'OFFCUT')
           OR v_item.status NOT IN ('AVAILABLE', 'ISSUED')
           OR v_item.voided_at IS NOT NULL
           OR v_product.tracking_method <> 'INDIVIDUAL' THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Select an available or issued individual piece of this material.';
        END IF;

        IF v_item.status = 'ISSUED' THEN
            IF p_issue_transaction_id IS NULL THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Select the job issue associated with this issued piece.';
            END IF;

            IF v_issue.job_id IS NULL THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'The selected issue is not linked to a workshop job.';
            END IF;

            PERFORM 1
            FROM public.inventory_transaction_items
            WHERE transaction_id = v_issue.id
              AND inventory_item_id = v_item.id
              AND product_id = p_product_id
              AND movement_type = 'OUT'
              AND quantity = 1
            FOR UPDATE;

            IF NOT FOUND THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'The selected piece does not belong to this issue.';
            END IF;

            v_job_id := v_issue.job_id;
        ELSIF p_issue_transaction_id IS NOT NULL THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'An available stock piece cannot be linked to an issue.';
        END IF;
    ELSIF p_issue_transaction_id IS NOT NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select an individual inventory piece for an individual issue.';
    END IF;

    IF p_source_issue_item_id IS NOT NULL
       AND v_product.tracking_method <> 'BULK' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select a bulk issue line for bulk scrap.';
    END IF;

    v_scrap_code :=
        'SCR-' ||
        to_char(clock_timestamp(), 'YYYYMMDD-HH24MISSMS') ||
        '-' ||
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    v_transaction_code :=
        'SCR-' ||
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
        'SCRAP',
        now(),
        v_scrap_code,
        v_job_id,
        'POSTED',
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_transaction_id;

    INSERT INTO public.material_scrap (
        scrap_code,
        product_id,
        inventory_item_id,
        source_issue_item_id,
        transaction_id,
        weight_kg,
        status,
        cost_per_kg,
        selling_price_per_kg,
        total_selling_value,
        sold_weight_kg,
        notes,
        created_by
    )
    VALUES (
        v_scrap_code,
        p_product_id,
        p_inventory_item_id,
        p_source_issue_item_id,
        v_transaction_id,
        p_weight_kg,
        'AVAILABLE',
        p_cost_per_kg,
        p_selling_price_per_kg,
        0,
        0,
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_scrap_id;

    IF p_inventory_item_id IS NOT NULL THEN
        UPDATE public.inventory_items
        SET status = 'SCRAP'
        WHERE id = v_item.id;

        IF v_item.status = 'AVAILABLE' THEN
            INSERT INTO public.inventory_balances (product_id, quantity)
            VALUES (p_product_id, 0)
            ON CONFLICT (product_id) DO NOTHING;

            SELECT quantity
            INTO v_previous_quantity
            FROM public.inventory_balances
            WHERE product_id = p_product_id
            FOR UPDATE;

            IF v_previous_quantity < 1 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Available inventory balance does not contain this piece.';
            END IF;

            v_new_quantity := v_previous_quantity - 1;
            UPDATE public.inventory_balances
            SET quantity = v_new_quantity,
                updated_at = now()
            WHERE product_id = p_product_id;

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
                p_product_id,
                'OUT',
                1,
                v_previous_quantity,
                v_new_quantity,
                'Scrapped inventory piece ' || v_item.id || ' (' || v_scrap_code || ')',
                p_created_by
            );

            INSERT INTO public.inventory_transaction_items (
                transaction_id,
                inventory_item_id,
                product_id,
                movement_type,
                quantity,
                unit_cost,
                notes
            )
            VALUES (
                v_transaction_id,
                v_item.id,
                p_product_id,
                'OUT',
                1,
                v_item.unit_cost,
                'Scrapped inventory piece'
            );
        END IF;
    END IF;

    IF p_source_issue_item_id IS NOT NULL THEN
        v_usage_code :=
            'USE-' ||
            to_char(clock_timestamp(), 'YYYYMMDD-HH24MISSMS') ||
            '-' ||
            substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

        INSERT INTO public.material_usage_records (
            usage_code,
            issue_transaction_id,
            job_id,
            notes,
            created_by
        )
        VALUES (
            v_usage_code,
            v_issue.id,
            v_issue.job_id,
            'Scrap recorded as consumed material ' || v_scrap_code,
            p_created_by
        )
        RETURNING id INTO v_usage_record_id;

        INSERT INTO public.material_usage_items (
            usage_record_id,
            issue_item_id,
            product_id,
            quantity,
            unit_cost,
            total_cost
        )
        VALUES (
            v_usage_record_id,
            v_issue_line.id,
            p_product_id,
            p_weight_kg,
            coalesce(v_issue_line.unit_cost, v_product.cost_price, 0),
            p_weight_kg * coalesce(v_issue_line.unit_cost, v_product.cost_price, 0)
        );
    END IF;

    RETURN v_scrap_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.sell_material_scrap(
    p_scrap_id uuid,
    p_weight_kg numeric,
    p_selling_price_per_kg numeric,
    p_buyer_name text,
    p_reference_number text,
    p_notes text,
    p_sold_by uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_scrap record;
    v_sale_id uuid;
    v_sale_code text;
    v_transaction_id uuid;
    v_transaction_code text;
    v_price numeric;
    v_total_value numeric;
    v_sold_weight numeric;
BEGIN
    IF p_sold_by IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.app_users
        WHERE id = p_sold_by
          AND status = 'approved'
          AND role IN ('admin', 'manager')
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '42501',
            MESSAGE = 'An approved administrator or manager is required.';
    END IF;

    IF p_scrap_id IS NULL
       OR p_weight_kg IS NULL
       OR p_weight_kg < 0.001
       OR (p_selling_price_per_kg IS NOT NULL
           AND (p_selling_price_per_kg < 0
                OR p_selling_price_per_kg > 9999999999.99))
       OR length(coalesce(p_buyer_name, '')) > 150
       OR length(coalesce(p_reference_number, '')) > 100
       OR length(coalesce(p_notes, '')) > 2000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Enter valid scrap sale details.';
    END IF;

    SELECT id, scrap_code, weight_kg, sold_weight_kg, status,
           selling_price_per_kg
    INTO v_scrap
    FROM public.material_scrap
    WHERE id = p_scrap_id
    FOR UPDATE;

    IF NOT FOUND OR v_scrap.status <> 'AVAILABLE' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select scrap that is still available for sale.';
    END IF;

    IF p_weight_kg > v_scrap.weight_kg - v_scrap.sold_weight_kg THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Sale weight exceeds the unsold scrap weight.';
    END IF;

    v_price := coalesce(p_selling_price_per_kg, v_scrap.selling_price_per_kg);
    IF v_price IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Enter a selling price per kilogram.';
    END IF;

    IF p_weight_kg * v_price > 9999999999.99
       OR coalesce(v_scrap.total_selling_value, 0)
          + round(p_weight_kg * v_price, 2) > 9999999999.99 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Scrap sale value exceeds the allowed amount.';
    END IF;

    v_total_value := round(p_weight_kg * v_price, 2);
    v_sold_weight := v_scrap.sold_weight_kg + p_weight_kg;
    v_sale_code :=
        'SCS-' ||
        to_char(clock_timestamp(), 'YYYYMMDD-HH24MISSMS') ||
        '-' ||
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    v_transaction_code := v_sale_code;

    INSERT INTO public.inventory_transactions (
        transaction_code,
        transaction_type,
        transaction_date,
        reference_number,
        status,
        notes,
        created_by
    )
    VALUES (
        v_transaction_code,
        'SCRAP',
        now(),
        coalesce(nullif(btrim(p_reference_number), ''), v_scrap.scrap_code),
        'POSTED',
        nullif(btrim(p_notes), ''),
        p_sold_by
    )
    RETURNING id INTO v_transaction_id;

    INSERT INTO public.material_scrap_sales (
        sale_code,
        scrap_id,
        transaction_id,
        weight_kg,
        selling_price_per_kg,
        total_value,
        buyer_name,
        reference_number,
        notes,
        sold_by
    )
    VALUES (
        v_sale_code,
        v_scrap.id,
        v_transaction_id,
        p_weight_kg,
        v_price,
        v_total_value,
        nullif(btrim(p_buyer_name), ''),
        nullif(btrim(p_reference_number), ''),
        nullif(btrim(p_notes), ''),
        p_sold_by
    )
    RETURNING id INTO v_sale_id;

    UPDATE public.material_scrap
    SET sold_weight_kg = v_sold_weight,
        total_selling_value = coalesce(total_selling_value, 0) + v_total_value,
        status = CASE
            WHEN v_sold_weight = v_scrap.weight_kg THEN 'SOLD'
            ELSE 'AVAILABLE'
        END,
        sold_at = CASE
            WHEN v_sold_weight = v_scrap.weight_kg THEN now()
            ELSE sold_at
        END,
        updated_at = now()
    WHERE id = v_scrap.id;

    RETURN v_sale_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_material_scrap(uuid, numeric, numeric, numeric, uuid, uuid, uuid, text, uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_material_scrap(uuid, numeric, numeric, numeric, uuid, uuid, uuid, text, uuid)
    TO service_role;

REVOKE ALL ON FUNCTION public.sell_material_scrap(uuid, numeric, numeric, text, text, text, uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sell_material_scrap(uuid, numeric, numeric, text, text, text, uuid)
    TO service_role;
