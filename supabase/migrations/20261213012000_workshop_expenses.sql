CREATE SEQUENCE IF NOT EXISTS public.expense_code_seq;

CREATE TABLE IF NOT EXISTS public.expenses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_number text NOT NULL UNIQUE,
    description text NOT NULL,
    category text NOT NULL,
    expense_date date NOT NULL DEFAULT current_date,
    amount numeric(14, 2) NOT NULL,
    paid_amount numeric(14, 2) NOT NULL DEFAULT 0,
    payment_status text NOT NULL DEFAULT 'UNPAID',
    supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
    job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL,
    reference_number text,
    notes text,
    currency text NOT NULL DEFAULT 'LKR',
    created_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT expenses_description_length CHECK (
        char_length(btrim(description)) BETWEEN 2 AND 500
    ),
    CONSTRAINT expenses_category_valid CHECK (
        category IN ('MATERIALS', 'TRANSPORT', 'UTILITIES', 'WAGES', 'RENT', 'MAINTENANCE', 'OTHER')
    ),
    CONSTRAINT expenses_amount_valid CHECK (
        amount > 0 AND paid_amount >= 0 AND paid_amount <= amount
    ),
    CONSTRAINT expenses_payment_status_valid CHECK (
        payment_status IN ('UNPAID', 'PARTIAL', 'PAID')
        AND (
            (paid_amount = 0 AND payment_status = 'UNPAID')
            OR (paid_amount > 0 AND paid_amount < amount AND payment_status = 'PARTIAL')
            OR (paid_amount = amount AND payment_status = 'PAID')
        )
    ),
    CONSTRAINT expenses_currency_lkr CHECK (currency = 'LKR'),
    CONSTRAINT expenses_reference_length CHECK (
        reference_number IS NULL OR char_length(reference_number) <= 100
    ),
    CONSTRAINT expenses_notes_length CHECK (
        notes IS NULL OR char_length(notes) <= 2000
    )
);

CREATE TABLE IF NOT EXISTS public.expense_payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_id uuid NOT NULL REFERENCES public.expenses(id) ON DELETE RESTRICT,
    amount numeric(14, 2) NOT NULL CHECK (amount > 0),
    payment_date date NOT NULL DEFAULT current_date,
    payment_method text NOT NULL,
    reference_number text,
    notes text,
    recorded_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT expense_payments_method_valid CHECK (
        payment_method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'OTHER')
    ),
    CONSTRAINT expense_payments_reference_length CHECK (
        reference_number IS NULL OR char_length(reference_number) <= 100
    ),
    CONSTRAINT expense_payments_notes_length CHECK (
        notes IS NULL OR char_length(notes) <= 1000
    )
);

CREATE TABLE IF NOT EXISTS public.expense_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_id uuid NOT NULL REFERENCES public.expenses(id) ON DELETE RESTRICT,
    event_type text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    actor_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT expense_events_type_valid CHECK (
        event_type IN ('CREATED', 'PAYMENT_RECORDED')
    )
);

CREATE INDEX IF NOT EXISTS idx_expenses_date_category
    ON public.expenses (expense_date DESC, category);
CREATE INDEX IF NOT EXISTS idx_expenses_job_date
    ON public.expenses (job_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_supplier_date
    ON public.expenses (supplier_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expense_payments_expense_date
    ON public.expense_payments (expense_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_expense_events_expense_created
    ON public.expense_events (expense_id, created_at DESC);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_events ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.expenses TO service_role;
GRANT SELECT, INSERT ON public.expense_payments TO service_role;
GRANT SELECT, INSERT ON public.expense_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.expense_code_seq TO service_role;

CREATE OR REPLACE FUNCTION public.create_workshop_expense(
    p_description text,
    p_category text,
    p_expense_date date,
    p_amount numeric,
    p_supplier_id uuid,
    p_job_id uuid,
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
    v_expense_id uuid;
    v_expense_number text;
BEGIN
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 999999999999.99 THEN
        RAISE EXCEPTION 'Expense amount is invalid';
    END IF;

    IF p_supplier_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.suppliers
        WHERE id = p_supplier_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Supplier is inactive or unavailable';
    END IF;

    IF p_job_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.jobs WHERE id = p_job_id
    ) THEN
        RAISE EXCEPTION 'Workshop job is unavailable';
    END IF;

    v_expense_number := 'EXP-' || to_char(p_expense_date, 'YYYYMMDD') || '-' ||
        lpad(nextval('public.expense_code_seq')::text, 6, '0');

    INSERT INTO public.expenses (
        expense_number, description, category, expense_date, amount,
        supplier_id, job_id, reference_number, notes, created_by
    ) VALUES (
        v_expense_number, p_description, p_category, p_expense_date, p_amount,
        p_supplier_id, p_job_id, p_reference_number, p_notes, p_user_id
    )
    RETURNING id INTO v_expense_id;

    INSERT INTO public.expense_events (
        expense_id, event_type, details, actor_id
    ) VALUES (
        v_expense_id, 'CREATED',
        jsonb_build_object(
            'amount', p_amount,
            'category', p_category,
            'expense_date', p_expense_date
        ),
        p_user_id
    );

    RETURN v_expense_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_workshop_expense_payment(
    p_expense_id uuid,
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
    v_expense public.expenses%ROWTYPE;
    v_payment_id uuid;
    v_new_paid_amount numeric(14, 2);
    v_new_status text;
BEGIN
    SELECT * INTO v_expense
    FROM public.expenses
    WHERE id = p_expense_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Expense not found';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0
       OR p_amount > v_expense.amount - v_expense.paid_amount THEN
        RAISE EXCEPTION 'Payment exceeds the outstanding expense amount';
    END IF;

    v_new_paid_amount := v_expense.paid_amount + p_amount;
    v_new_status := CASE
        WHEN v_new_paid_amount = v_expense.amount THEN 'PAID'
        WHEN v_new_paid_amount > 0 THEN 'PARTIAL'
        ELSE 'UNPAID'
    END;

    INSERT INTO public.expense_payments (
        expense_id, amount, payment_date, payment_method,
        reference_number, notes, recorded_by
    ) VALUES (
        p_expense_id, p_amount, p_payment_date, p_payment_method,
        p_reference_number, p_notes, p_user_id
    )
    RETURNING id INTO v_payment_id;

    UPDATE public.expenses
    SET paid_amount = v_new_paid_amount,
        payment_status = v_new_status,
        updated_at = now()
    WHERE id = p_expense_id;

    INSERT INTO public.expense_events (
        expense_id, event_type, details, actor_id
    ) VALUES (
        p_expense_id, 'PAYMENT_RECORDED',
        jsonb_build_object(
            'payment_id', v_payment_id,
            'amount', p_amount,
            'paid_amount', v_new_paid_amount,
            'payment_status', v_new_status,
            'payment_date', p_payment_date,
            'payment_method', p_payment_method
        ),
        p_user_id
    );

    RETURN v_payment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_workshop_expense(
    text, text, date, numeric, uuid, uuid, text, text, uuid
) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_workshop_expense_payment(
    uuid, numeric, date, text, text, text, uuid
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_workshop_expense(
    text, text, date, numeric, uuid, uuid, text, text, uuid
) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_workshop_expense_payment(
    uuid, numeric, date, text, text, text, uuid
) TO service_role;
