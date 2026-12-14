CREATE TABLE IF NOT EXISTS public.inventory_cut_batches (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id uuid NOT NULL UNIQUE
        REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
    source_inventory_item_id uuid NOT NULL
        REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
    resulting_offcut_item_id uuid
        REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
    job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE RESTRICT,
    source_length numeric NOT NULL CHECK (source_length > 0),
    consumed_length numeric NOT NULL CHECK (consumed_length > 0),
    remaining_length numeric NOT NULL CHECK (remaining_length >= 0),
    length_unit text NOT NULL,
    source_unit_cost numeric NOT NULL CHECK (source_unit_cost >= 0),
    notes text,
    created_by uuid NOT NULL REFERENCES public.app_users(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT inventory_cut_batches_length_check
        CHECK (source_length = consumed_length + remaining_length)
);

CREATE TABLE IF NOT EXISTS public.inventory_cut_details (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id uuid NOT NULL
        REFERENCES public.inventory_cut_batches(id) ON DELETE CASCADE,
    sequence_number integer NOT NULL CHECK (sequence_number > 0),
    cut_length numeric NOT NULL CHECK (cut_length > 0),
    line_cost numeric NOT NULL CHECK (line_cost >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT inventory_cut_details_batch_sequence_key
        UNIQUE (batch_id, sequence_number)
);

CREATE INDEX IF NOT EXISTS idx_inventory_cut_batches_source
    ON public.inventory_cut_batches (source_inventory_item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_cut_batches_job
    ON public.inventory_cut_batches (job_id, created_at DESC);

ALTER TABLE public.inventory_cut_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_cut_details ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.post_material_cut(
    p_issue_transaction_id uuid,
    p_source_inventory_item_id uuid,
    p_cut_lengths numeric[],
    p_notes text,
    p_created_by uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_transaction_id uuid;
    v_transaction_code text;
    v_batch_id uuid;
    v_issue record;
    v_job record;
    v_source record;
    v_issue_line record;
    v_product record;
    v_cut_length numeric;
    v_consumed_length numeric := 0;
    v_remaining_length numeric;
    v_source_unit_cost numeric;
    v_allocated_cost numeric := 0;
    v_line_cost numeric;
    v_offcut_unit_cost numeric;
    v_previous_quantity numeric;
    v_new_quantity numeric;
    v_offcut_item_id uuid;
    v_sequence integer := 0;
    v_cut_count integer;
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

    IF p_issue_transaction_id IS NULL
       OR p_source_inventory_item_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select an original issue and an inventory piece.';
    END IF;

    SELECT id, transaction_code, job_id
    INTO v_issue
    FROM public.inventory_transactions
    WHERE id = p_issue_transaction_id
      AND transaction_type = 'ISSUE'
      AND status = 'POSTED'
    FOR UPDATE;

    IF NOT FOUND OR v_issue.job_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select a posted issue linked to a workshop job.';
    END IF;

    SELECT id, job_code, status
    INTO v_job
    FROM public.jobs
    WHERE id = v_issue.job_id
    FOR UPDATE;

    IF NOT FOUND OR v_job.status IN ('COMPLETED', 'CANCELLED') THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Material cannot be cut for a completed or cancelled job.';
    END IF;

    IF p_cut_lengths IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Enter at least one cut length.';
    END IF;

    v_cut_count := cardinality(p_cut_lengths);
    IF v_cut_count < 1 OR v_cut_count > 100 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A cut operation must contain between 1 and 100 cut lengths.';
    END IF;

    IF length(coalesce(p_notes, '')) > 2000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Cut notes exceed the allowed length.';
    END IF;

    SELECT
        id,
        product_id,
        item_type,
        current_length,
        length_unit,
        status,
        unit_cost,
        voided_at
    INTO v_source
    FROM public.inventory_items
    WHERE id = p_source_inventory_item_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_source.status <> 'ISSUED'
       OR v_source.item_type NOT IN ('ORIGINAL', 'OFFCUT')
       OR v_source.current_length IS NULL
       OR v_source.current_length <= 0
       OR v_source.length_unit IS NULL
       OR v_source.voided_at IS NOT NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The selected piece is not an eligible issued material.';
    END IF;

    SELECT id, tracking_method, cost_price
    INTO v_product
    FROM public.products
    WHERE id = v_source.product_id
      AND is_active = true
    FOR UPDATE;

    IF NOT FOUND OR v_product.tracking_method <> 'INDIVIDUAL' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Only active individual-tracked materials can be cut.';
    END IF;

    SELECT id, quantity, length, length_unit, unit_cost
    INTO v_issue_line
    FROM public.inventory_transaction_items
    WHERE transaction_id = v_issue.id
      AND inventory_item_id = v_source.id
      AND product_id = v_source.product_id
      AND movement_type = 'OUT'
      AND quantity = 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The selected piece does not belong to this issue.';
    END IF;

    FOREACH v_cut_length IN ARRAY p_cut_lengths
    LOOP
        IF v_cut_length IS NULL OR v_cut_length <= 0 THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Every cut length must be greater than zero.';
        END IF;
        v_consumed_length := v_consumed_length + v_cut_length;
    END LOOP;

    IF v_consumed_length > v_source.current_length THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The sum of cut lengths cannot exceed the piece length.';
    END IF;

    v_remaining_length := v_source.current_length - v_consumed_length;
    v_source_unit_cost := coalesce(
        v_issue_line.unit_cost,
        v_source.unit_cost,
        v_product.cost_price,
        0
    );

    v_allocated_cost := round(
        v_source_unit_cost * v_consumed_length / v_source.current_length,
        2
    );
    v_offcut_unit_cost := v_source_unit_cost - v_allocated_cost;
    v_transaction_code :=
        'CUT-' ||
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
        'ADJUSTMENT',
        now(),
        v_issue.transaction_code,
        v_issue.job_id,
        'POSTED',
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_transaction_id;

    UPDATE public.inventory_items
    SET status = 'CONSUMED'
    WHERE id = v_source.id;

    IF v_remaining_length > 0 THEN
        INSERT INTO public.inventory_items (
            inventory_code,
            product_id,
            parent_item_id,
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
            v_source.product_id,
            v_source.id,
            'OFFCUT',
            v_remaining_length,
            v_remaining_length,
            v_source.length_unit,
            1,
            'AVAILABLE',
            v_offcut_unit_cost,
            now()
        )
        RETURNING id INTO v_offcut_item_id;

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
            v_offcut_item_id,
            v_source.product_id,
            'IN',
            1,
            v_remaining_length,
            v_source.length_unit,
            v_offcut_unit_cost,
            'Reusable offcut from ' || v_source.id
        );

        INSERT INTO public.inventory_balances (product_id, quantity)
        VALUES (v_source.product_id, 0)
        ON CONFLICT (product_id) DO NOTHING;

        SELECT quantity
        INTO v_previous_quantity
        FROM public.inventory_balances
        WHERE product_id = v_source.product_id
        FOR UPDATE;

        v_new_quantity := v_previous_quantity + 1;
        UPDATE public.inventory_balances
        SET quantity = v_new_quantity,
            updated_at = now()
        WHERE product_id = v_source.product_id;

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
            v_source.product_id,
            'IN',
            1,
            v_previous_quantity,
            v_new_quantity,
            'Reusable offcut ' || v_source.id || ' from ' || v_transaction_code,
            p_created_by
        );
    END IF;

    INSERT INTO public.inventory_cut_batches (
        transaction_id,
        source_inventory_item_id,
        resulting_offcut_item_id,
        job_id,
        source_length,
        consumed_length,
        remaining_length,
        length_unit,
        source_unit_cost,
        notes,
        created_by
    )
    VALUES (
        v_transaction_id,
        v_source.id,
        v_offcut_item_id,
        v_issue.job_id,
        v_source.current_length,
        v_consumed_length,
        v_remaining_length,
        v_source.length_unit,
        v_source_unit_cost,
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_batch_id;

    FOREACH v_cut_length IN ARRAY p_cut_lengths
    LOOP
        v_sequence := v_sequence + 1;
        v_line_cost := v_allocated_cost * v_cut_length / v_consumed_length;

        INSERT INTO public.inventory_cut_details (
            batch_id,
            sequence_number,
            cut_length,
            line_cost
        )
        VALUES (
            v_batch_id,
            v_sequence,
            v_cut_length,
            v_line_cost
        );
    END LOOP;

    RETURN v_transaction_id;
END;
$$;

REVOKE ALL ON FUNCTION public.post_material_cut(uuid, uuid, numeric[], text, uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_material_cut(uuid, uuid, numeric[], text, uuid)
    TO service_role;
