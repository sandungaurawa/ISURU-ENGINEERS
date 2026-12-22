BEGIN;

CREATE TABLE IF NOT EXISTS public.quotation_sketches (
  quotation_id uuid PRIMARY KEY REFERENCES public.quotations(id) ON DELETE CASCADE,
  image text NOT NULL CHECK (length(image) BETWEEN 30 AND 2000000
    AND image LIKE 'data:image/jpeg;base64,/9j/%'),
  caption text NOT NULL DEFAULT '' CHECK (length(caption) <= 200)
);
ALTER TABLE public.quotation_sketches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quotation_sketches FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.quotation_sketches TO service_role;

-- Both writes roll back if the sketch cannot be attached.
CREATE OR REPLACE FUNCTION public.create_quotation_with_sketch(
  p_title text, p_customer_id uuid, p_job_type_id uuid, p_description text,
  p_valid_until date, p_discount_amount numeric, p_notes text, p_items jsonb,
  p_user_id uuid, p_image text, p_caption text
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
  quote_id uuid;
BEGIN
  quote_id := public.create_workshop_quotation(
    p_title,p_customer_id,p_job_type_id,p_description,p_valid_until,
    p_discount_amount,p_notes,p_items,p_user_id
  );
  INSERT INTO public.quotation_sketches(quotation_id,image,caption)
    VALUES(quote_id,p_image,p_caption);
  RETURN quote_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_quotation_with_sketch(text,uuid,uuid,text,date,numeric,text,jsonb,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_quotation_with_sketch(text,uuid,uuid,text,date,numeric,text,jsonb,uuid,text,text) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
