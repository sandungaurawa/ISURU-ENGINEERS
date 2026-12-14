CREATE SEQUENCE IF NOT EXISTS public.quotation_code_seq;

CREATE TABLE IF NOT EXISTS public.quotations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_number text NOT NULL UNIQUE,
    title text NOT NULL,
    customer_id uuid NOT NULL
        REFERENCES public.customers(id) ON DELETE RESTRICT,
    job_type_id uuid NOT NULL
        REFERENCES public.job_types(id) ON DELETE RESTRICT,
    description text,
    status text NOT NULL DEFAULT 'DRAFT',
    valid_until date,
    currency text NOT NULL DEFAULT 'LKR',
    subtotal numeric(14, 2) NOT NULL DEFAULT 0,
    discount_amount numeric(14, 2) NOT NULL DEFAULT 0,
    total_amount numeric(14, 2) NOT NULL DEFAULT 0,
    notes text,
    job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL,
    created_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    updated_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT quotations_title_length CHECK (
        char_length(btrim(title)) BETWEEN 2 AND 150
    ),
    CONSTRAINT quotations_description_length CHECK (
        description IS NULL OR char_length(description) <= 2000
    ),
    CONSTRAINT quotations_notes_length CHECK (
        notes IS NULL OR char_length(notes) <= 2000
    ),
    CONSTRAINT quotations_status_valid CHECK (
        status IN ('DRAFT', 'SENT', 'APPROVED', 'REJECTED', 'EXPIRED', 'CONVERTED')
    ),
    CONSTRAINT quotations_currency_lkr CHECK (currency = 'LKR'),
    CONSTRAINT quotations_amounts_valid CHECK (
        subtotal >= 0 AND discount_amount >= 0
        AND discount_amount <= subtotal AND total_amount = subtotal - discount_amount
    )
);

CREATE TABLE IF NOT EXISTS public.quotation_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id uuid NOT NULL
        REFERENCES public.quotations(id) ON DELETE CASCADE,
    description text NOT NULL,
    item_type text NOT NULL DEFAULT 'SERVICE',
    product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
    quantity numeric(14, 3) NOT NULL,
    unit text NOT NULL DEFAULT 'unit',
    unit_price numeric(14, 2) NOT NULL DEFAULT 0,
    line_total numeric(14, 2)
        GENERATED ALWAYS AS (round(quantity * unit_price, 2)) STORED,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT quotation_items_description_length CHECK (
        char_length(btrim(description)) BETWEEN 1 AND 250
    ),
    CONSTRAINT quotation_items_type_valid CHECK (
        item_type IN ('MATERIAL', 'LABOUR', 'SERVICE', 'OTHER')
    ),
    CONSTRAINT quotation_items_quantity_positive CHECK (quantity > 0),
    CONSTRAINT quotation_items_unit_length CHECK (
        char_length(btrim(unit)) BETWEEN 1 AND 30
    ),
    CONSTRAINT quotation_items_price_nonnegative CHECK (unit_price >= 0)
);

CREATE INDEX IF NOT EXISTS idx_quotations_customer_created
    ON public.quotations (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quotations_status_created
    ON public.quotations (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation
    ON public.quotation_items (quotation_id);

ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotation_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.quotations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quotation_items TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.quotation_code_seq TO service_role;

CREATE OR REPLACE FUNCTION public.create_workshop_quotation(
    p_title text,
    p_customer_id uuid,
    p_job_type_id uuid,
    p_description text,
    p_valid_until date,
    p_discount_amount numeric,
    p_notes text,
    p_items jsonb,
    p_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_id uuid;
    v_subtotal numeric;
    v_discount numeric(14, 2);
    v_number text;
BEGIN
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Quotation lines must be a JSON array';
    END IF;
    IF jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 100 THEN
        RAISE EXCEPTION 'Quotation must contain between 1 and 100 lines';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.customers
        WHERE id = p_customer_id AND is_active = true
    ) OR NOT EXISTS (
        SELECT 1 FROM public.job_types
        WHERE id = p_job_type_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Select an active customer and job type';
    END IF;

    SELECT sum(round(
        (line->>'quantity')::numeric * (line->>'unit_price')::numeric, 2
    ))
    INTO v_subtotal
    FROM jsonb_array_elements(p_items) AS lines(line);

    v_discount := COALESCE(p_discount_amount, 0);
    IF v_subtotal IS NULL OR v_subtotal < 0 OR v_subtotal > 999999999999.99
       OR v_discount < 0 OR v_discount > v_subtotal THEN
        RAISE EXCEPTION 'Quotation amount is invalid';
    END IF;

    v_number := 'QUO-' || to_char(current_date, 'YYYYMMDD') || '-' ||
        lpad(nextval('public.quotation_code_seq')::text, 6, '0');

    INSERT INTO public.quotations (
        quotation_number, title, customer_id, job_type_id, description,
        valid_until, subtotal, discount_amount, total_amount, notes,
        created_by, updated_by
    ) VALUES (
        v_number, p_title, p_customer_id, p_job_type_id, p_description,
        p_valid_until, v_subtotal, v_discount, v_subtotal - v_discount,
        p_notes, p_user_id, p_user_id
    )
    RETURNING id INTO v_id;

    INSERT INTO public.quotation_items (
        quotation_id, description, item_type, product_id, quantity, unit, unit_price
    )
    SELECT
        v_id,
        line->>'description',
        COALESCE(line->>'item_type', 'SERVICE'),
        NULLIF(line->>'product_id', '')::uuid,
        (line->>'quantity')::numeric,
        COALESCE(NULLIF(line->>'unit', ''), 'unit'),
        (line->>'unit_price')::numeric
    FROM jsonb_array_elements(p_items) AS lines(line);

    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.convert_quotation_to_job(
    p_quotation_id uuid,
    p_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_quotation public.quotations%ROWTYPE;
    v_job_id uuid;
    v_job_code text;
BEGIN
    SELECT * INTO v_quotation
    FROM public.quotations
    WHERE id = p_quotation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Quotation not found';
    END IF;

    IF v_quotation.job_id IS NOT NULL THEN
        RETURN v_quotation.job_id;
    END IF;

    IF v_quotation.status <> 'APPROVED' THEN
        RAISE EXCEPTION 'Only approved quotations can be converted';
    END IF;

    v_job_code := 'JOB-' || to_char(current_date, 'YYYYMMDD') || '-' ||
        upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

    INSERT INTO public.jobs (
        job_code, title, customer_id, job_type_id, description, status,
        estimated_amount, notes, created_by, updated_by
    ) VALUES (
        v_job_code, v_quotation.title, v_quotation.customer_id,
        v_quotation.job_type_id, v_quotation.description, 'PLANNED',
        v_quotation.total_amount,
        concat_ws(E'\n', v_quotation.notes, 'Created from quotation ' || v_quotation.quotation_number),
        p_user_id, p_user_id
    )
    RETURNING id INTO v_job_id;

    UPDATE public.quotations
    SET status = 'CONVERTED',
        job_id = v_job_id,
        updated_by = p_user_id,
        updated_at = now()
    WHERE id = p_quotation_id;

    RETURN v_job_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_workshop_quotation(
    text, uuid, uuid, text, date, numeric, text, jsonb, uuid
) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.convert_quotation_to_job(uuid, uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_workshop_quotation(
    text, uuid, uuid, text, date, numeric, text, jsonb, uuid
) TO service_role;
GRANT EXECUTE ON FUNCTION public.convert_quotation_to_job(uuid, uuid)
    TO service_role;
