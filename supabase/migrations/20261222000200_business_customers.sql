BEGIN;
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS business_name varchar(150),
  ADD COLUMN IF NOT EXISTS contact_person varchar(150),
  ADD COLUMN IF NOT EXISTS contact_phone varchar(50),
  ADD COLUMN IF NOT EXISTS business_registration_number varchar(100),
  ADD COLUMN IF NOT EXISTS billing_address varchar(1000);
NOTIFY pgrst, 'reload schema';
COMMIT;
