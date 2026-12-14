CREATE TABLE IF NOT EXISTS public.jobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    job_code text NOT NULL UNIQUE,
    title text NOT NULL,
    customer_id uuid NOT NULL
        REFERENCES public.customers(id) ON DELETE RESTRICT,
    job_type_id uuid NOT NULL
        REFERENCES public.job_types(id) ON DELETE RESTRICT,
    description text,
    status text NOT NULL DEFAULT 'PLANNED',
    start_date date,
    due_date date,
    completed_at timestamptz,
    estimated_amount numeric(14, 2) NOT NULL DEFAULT 0,
    notes text,
    created_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    updated_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT jobs_title_length CHECK (
        char_length(btrim(title)) BETWEEN 2 AND 150
    ),
    CONSTRAINT jobs_description_length CHECK (
        description IS NULL OR char_length(description) <= 2000
    ),
    CONSTRAINT jobs_notes_length CHECK (
        notes IS NULL OR char_length(notes) <= 2000
    ),
    CONSTRAINT jobs_status_valid CHECK (
        status IN ('PLANNED', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CANCELLED')
    ),
    CONSTRAINT jobs_estimated_amount_nonnegative CHECK (estimated_amount >= 0),
    CONSTRAINT jobs_date_order CHECK (
        start_date IS NULL OR due_date IS NULL OR due_date >= start_date
    )
);

CREATE INDEX IF NOT EXISTS idx_jobs_customer_created
    ON public.jobs (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_jobs_type_status
    ON public.jobs (job_type_id, status);

CREATE INDEX IF NOT EXISTS idx_jobs_status_due_date
    ON public.jobs (status, due_date);

ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.jobs TO service_role;
