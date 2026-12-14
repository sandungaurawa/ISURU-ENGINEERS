CREATE SEQUENCE IF NOT EXISTS public.workshop_worker_code_seq;

CREATE TABLE IF NOT EXISTS public.workshop_workers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    worker_code text NOT NULL UNIQUE,
    full_name text NOT NULL,
    phone text,
    daily_rate numeric(14, 2) NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    notes text,
    created_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    updated_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT workshop_workers_name_length CHECK (
        char_length(btrim(full_name)) BETWEEN 2 AND 150
    ),
    CONSTRAINT workshop_workers_phone_length CHECK (
        phone IS NULL OR char_length(phone) <= 30
    ),
    CONSTRAINT workshop_workers_daily_rate_valid CHECK (
        daily_rate > 0 AND daily_rate <= 999999999999.99
    ),
    CONSTRAINT workshop_workers_notes_length CHECK (
        notes IS NULL OR char_length(notes) <= 2000
    )
);

CREATE TABLE IF NOT EXISTS public.worker_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    worker_id uuid NOT NULL REFERENCES public.workshop_workers(id) ON DELETE RESTRICT,
    event_type text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    actor_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT worker_events_type_valid CHECK (
        event_type IN ('WORKER_CREATED', 'WORKER_UPDATED', 'WORKER_DEACTIVATED')
    )
);

CREATE TABLE IF NOT EXISTS public.worker_attendance (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    worker_id uuid NOT NULL REFERENCES public.workshop_workers(id) ON DELETE RESTRICT,
    work_date date NOT NULL,
    paid_days numeric(3, 1) NOT NULL,
    daily_rate numeric(14, 2) NOT NULL,
    job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL,
    notes text,
    recorded_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    updated_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT worker_attendance_one_per_day UNIQUE (worker_id, work_date),
    CONSTRAINT worker_attendance_paid_days_valid CHECK (paid_days IN (0.5, 1.0)),
    CONSTRAINT worker_attendance_rate_valid CHECK (daily_rate > 0),
    CONSTRAINT worker_attendance_notes_length CHECK (
        notes IS NULL OR char_length(notes) <= 1000
    )
);

CREATE TABLE IF NOT EXISTS public.worker_attendance_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    attendance_id uuid NOT NULL REFERENCES public.worker_attendance(id) ON DELETE RESTRICT,
    event_type text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    actor_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT worker_attendance_events_type_valid CHECK (
        event_type IN ('ATTENDANCE_RECORDED', 'ATTENDANCE_UPDATED')
    )
);

CREATE TABLE IF NOT EXISTS public.worker_advances (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    worker_id uuid NOT NULL REFERENCES public.workshop_workers(id) ON DELETE RESTRICT,
    amount numeric(14, 2) NOT NULL,
    advance_date date NOT NULL DEFAULT current_date,
    payment_method text NOT NULL,
    reference_number text,
    notes text,
    recorded_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT worker_advances_amount_valid CHECK (
        amount > 0 AND amount <= 999999999999.99
    ),
    CONSTRAINT worker_advances_method_valid CHECK (
        payment_method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'OTHER')
    ),
    CONSTRAINT worker_advances_reference_length CHECK (
        reference_number IS NULL OR char_length(reference_number) <= 100
    ),
    CONSTRAINT worker_advances_notes_length CHECK (
        notes IS NULL OR char_length(notes) <= 1000
    )
);

CREATE TABLE IF NOT EXISTS public.payroll_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    period_start date NOT NULL,
    period_end date NOT NULL,
    status text NOT NULL DEFAULT 'OPEN',
    gross_total numeric(14, 2) NOT NULL DEFAULT 0,
    advances_total numeric(14, 2) NOT NULL DEFAULT 0,
    net_total numeric(14, 2) NOT NULL DEFAULT 0,
    paid_total numeric(14, 2) NOT NULL DEFAULT 0,
    created_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payroll_runs_period_valid CHECK (
        period_start = date_trunc('month', period_start)::date
        AND period_end = (period_start + interval '1 month - 1 day')::date
    ),
    CONSTRAINT payroll_runs_period_unique UNIQUE (period_start),
    CONSTRAINT payroll_runs_amounts_valid CHECK (
        gross_total >= 0 AND advances_total >= 0
        AND net_total = gross_total - advances_total
        AND paid_total >= 0 AND paid_total <= net_total
    ),
    CONSTRAINT payroll_runs_status_valid CHECK (
        (status = 'OPEN' AND net_total > 0 AND paid_total = 0)
        OR (status = 'PARTIAL' AND paid_total > 0 AND paid_total < net_total)
        OR (status = 'PAID' AND paid_total = net_total)
    )
);

CREATE TABLE IF NOT EXISTS public.payroll_lines (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payroll_run_id uuid NOT NULL REFERENCES public.payroll_runs(id) ON DELETE RESTRICT,
    worker_id uuid NOT NULL REFERENCES public.workshop_workers(id) ON DELETE RESTRICT,
    paid_days numeric(9, 1) NOT NULL,
    gross_amount numeric(14, 2) NOT NULL,
    advance_amount numeric(14, 2) NOT NULL DEFAULT 0,
    net_amount numeric(14, 2) NOT NULL,
    paid_amount numeric(14, 2) NOT NULL DEFAULT 0,
    payment_status text NOT NULL DEFAULT 'UNPAID',
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payroll_lines_worker_unique UNIQUE (payroll_run_id, worker_id),
    CONSTRAINT payroll_lines_amounts_valid CHECK (
        paid_days > 0 AND gross_amount > 0 AND advance_amount >= 0
        AND advance_amount <= gross_amount
        AND net_amount = gross_amount - advance_amount
        AND paid_amount >= 0 AND paid_amount <= net_amount
    ),
    CONSTRAINT payroll_lines_payment_status_valid CHECK (
        (payment_status = 'UNPAID' AND paid_amount = 0 AND paid_amount < net_amount)
        OR (payment_status = 'PARTIAL' AND paid_amount > 0 AND paid_amount < net_amount)
        OR (payment_status = 'PAID' AND paid_amount = net_amount)
    )
);

CREATE TABLE IF NOT EXISTS public.payroll_advance_allocations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    advance_id uuid NOT NULL REFERENCES public.worker_advances(id) ON DELETE RESTRICT,
    payroll_line_id uuid NOT NULL REFERENCES public.payroll_lines(id) ON DELETE RESTRICT,
    amount numeric(14, 2) NOT NULL CHECK (amount > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payroll_advance_allocation_unique UNIQUE (advance_id, payroll_line_id)
);

CREATE TABLE IF NOT EXISTS public.payroll_payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payroll_line_id uuid NOT NULL REFERENCES public.payroll_lines(id) ON DELETE RESTRICT,
    amount numeric(14, 2) NOT NULL CHECK (amount > 0),
    payment_date date NOT NULL DEFAULT current_date,
    payment_method text NOT NULL,
    reference_number text,
    notes text,
    recorded_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payroll_payments_method_valid CHECK (
        payment_method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'OTHER')
    ),
    CONSTRAINT payroll_payments_reference_length CHECK (
        reference_number IS NULL OR char_length(reference_number) <= 100
    ),
    CONSTRAINT payroll_payments_notes_length CHECK (
        notes IS NULL OR char_length(notes) <= 1000
    )
);

CREATE INDEX IF NOT EXISTS idx_worker_attendance_date_worker
    ON public.worker_attendance (work_date DESC, worker_id);
CREATE INDEX IF NOT EXISTS idx_worker_attendance_job_date
    ON public.worker_attendance (job_id, work_date DESC);
CREATE INDEX IF NOT EXISTS idx_worker_advances_worker_date
    ON public.worker_advances (worker_id, advance_date, created_at);
CREATE INDEX IF NOT EXISTS idx_worker_events_worker_created
    ON public.worker_events (worker_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_worker_attendance_events_created
    ON public.worker_attendance_events (attendance_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_period
    ON public.payroll_runs (period_start DESC);
CREATE INDEX IF NOT EXISTS idx_payroll_lines_run_worker
    ON public.payroll_lines (payroll_run_id, worker_id);
CREATE INDEX IF NOT EXISTS idx_payroll_advance_allocations_advance
    ON public.payroll_advance_allocations (advance_id);
CREATE INDEX IF NOT EXISTS idx_payroll_payments_line_date
    ON public.payroll_payments (payroll_line_id, payment_date DESC);

ALTER TABLE public.workshop_workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_attendance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_advance_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_payments ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.workshop_workers TO service_role;
GRANT SELECT, INSERT ON public.worker_events TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.worker_attendance TO service_role;
GRANT SELECT, INSERT ON public.worker_attendance_events TO service_role;
GRANT SELECT, INSERT ON public.worker_advances TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.payroll_runs TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.payroll_lines TO service_role;
GRANT SELECT, INSERT ON public.payroll_advance_allocations TO service_role;
GRANT SELECT, INSERT ON public.payroll_payments TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.workshop_worker_code_seq TO service_role;

CREATE OR REPLACE FUNCTION public.create_workshop_worker(
    p_full_name text,
    p_phone text,
    p_daily_rate numeric,
    p_notes text,
    p_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_worker_id uuid;
    v_worker_code text;
BEGIN
    IF p_daily_rate IS NULL OR p_daily_rate <= 0 OR p_daily_rate > 999999999999.99 THEN
        RAISE EXCEPTION 'Daily wage must be a positive LKR amount';
    END IF;

    v_worker_code := 'WRK-' || lpad(nextval('public.workshop_worker_code_seq')::text, 6, '0');

    INSERT INTO public.workshop_workers (
        worker_code, full_name, phone, daily_rate, notes, created_by, updated_by
    ) VALUES (
        v_worker_code, p_full_name, NULLIF(btrim(p_phone), ''), p_daily_rate,
        NULLIF(btrim(p_notes), ''), p_user_id, p_user_id
    )
    RETURNING id INTO v_worker_id;

    INSERT INTO public.worker_events (worker_id, event_type, details, actor_id)
    VALUES (
        v_worker_id, 'WORKER_CREATED',
        jsonb_build_object('worker_code', v_worker_code, 'daily_rate', p_daily_rate),
        p_user_id
    );

    RETURN v_worker_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_workshop_worker(
    p_worker_id uuid,
    p_full_name text,
    p_phone text,
    p_daily_rate numeric,
    p_is_active boolean,
    p_notes text,
    p_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_worker public.workshop_workers%ROWTYPE;
    v_event_type text;
BEGIN
    SELECT * INTO v_worker
    FROM public.workshop_workers
    WHERE id = p_worker_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Worker not found';
    END IF;
    IF p_daily_rate IS NULL OR p_daily_rate <= 0 OR p_daily_rate > 999999999999.99 THEN
        RAISE EXCEPTION 'Daily wage must be a positive LKR amount';
    END IF;

    UPDATE public.workshop_workers
    SET full_name = p_full_name,
        phone = NULLIF(btrim(p_phone), ''),
        daily_rate = p_daily_rate,
        is_active = p_is_active,
        notes = NULLIF(btrim(p_notes), ''),
        updated_by = p_user_id,
        updated_at = now()
    WHERE id = p_worker_id;

    v_event_type := CASE
        WHEN v_worker.is_active AND NOT p_is_active THEN 'WORKER_DEACTIVATED'
        ELSE 'WORKER_UPDATED'
    END;
    INSERT INTO public.worker_events (worker_id, event_type, details, actor_id)
    VALUES (
        p_worker_id, v_event_type,
        jsonb_build_object(
            'full_name', p_full_name,
            'phone', NULLIF(btrim(p_phone), ''),
            'daily_rate', p_daily_rate,
            'is_active', p_is_active,
            'notes', NULLIF(btrim(p_notes), '')
        ),
        p_user_id
    );

    RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_workshop_worker_attendance(
    p_worker_id uuid,
    p_work_date date,
    p_paid_days numeric,
    p_job_id uuid,
    p_notes text,
    p_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_worker public.workshop_workers%ROWTYPE;
    v_attendance_id uuid;
    v_existing boolean;
BEGIN
    SELECT * INTO v_worker
    FROM public.workshop_workers
    WHERE id = p_worker_id AND is_active = true
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Select an active worker';
    END IF;
    IF p_work_date IS NULL OR p_work_date > current_date
       OR p_paid_days IS NULL OR p_paid_days NOT IN (0.5, 1.0) THEN
        RAISE EXCEPTION 'Attendance date or paid days are invalid';
    END IF;
    IF p_job_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.jobs WHERE id = p_job_id AND status <> 'CANCELLED'
    ) THEN
        RAISE EXCEPTION 'Workshop job is unavailable';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.payroll_runs
        WHERE period_start = date_trunc('month', p_work_date)::date
    ) THEN
        RAISE EXCEPTION 'Attendance cannot be changed after payroll is generated';
    END IF;

    SELECT id INTO v_attendance_id
    FROM public.worker_attendance
    WHERE worker_id = p_worker_id AND work_date = p_work_date;
    v_existing := FOUND;

    IF v_existing THEN
        UPDATE public.worker_attendance
        SET paid_days = p_paid_days,
            daily_rate = v_worker.daily_rate,
            job_id = p_job_id,
            notes = NULLIF(btrim(p_notes), ''),
            updated_by = p_user_id,
            updated_at = now()
        WHERE id = v_attendance_id;
    ELSE
        INSERT INTO public.worker_attendance (
            worker_id, work_date, paid_days, daily_rate, job_id, notes,
            recorded_by, updated_by
        ) VALUES (
            p_worker_id, p_work_date, p_paid_days, v_worker.daily_rate,
            p_job_id, NULLIF(btrim(p_notes), ''), p_user_id, p_user_id
        )
        RETURNING id INTO v_attendance_id;
    END IF;

    INSERT INTO public.worker_attendance_events (
        attendance_id, event_type, details, actor_id
    ) VALUES (
        v_attendance_id,
        CASE WHEN v_existing THEN 'ATTENDANCE_UPDATED' ELSE 'ATTENDANCE_RECORDED' END,
        jsonb_build_object(
            'work_date', p_work_date,
            'paid_days', p_paid_days,
            'daily_rate', v_worker.daily_rate,
            'job_id', p_job_id,
            'notes', NULLIF(btrim(p_notes), '')
        ),
        p_user_id
    );

    RETURN v_attendance_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_workshop_worker_advance(
    p_worker_id uuid,
    p_amount numeric,
    p_advance_date date,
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
    v_advance_id uuid;
BEGIN
    PERFORM 1
    FROM public.workshop_workers
    WHERE id = p_worker_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Worker not found';
    END IF;
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 999999999999.99
       OR p_advance_date IS NULL OR p_advance_date > current_date THEN
        RAISE EXCEPTION 'Advance amount or date is invalid';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM public.payroll_runs r
        JOIN public.payroll_lines l ON l.payroll_run_id = r.id
        WHERE l.worker_id = p_worker_id AND p_advance_date <= r.period_end
    ) THEN
        RAISE EXCEPTION 'An advance cannot be entered into a period already processed for payroll';
    END IF;

    INSERT INTO public.worker_advances (
        worker_id, amount, advance_date, payment_method,
        reference_number, notes, recorded_by
    ) VALUES (
        p_worker_id, p_amount, p_advance_date, p_payment_method,
        NULLIF(btrim(p_reference_number), ''), NULLIF(btrim(p_notes), ''), p_user_id
    )
    RETURNING id INTO v_advance_id;

    RETURN v_advance_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_workshop_payroll_run(
    p_period_start date,
    p_period_end date,
    p_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_run_id uuid;
    v_worker record;
    v_advance record;
    v_line_id uuid;
    v_remaining numeric(14, 2);
    v_allocated numeric(14, 2);
    v_available numeric(14, 2);
    v_deduction numeric(14, 2);
    v_line_count integer := 0;
BEGIN
    PERFORM pg_advisory_xact_lock(13013, 1400);

    IF p_period_start IS NULL OR p_period_end IS NULL
       OR p_period_start <> date_trunc('month', p_period_start)::date
       OR p_period_end <> (p_period_start + interval '1 month - 1 day')::date
       OR p_period_end > current_date THEN
        RAISE EXCEPTION 'Select a completed calendar month for payroll';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.payroll_runs WHERE period_start > p_period_start
    ) THEN
        RAISE EXCEPTION 'Payroll periods must be generated in chronological order';
    END IF;

    PERFORM w.id
    FROM public.workshop_workers w
    WHERE EXISTS (
        SELECT 1 FROM public.worker_attendance a
        WHERE a.worker_id = w.id
          AND a.work_date BETWEEN p_period_start AND p_period_end
    )
    ORDER BY w.id
    FOR UPDATE OF w;

    INSERT INTO public.payroll_runs (
        period_start, period_end, status, created_by
    ) VALUES (
        p_period_start, p_period_end, 'PAID', p_user_id
    )
    RETURNING id INTO v_run_id;

    FOR v_worker IN
        SELECT
            a.worker_id,
            sum(a.paid_days)::numeric(9, 1) AS paid_days,
            sum(a.paid_days * a.daily_rate)::numeric(14, 2) AS gross_amount
        FROM public.worker_attendance a
        WHERE a.work_date BETWEEN p_period_start AND p_period_end
        GROUP BY a.worker_id
        ORDER BY a.worker_id
    LOOP
        v_line_count := v_line_count + 1;
        v_remaining := v_worker.gross_amount;

        INSERT INTO public.payroll_lines (
            payroll_run_id, worker_id, paid_days, gross_amount,
            advance_amount, net_amount, payment_status
        ) VALUES (
            v_run_id, v_worker.worker_id, v_worker.paid_days,
            v_worker.gross_amount, 0, v_worker.gross_amount, 'UNPAID'
        )
        RETURNING id INTO v_line_id;

        FOR v_advance IN
            SELECT a.id, a.amount
            FROM public.worker_advances a
            WHERE a.worker_id = v_worker.worker_id
              AND a.advance_date <= p_period_end
            ORDER BY a.advance_date, a.created_at, a.id
            FOR UPDATE OF a
        LOOP
            SELECT COALESCE(sum(pa.amount), 0)
            INTO v_allocated
            FROM public.payroll_advance_allocations pa
            WHERE pa.advance_id = v_advance.id;

            v_available := v_advance.amount - v_allocated;
            IF v_available > 0 THEN
                v_deduction := LEAST(v_remaining, v_available);
                IF v_deduction > 0 THEN
                    INSERT INTO public.payroll_advance_allocations (
                        advance_id, payroll_line_id, amount
                    ) VALUES (
                        v_advance.id, v_line_id, v_deduction
                    );
                    v_remaining := v_remaining - v_deduction;
                END IF;
            END IF;
            EXIT WHEN v_remaining = 0;
        END LOOP;

        UPDATE public.payroll_lines
        SET advance_amount = v_worker.gross_amount - v_remaining,
            net_amount = v_remaining,
            payment_status = CASE WHEN v_remaining = 0 THEN 'PAID' ELSE 'UNPAID' END
        WHERE id = v_line_id;
    END LOOP;

    IF v_line_count = 0 THEN
        RAISE EXCEPTION 'No worker attendance exists for the selected payroll month';
    END IF;

    UPDATE public.payroll_runs r
    SET gross_total = totals.gross_total,
        advances_total = totals.advances_total,
        net_total = totals.net_total,
        status = CASE WHEN totals.net_total = 0 THEN 'PAID' ELSE 'OPEN' END,
        updated_at = now()
    FROM (
        SELECT
            sum(l.gross_amount)::numeric(14, 2) AS gross_total,
            sum(l.advance_amount)::numeric(14, 2) AS advances_total,
            sum(l.net_amount)::numeric(14, 2) AS net_total
        FROM public.payroll_lines l
        WHERE l.payroll_run_id = v_run_id
    ) totals
    WHERE r.id = v_run_id;

    RETURN v_run_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_workshop_payroll_payment(
    p_payroll_line_id uuid,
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
    v_line public.payroll_lines%ROWTYPE;
    v_run public.payroll_runs%ROWTYPE;
    v_payment_id uuid;
    v_new_paid_amount numeric(14, 2);
    v_new_run_paid numeric(14, 2);
BEGIN
    SELECT * INTO v_line
    FROM public.payroll_lines
    WHERE id = p_payroll_line_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payroll line not found';
    END IF;

    SELECT * INTO v_run
    FROM public.payroll_runs
    WHERE id = v_line.payroll_run_id
    FOR UPDATE;

    IF p_amount IS NULL OR p_amount <= 0
       OR p_amount > v_line.net_amount - v_line.paid_amount
       OR p_payment_date IS NULL OR p_payment_date > current_date THEN
        RAISE EXCEPTION 'Payroll payment amount or date is invalid';
    END IF;

    v_new_paid_amount := v_line.paid_amount + p_amount;
    INSERT INTO public.payroll_payments (
        payroll_line_id, amount, payment_date, payment_method,
        reference_number, notes, recorded_by
    ) VALUES (
        p_payroll_line_id, p_amount, p_payment_date, p_payment_method,
        NULLIF(btrim(p_reference_number), ''), NULLIF(btrim(p_notes), ''), p_user_id
    )
    RETURNING id INTO v_payment_id;

    UPDATE public.payroll_lines
    SET paid_amount = v_new_paid_amount,
        payment_status = CASE
            WHEN v_new_paid_amount = net_amount THEN 'PAID'
            ELSE 'PARTIAL'
        END
    WHERE id = p_payroll_line_id;

    v_new_run_paid := v_run.paid_total + p_amount;
    UPDATE public.payroll_runs
    SET paid_total = v_new_run_paid,
        status = CASE
            WHEN v_new_run_paid = net_total THEN 'PAID'
            ELSE 'PARTIAL'
        END,
        updated_at = now()
    WHERE id = v_run.id;

    RETURN v_payment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_workshop_worker(text, text, numeric, text, uuid)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_workshop_worker(uuid, text, text, numeric, boolean, text, uuid)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_workshop_worker_attendance(uuid, date, numeric, uuid, text, uuid)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_workshop_worker_advance(uuid, numeric, date, text, text, text, uuid)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_workshop_payroll_run(date, date, uuid)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_workshop_payroll_payment(uuid, numeric, date, text, text, text, uuid)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_workshop_worker(text, text, numeric, text, uuid)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.update_workshop_worker(uuid, text, text, numeric, boolean, text, uuid)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.record_workshop_worker_attendance(uuid, date, numeric, uuid, text, uuid)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.record_workshop_worker_advance(uuid, numeric, date, text, text, text, uuid)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.create_workshop_payroll_run(date, date, uuid)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.record_workshop_payroll_payment(uuid, numeric, date, text, text, text, uuid)
    TO service_role;
