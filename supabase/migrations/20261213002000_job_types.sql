CREATE TABLE IF NOT EXISTS public.job_types (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    description text,
    is_active boolean NOT NULL DEFAULT true,
    created_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    updated_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT job_types_name_length CHECK (
        char_length(btrim(name)) BETWEEN 2 AND 100
    ),
    CONSTRAINT job_types_description_length CHECK (
        description IS NULL OR char_length(description) <= 500
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_job_types_name_ci
    ON public.job_types (lower(name));

CREATE INDEX IF NOT EXISTS idx_job_types_active_name
    ON public.job_types (is_active, name);

ALTER TABLE public.job_types ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.job_types TO service_role;
