ALTER TABLE public.inventory_items
    ADD COLUMN IF NOT EXISTS voided_at timestamptz,
    ADD COLUMN IF NOT EXISTS voided_by uuid
        REFERENCES public.app_users(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS void_reason text;

CREATE TABLE IF NOT EXISTS public.inventory_receipt_corrections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    original_transaction_id uuid NOT NULL UNIQUE
        REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
    reversal_transaction_id uuid NOT NULL UNIQUE
        REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
    replacement_transaction_id uuid NOT NULL UNIQUE
        REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
    corrected_by uuid NOT NULL
        REFERENCES public.app_users(id) ON DELETE RESTRICT,
    reason text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.inventory_receipt_corrections ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.inventory_receipt_corrections TO service_role;

CREATE OR REPLACE FUNCTION public.correct_individual_material_receipt(
    p_original_transaction_id uuid,
    p_created_by uuid,
    p_lines jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_original record;
    v_item record;
    v_product record;
    v_line jsonb;
    v_product_id uuid;
    v_quantity numeric;
    v_unit_cost numeric;
    v_length numeric;
    v_length_unit text;
    v_piece_count integer := 0;
    v_previous_quantity numeric;
    v_new_quantity numeric;
    v_reversal_transaction_id uuid;
    v_replacement_transaction_id uuid;
    v_replacement_transaction_code text;
    v_transaction_code text;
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

    IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A correction must contain one individual material line.';
    END IF;

    IF jsonb_array_length(p_lines) <> 1 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A correction must contain one individual material line.';
    END IF;

    SELECT id, transaction_code, supplier_id
    INTO v_original
    FROM public.inventory_transactions
    WHERE id = p_original_transaction_id
      AND transaction_type = 'RECEIPT'
      AND status = 'POSTED'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The posted receipt was not found.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.inventory_receipt_corrections
        WHERE original_transaction_id = v_original.id
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'This receipt has already been corrected.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.inventory_transaction_items
        WHERE transaction_id = v_original.id
          AND (
              inventory_item_id IS NULL
              OR movement_type <> 'IN'
              OR quantity <> 1
          )
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Only receipts made entirely of individual pieces can be corrected.';
    END IF;

    FOR v_item IN
        SELECT
            ti.inventory_item_id,
            ti.product_id,
            ti.movement_type,
            ti.quantity,
            ti.length,
            ti.length_unit,
            ti.unit_cost,
            ii.status AS item_status,
            ii.item_type,
            ii.voided_at
        FROM public.inventory_transaction_items ti
        JOIN public.inventory_items ii ON ii.id = ti.inventory_item_id
        WHERE ti.transaction_id = v_original.id
        ORDER BY ii.id
        FOR UPDATE OF ii
    LOOP
        IF v_item.inventory_item_id IS NULL
           OR v_item.movement_type <> 'IN'
           OR v_item.quantity <> 1
           OR v_item.item_status <> 'AVAILABLE'
           OR v_item.item_type <> 'ORIGINAL'
           OR v_item.voided_at IS NOT NULL THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Only unused, available original pieces can be corrected.';
        END IF;

        IF v_product_id IS NULL THEN
            v_product_id := v_item.product_id;
        ELSIF v_product_id <> v_item.product_id THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Only receipts for one individual material can be corrected.';
        END IF;

        v_piece_count := v_piece_count + 1;
    END LOOP;

    IF v_piece_count = 0 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The receipt has no individual pieces to correct.';
    END IF;

    v_line := p_lines->0;
    IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_line->'product_id') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_line->'quantity') IS DISTINCT FROM 'number'
       OR jsonb_typeof(v_line->'unit_cost') IS DISTINCT FROM 'number'
       OR jsonb_typeof(v_line->'length') IS DISTINCT FROM 'number'
       OR jsonb_typeof(v_line->'length_unit') IS DISTINCT FROM 'string' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The replacement needs a material, whole-piece quantity, length, unit, and cost.';
    END IF;

    IF (v_line->>'product_id')::uuid <> v_product_id THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The replacement must use the same material as the original receipt.';
    END IF;

    v_quantity := (v_line->>'quantity')::numeric;
    v_unit_cost := (v_line->>'unit_cost')::numeric;
    v_length := (v_line->>'length')::numeric;
    v_length_unit := btrim(v_line->>'length_unit');

    IF v_quantity <> trunc(v_quantity)
       OR v_quantity < 1
       OR v_quantity > 500
       OR v_unit_cost < 0
       OR v_unit_cost > 1000000000000
       OR v_length <= 0
       OR v_length > 1000000
       OR lower(v_length_unit) NOT IN (
           'mm', 'cm', 'm', 'meter', 'meters',
           'in', 'inch', 'inches', 'ft', 'feet', 'foot'
       ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Replacement quantity, length, unit, or cost is invalid.';
    END IF;

    SELECT id, tracking_method, is_active
    INTO v_product
    FROM public.products
    WHERE id = v_product_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_product.tracking_method <> 'INDIVIDUAL'
       OR NOT v_product.is_active THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The original material must still be active and individually tracked.';
    END IF;

    SELECT quantity
    INTO v_previous_quantity
    FROM public.inventory_balances
    WHERE product_id = v_product_id
    FOR UPDATE;

    IF NOT FOUND OR v_previous_quantity < v_piece_count THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The current stock no longer contains all pieces from this receipt.';
    END IF;

    v_new_quantity := v_previous_quantity - v_piece_count;
    UPDATE public.inventory_balances
    SET quantity = v_new_quantity,
        updated_at = now()
    WHERE product_id = v_product_id;

    v_transaction_code :=
        'REV-' ||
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
        'ADJUSTMENT',
        now(),
        v_original.transaction_code,
        v_original.supplier_id,
        'POSTED',
        'Audited reversal of receipt ' || v_original.transaction_code,
        p_created_by
    )
    RETURNING id INTO v_reversal_transaction_id;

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
        v_piece_count,
        v_previous_quantity,
        v_new_quantity,
        'Receipt correction reversal ' || v_original.transaction_code,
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
        notes
    )
    SELECT
        v_reversal_transaction_id,
        ti.inventory_item_id,
        ti.product_id,
        'OUT',
        ti.quantity,
        ti.length,
        ti.length_unit,
        ti.unit_cost,
        'Reversal of receipt ' || v_original.transaction_code
    FROM public.inventory_transaction_items ti
    WHERE ti.transaction_id = v_original.id;

    UPDATE public.inventory_items
    SET voided_at = now(),
        voided_by = p_created_by,
        void_reason = 'Receipt corrected; see reversal ' || v_transaction_code
    WHERE id IN (
        SELECT ti.inventory_item_id
        FROM public.inventory_transaction_items ti
        WHERE ti.transaction_id = v_original.id
          AND ti.inventory_item_id IS NOT NULL
    );

    v_replacement_transaction_id := public.post_material_receipt(
        v_original.supplier_id,
        'Correction of ' || v_original.transaction_code,
        'Replacement receipt for ' || v_original.transaction_code,
        p_created_by,
        p_lines
    );

    SELECT transaction_code
    INTO v_replacement_transaction_code
    FROM public.inventory_transactions
    WHERE id = v_replacement_transaction_id;

    INSERT INTO public.inventory_receipt_corrections (
        original_transaction_id,
        reversal_transaction_id,
        replacement_transaction_id,
        corrected_by,
        reason
    )
    VALUES (
        v_original.id,
        v_reversal_transaction_id,
        v_replacement_transaction_id,
        p_created_by,
        'Replaced with corrected individual receipt.'
    );

    RETURN jsonb_build_object(
        'reversal_transaction_id', v_reversal_transaction_id,
        'replacement_transaction_id', v_replacement_transaction_id,
        'replacement_transaction_code', v_replacement_transaction_code
    );
END;
$$;

REVOKE ALL ON FUNCTION public.correct_individual_material_receipt(uuid, uuid, jsonb)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.correct_individual_material_receipt(uuid, uuid, jsonb)
    TO service_role;
