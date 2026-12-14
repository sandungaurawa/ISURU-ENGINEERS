ALTER TABLE public.app_users
    ADD COLUMN IF NOT EXISTS ui_language text NOT NULL DEFAULT 'si';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.app_users'::regclass
          AND conname = 'app_users_ui_language_check'
    ) THEN
        ALTER TABLE public.app_users
            ADD CONSTRAINT app_users_ui_language_check
            CHECK (ui_language IN ('si', 'en'));
    END IF;
END;
$$;
