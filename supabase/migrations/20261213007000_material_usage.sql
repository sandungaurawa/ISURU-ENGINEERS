CREATE TABLE IF NOT EXISTS public.material_usage_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usage_code text NOT NULL UNIQUE,
    issue_transaction_id uuid NOT NULL
        REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
    job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE RESTRICT,
    usage_date timestamptz NOT NULL DEFAULT now(),
    notes text,
    created_by uuid NOT NULL REFERENCES public.app_users(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.material_usage_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usage_record_id uuid NOT NULL
        REFERENCES public.material_usage_records(id) ON DELETE RESTRICT,
    issue_item_id uuid NOT NULL
        REFERENCES public.inventory_transaction_items(id) ON DELETE RESTRICT,
    inventory_item_id uuid
        REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    quantity numeric NOT NULL CHECK (quantity > 0),
    unit_cost numeric NOT NULL CHECK (unit_cost >= 0),
    total_cost numeric NOT NULL CHECK (total_cost >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_material_usage_records_issue
    ON public.material_usage_records (issue_transaction_id, usage_date DESC);

CREATE INDEX IF NOT EXISTS idx_material_usage_records_job
    ON public.material_usage_records (job_id, usage_date DESC);

CREATE INDEX IF NOT EXISTS idx_material_usage_items_issue_line
    ON public.material_usage_items (issue_item_id);

ALTER TABLE public.material_usage_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_usage_items ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.enforce_material_return_against_usage()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_return_transaction record;
    v_issue record;
    v_issue_line record;
    v_previously_used numeric;
    v_previously_returned numeric;
BEGIN
    IF NEW.return_of_transaction_item_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT id, return_of_transaction_id
    INTO v_return_transaction
    FROM public.inventory_transactions
    WHERE id = NEW.transaction_id
      AND transaction_type = 'RETURN'
      AND status = 'POSTED';

    IF NOT FOUND OR v_return_transaction.return_of_transaction_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A linked return transaction is required.';
    END IF;

    SELECT id
    INTO v_issue
    FROM public.inventory_transactions
    WHERE id = v_return_transaction.return_of_transaction_id
      AND transaction_type = 'ISSUE'
      AND status = 'POSTED'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The original material issue is not available.';
    END IF;

    SELECT id, quantity, inventory_item_id
    INTO v_issue_line
    FROM public.inventory_transaction_items
    WHERE id = NEW.return_of_transaction_item_id
      AND transaction_id = v_issue.id
      AND movement_type = 'OUT'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'The returned line does not belong to the original issue.';
    END IF;

    SELECT coalesce(sum(quantity), 0)
    INTO v_previously_used
    FROM public.material_usage_items
    WHERE issue_item_id = v_issue_line.id;

    SELECT coalesce(sum(return_line.quantity), 0)
    INTO v_previously_returned
    FROM public.inventory_transaction_items AS return_line
    JOIN public.inventory_transactions AS return_transaction
      ON return_transaction.id = return_line.transaction_id
    WHERE return_line.return_of_transaction_item_id = v_issue_line.id
      AND return_transaction.transaction_type = 'RETURN'
      AND return_transaction.status = 'POSTED';

    IF v_previously_used + v_previously_returned + NEW.quantity
       > v_issue_line.quantity THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Return quantity exceeds the unconsumed issue quantity.';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_material_return_against_usage()
    FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS inventory_return_usage_limit
    ON public.inventory_transaction_items;
CREATE TRIGGER inventory_return_usage_limit
    BEFORE INSERT ON public.inventory_transaction_items
    FOR EACH ROW
    WHEN (NEW.return_of_transaction_item_id IS NOT NULL)
    EXECUTE FUNCTION public.enforce_material_return_against_usage();

CREATE OR REPLACE FUNCTION public.post_material_usage(
    p_issue_transaction_id uuid,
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
    v_usage_record_id uuid;
    v_usage_code text;
    v_issue record;
    v_job record;
    v_issue_line record;
    v_product record;
    v_line jsonb;
    v_issue_item_id uuid;
    v_quantity numeric;
    v_previously_used numeric;
    v_previously_returned numeric;
    v_unit_cost numeric;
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

    IF NOT FOUND OR v_issue.job_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select a posted material issue linked to a workshop job.';
    END IF;

    SELECT id, status
    INTO v_job
    FROM public.jobs
    WHERE id = v_issue.job_id
    FOR UPDATE;

    IF NOT FOUND OR v_job.status IN ('COMPLETED', 'CANCELLED') THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Material usage cannot be recorded for a completed or cancelled job.';
    END IF;

    IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Usage lines must be a JSON array.';
    END IF;

    IF jsonb_array_length(p_lines) < 1
       OR jsonb_array_length(p_lines) > 100 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A usage record must contain between 1 and 100 lines.';
    END IF;

    IF length(coalesce(p_notes, '')) > 2000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Usage notes exceed the allowed length.';
    END IF;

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
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_usage_record_id;

    FOR v_line IN
        SELECT value
        FROM jsonb_array_elements(p_lines)
        ORDER BY value->>'issue_item_id'
    LOOP
        IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
           OR jsonb_typeof(v_line->'issue_item_id') IS DISTINCT FROM 'string'
           OR jsonb_typeof(v_line->'quantity') IS DISTINCT FROM 'number' THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Each usage line needs an issue line and quantity.';
        END IF;

        v_issue_item_id := nullif(v_line->>'issue_item_id', '')::uuid;
        v_quantity := (v_line->>'quantity')::numeric;

        IF v_issue_item_id IS NULL
           OR v_quantity <= 0
           OR v_quantity > 10000000 THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'A usage line contains an invalid issue line or quantity.';
        END IF;

        SELECT
            id,
            product_id,
            inventory_item_id,
            movement_type,
            quantity,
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

        SELECT id, tracking_method, cost_price
        INTO v_product
        FROM public.products
        WHERE id = v_issue_line.product_id
          AND is_active = true
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'The material for this issue line is inactive or missing.';
        END IF;

        IF v_product.tracking_method = 'INDIVIDUAL' THEN
            IF v_issue_line.inventory_item_id IS NULL
               OR v_issue_line.quantity <> 1
               OR v_quantity <> 1 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Consume individual inventory pieces one at a time.';
            END IF;

            PERFORM 1
            FROM public.inventory_items
            WHERE id = v_issue_line.inventory_item_id
              AND product_id = v_issue_line.product_id
              AND status = 'ISSUED'
              AND voided_at IS NULL
            FOR UPDATE;

            IF NOT FOUND THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'This individual piece is no longer available for usage.';
            END IF;

            SELECT coalesce(sum(quantity), 0)
            INTO v_previously_used
            FROM public.material_usage_items
            WHERE issue_item_id = v_issue_line.id;

            IF v_previously_used > 0 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'This individual piece has already been consumed.';
            END IF;

            UPDATE public.inventory_items
            SET status = 'CONSUMED'
            WHERE id = v_issue_line.inventory_item_id;
        ELSIF v_product.tracking_method = 'BULK' THEN
            IF v_issue_line.inventory_item_id IS NOT NULL THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'The bulk issue line has an invalid individual inventory piece.';
            END IF;

            SELECT coalesce(sum(quantity), 0)
            INTO v_previously_used
            FROM public.material_usage_items
            WHERE issue_item_id = v_issue_line.id;

            SELECT coalesce(sum(return_line.quantity), 0)
            INTO v_previously_returned
            FROM public.inventory_transaction_items AS return_line
            JOIN public.inventory_transactions AS return_transaction
              ON return_transaction.id = return_line.transaction_id
            WHERE return_line.return_of_transaction_item_id = v_issue_line.id
              AND return_transaction.transaction_type = 'RETURN'
              AND return_transaction.status = 'POSTED';

            IF v_previously_used + v_previously_returned + v_quantity
               > v_issue_line.quantity THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Usage quantity exceeds the unreturned issue quantity.';
            END IF;
        ELSE
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'The material has an unsupported tracking method.';
        END IF;

        v_unit_cost := coalesce(
            v_issue_line.unit_cost,
            v_product.cost_price,
            0
        );

        INSERT INTO public.material_usage_items (
            usage_record_id,
            issue_item_id,
            inventory_item_id,
            product_id,
            quantity,
            unit_cost,
            total_cost
        )
        VALUES (
            v_usage_record_id,
            v_issue_line.id,
            v_issue_line.inventory_item_id,
            v_issue_line.product_id,
            v_quantity,
            v_unit_cost,
            v_quantity * v_unit_cost
        );
    END LOOP;

    RETURN v_usage_record_id;
END;
$$;

REVOKE ALL ON FUNCTION public.post_material_usage(uuid, text, uuid, jsonb)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_material_usage(uuid, text, uuid, jsonb)
    TO service_role;
