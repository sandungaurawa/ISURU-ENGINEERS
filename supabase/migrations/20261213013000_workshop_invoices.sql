CREATE SEQUENCE IF NOT EXISTS public.invoice_code_seq;

CREATE TABLE IF NOT EXISTS public.invoices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number text NOT NULL UNIQUE,
    job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE RESTRICT,
    customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    invoice_date date NOT NULL DEFAULT current_date,
    due_date date,
    status text NOT NULL DEFAULT 'DRAFT',
    subtotal numeric(14, 2) NOT NULL DEFAULT 0,
    discount_amount numeric(14, 2) NOT NULL DEFAULT 0,
    total_amount numeric(14, 2) NOT NULL DEFAULT 0,
    paid_amount numeric(14, 2) NOT NULL DEFAULT 0,
    currency text NOT NULL DEFAULT 'LKR',
    notes text,
    created_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoices_status_valid CHECK (
        status IN ('DRAFT', 'ISSUED', 'PARTIAL', 'PAID', 'VOID')
    ),
    CONSTRAINT invoices_amounts_valid CHECK (
        subtotal >= 0 AND discount_amount >= 0 AND discount_amount <= subtotal
        AND total_amount = subtotal - discount_amount
        AND paid_amount >= 0 AND paid_amount <= total_amount
    ),
    CONSTRAINT invoices_payment_status_valid CHECK (
        (status NOT IN ('PARTIAL', 'PAID'))
        OR (status = 'PARTIAL' AND paid_amount > 0 AND paid_amount < total_amount)
        OR (status = 'PAID' AND paid_amount = total_amount)
    ),
    CONSTRAINT invoices_currency_lkr CHECK (currency = 'LKR'),
    CONSTRAINT invoices_date_order CHECK (
        due_date IS NULL OR due_date >= invoice_date
    ),
    CONSTRAINT invoices_notes_length CHECK (
        notes IS NULL OR char_length(notes) <= 2000
    )
);

CREATE TABLE IF NOT EXISTS public.invoice_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    description text NOT NULL,
    quantity numeric(14, 3) NOT NULL,
    unit text NOT NULL DEFAULT 'unit',
    unit_price numeric(14, 2) NOT NULL DEFAULT 0,
    line_total numeric(14, 2)
        GENERATED ALWAYS AS (round(quantity * unit_price, 2)) STORED,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoice_items_description_length CHECK (
        char_length(btrim(description)) BETWEEN 1 AND 250
    ),
    CONSTRAINT invoice_items_quantity_positive CHECK (quantity > 0),
    CONSTRAINT invoice_items_unit_length CHECK (
        char_length(btrim(unit)) BETWEEN 1 AND 30
    ),
    CONSTRAINT invoice_items_price_nonnegative CHECK (unit_price >= 0)
);

CREATE TABLE IF NOT EXISTS public.invoice_payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
    amount numeric(14, 2) NOT NULL CHECK (amount > 0),
    payment_date date NOT NULL DEFAULT current_date,
    payment_method text NOT NULL,
    reference_number text,
    notes text,
    recorded_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoice_payments_method_valid CHECK (
        payment_method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'OTHER')
    ),
    CONSTRAINT invoice_payments_reference_length CHECK (
        reference_number IS NULL OR char_length(reference_number) <= 100
    ),
    CONSTRAINT invoice_payments_notes_length CHECK (
        notes IS NULL OR char_length(notes) <= 1000
    )
);

CREATE TABLE IF NOT EXISTS public.invoice_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
    event_type text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    actor_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoice_events_type_valid CHECK (
        event_type IN ('CREATED', 'ISSUED', 'PAYMENT_RECORDED', 'VOIDED')
    )
);

CREATE INDEX IF NOT EXISTS idx_invoices_job_date
    ON public.invoices (job_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_customer_date
    ON public.invoices (customer_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_status_date
    ON public.invoices (status, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice
    ON public.invoice_items (invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice_date
    ON public.invoice_payments (invoice_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_invoice_events_invoice_created
    ON public.invoice_events (invoice_id, created_at DESC);

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_events ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.invoices TO service_role;
GRANT SELECT, INSERT ON public.invoice_items TO service_role;
GRANT SELECT, INSERT ON public.invoice_payments TO service_role;
GRANT SELECT, INSERT ON public.invoice_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.invoice_code_seq TO service_role;

CREATE OR REPLACE FUNCTION public.create_workshop_invoice(
    p_job_id uuid,
    p_invoice_date date,
    p_due_date date,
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
    v_invoice_id uuid;
    v_customer_id uuid;
    v_invoice_number text;
    v_subtotal numeric;
    v_discount numeric;
BEGIN
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Invoice lines must be a JSON array';
    END IF;
    IF jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 100 THEN
        RAISE EXCEPTION 'Invoice must contain between 1 and 100 lines';
    END IF;

    SELECT customer_id INTO v_customer_id
    FROM public.jobs
    WHERE id = p_job_id AND status <> 'CANCELLED';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Select an available, non-cancelled workshop job';
    END IF;

    IF p_due_date IS NOT NULL AND p_due_date < p_invoice_date THEN
        RAISE EXCEPTION 'Due date cannot be earlier than invoice date';
    END IF;

    SELECT sum(round(
        (line->>'quantity')::numeric * (line->>'unit_price')::numeric, 2
    ))
    INTO v_subtotal
    FROM jsonb_array_elements(p_items) AS lines(line);

    v_discount := COALESCE(p_discount_amount, 0);
    IF v_subtotal IS NULL OR v_subtotal <= 0 OR v_subtotal > 999999999999.99
       OR v_discount < 0 OR v_discount >= v_subtotal THEN
        RAISE EXCEPTION 'Invoice amount is invalid';
    END IF;

    v_invoice_number := 'INV-' || to_char(p_invoice_date, 'YYYYMMDD') || '-' ||
        lpad(nextval('public.invoice_code_seq')::text, 6, '0');

    INSERT INTO public.invoices (
        invoice_number, job_id, customer_id, invoice_date, due_date,
        subtotal, discount_amount, total_amount, notes, created_by
    ) VALUES (
        v_invoice_number, p_job_id, v_customer_id, p_invoice_date, p_due_date,
        v_subtotal, v_discount, v_subtotal - v_discount, p_notes, p_user_id
    )
    RETURNING id INTO v_invoice_id;

    INSERT INTO public.invoice_items (
        invoice_id, description, quantity, unit, unit_price
    )
    SELECT
        v_invoice_id, line->>'description', (line->>'quantity')::numeric,
        COALESCE(NULLIF(line->>'unit', ''), 'unit'),
        (line->>'unit_price')::numeric
    FROM jsonb_array_elements(p_items) AS lines(line);

    INSERT INTO public.invoice_events (
        invoice_id, event_type, details, actor_id
    ) VALUES (
        v_invoice_id, 'CREATED',
        jsonb_build_object('job_id', p_job_id, 'total_amount', v_subtotal - v_discount),
        p_user_id
    );

    RETURN v_invoice_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.issue_workshop_invoice(
    p_invoice_id uuid,
    p_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_invoice public.invoices%ROWTYPE;
BEGIN
    SELECT * INTO v_invoice
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice not found';
    END IF;
    IF v_invoice.status <> 'DRAFT' THEN
        RAISE EXCEPTION 'Only draft invoices can be issued';
    END IF;
    IF v_invoice.total_amount <= 0 THEN
        RAISE EXCEPTION 'Invoice total must be greater than zero';
    END IF;

    UPDATE public.invoices
    SET status = 'ISSUED', updated_at = now()
    WHERE id = p_invoice_id;

    INSERT INTO public.invoice_events (invoice_id, event_type, actor_id)
    VALUES (p_invoice_id, 'ISSUED', p_user_id);

    RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_workshop_invoice_payment(
    p_invoice_id uuid,
    p_amount numeric,
    p_payment_date date,
    p_payment_method text,
    p_reference_number text,
    p_notes text,
    p_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_invoice public.invoices%ROWTYPE;
    v_payment_id uuid;
    v_new_paid_amount numeric(14, 2);
    v_new_status text;
BEGIN
    SELECT * INTO v_invoice
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice not found';
    END IF;
    IF v_invoice.status NOT IN ('ISSUED', 'PARTIAL') THEN
        RAISE EXCEPTION 'Only issued invoices can receive payments';
    END IF;
    IF p_amount IS NULL OR p_amount <= 0
       OR p_amount > v_invoice.total_amount - v_invoice.paid_amount THEN
        RAISE EXCEPTION 'Payment exceeds the outstanding invoice amount';
    END IF;

    v_new_paid_amount := v_invoice.paid_amount + p_amount;
    v_new_status := CASE
        WHEN v_new_paid_amount = v_invoice.total_amount THEN 'PAID'
        ELSE 'PARTIAL'
    END;

    INSERT INTO public.invoice_payments (
        invoice_id, amount, payment_date, payment_method,
        reference_number, notes, recorded_by
    ) VALUES (
        p_invoice_id, p_amount, p_payment_date, p_payment_method,
        p_reference_number, p_notes, p_user_id
    )
    RETURNING id INTO v_payment_id;

    UPDATE public.invoices
    SET paid_amount = v_new_paid_amount,
        status = v_new_status,
        updated_at = now()
    WHERE id = p_invoice_id;

    INSERT INTO public.invoice_events (
        invoice_id, event_type, details, actor_id
    ) VALUES (
        p_invoice_id, 'PAYMENT_RECORDED',
        jsonb_build_object(
            'payment_id', v_payment_id,
            'amount', p_amount,
            'paid_amount', v_new_paid_amount,
            'status', v_new_status,
            'payment_date', p_payment_date,
            'payment_method', p_payment_method
        ),
        p_user_id
    );

    RETURN v_payment_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.void_workshop_invoice(
    p_invoice_id uuid,
    p_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_invoice public.invoices%ROWTYPE;
BEGIN
    SELECT * INTO v_invoice
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice not found';
    END IF;
    IF v_invoice.status NOT IN ('DRAFT', 'ISSUED') OR v_invoice.paid_amount <> 0 THEN
        RAISE EXCEPTION 'Only unpaid draft or issued invoices can be voided';
    END IF;

    UPDATE public.invoices
    SET status = 'VOID', updated_at = now()
    WHERE id = p_invoice_id;

    INSERT INTO public.invoice_events (invoice_id, event_type, actor_id)
    VALUES (p_invoice_id, 'VOIDED', p_user_id);

    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.create_workshop_invoice(
    uuid, date, date, numeric, text, jsonb, uuid
) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.issue_workshop_invoice(uuid, uuid)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_workshop_invoice_payment(
    uuid, numeric, date, text, text, text, uuid
) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.void_workshop_invoice(uuid, uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_workshop_invoice(
    uuid, date, date, numeric, text, jsonb, uuid
) TO service_role;
GRANT EXECUTE ON FUNCTION public.issue_workshop_invoice(uuid, uuid)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.record_workshop_invoice_payment(
    uuid, numeric, date, text, text, text, uuid
) TO service_role;
GRANT EXECUTE ON FUNCTION public.void_workshop_invoice(uuid, uuid)
    TO service_role;
