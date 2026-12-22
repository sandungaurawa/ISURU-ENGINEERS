BEGIN;
ALTER TABLE public.quotations DROP CONSTRAINT IF EXISTS quotations_status_valid;
ALTER TABLE public.quotations ADD CONSTRAINT quotations_status_valid CHECK
 (status IN ('DRAFT','SENT','APPROVED','REJECTED','EXPIRED','CONVERTED','SUPERSEDED'));

CREATE TABLE IF NOT EXISTS public.quotation_estimates (
 quotation_id uuid PRIMARY KEY REFERENCES public.quotations(id),
 previous_id uuid UNIQUE REFERENCES public.quotations(id),
 previous_number text,
 costs jsonb
);
ALTER TABLE public.quotation_estimates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quotation_estimates FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.quotation_estimates TO service_role;

CREATE OR REPLACE FUNCTION public.save_quotation_estimate(
 p_title text, p_customer_id uuid, p_job_type_id uuid, p_description text,
 p_valid_until date, p_discount_amount numeric, p_notes text, p_items jsonb,
 p_user_id uuid, p_image text, p_caption text, p_previous uuid, p_costs jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
 new_id uuid;
 old_number text;
BEGIN
 IF p_previous IS NOT NULL THEN
   UPDATE public.quotations SET status='SUPERSEDED',updated_by=p_user_id,updated_at=now()
   WHERE id=p_previous AND customer_id=p_customer_id AND job_id IS NULL
   AND status IN ('DRAFT','SENT','REJECTED','EXPIRED')
   RETURNING quotation_number INTO old_number;
   IF NOT FOUND THEN RAISE EXCEPTION 'Revision unavailable' USING ERRCODE='P0002'; END IF;
 END IF;
 new_id := public.create_workshop_quotation(p_title,p_customer_id,p_job_type_id,p_description,
   p_valid_until,p_discount_amount,p_notes,p_items,p_user_id);
 IF p_image IS NOT NULL THEN
   INSERT INTO public.quotation_sketches(quotation_id,image,caption)
   VALUES(new_id,p_image,coalesce(p_caption,''));
 END IF;
 INSERT INTO public.quotation_estimates(quotation_id,previous_id,previous_number,costs)
 VALUES(new_id,p_previous,old_number,p_costs);
 RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_quotation_estimate(text,uuid,uuid,text,date,numeric,text,jsonb,uuid,text,text,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_quotation_estimate(text,uuid,uuid,text,date,numeric,text,jsonb,uuid,text,text,uuid,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
