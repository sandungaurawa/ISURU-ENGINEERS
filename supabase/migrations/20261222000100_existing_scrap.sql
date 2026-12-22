BEGIN;
ALTER TABLE public.material_scrap ALTER COLUMN product_id DROP NOT NULL;
ALTER TABLE public.material_scrap ADD COLUMN IF NOT EXISTS workshop_label text;
ALTER TABLE public.material_scrap DROP CONSTRAINT IF EXISTS scrap_workshop_origin;
ALTER TABLE public.material_scrap ADD CONSTRAINT scrap_workshop_origin CHECK (
 (product_id IS NOT NULL AND workshop_label IS NULL) OR
 (product_id IS NULL AND workshop_label IS NOT NULL AND length(trim(workshop_label)) BETWEEN 1 AND 120
 AND inventory_item_id IS NULL AND source_issue_item_id IS NULL)
) NOT VALID;

CREATE OR REPLACE FUNCTION public.record_existing_scrap(
 p_label text, p_weight_kg numeric, p_cost_per_kg numeric, p_selling_price_per_kg numeric,
 p_notes text, p_created_by uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE
 suffix text := to_char(clock_timestamp(),'YYYYMMDD-HH24MISSMS')||'-'||left(gen_random_uuid()::text,8);
 tx uuid;
 scrap uuid;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.app_users WHERE id=p_created_by AND status='approved' AND role IN ('admin','manager')) THEN
   RAISE EXCEPTION 'Manager access required' USING ERRCODE='42501';
 END IF;
 IF coalesce(length(trim(p_label)),0) NOT BETWEEN 1 AND 120 OR length(p_notes)>2000
 OR p_weight_kg IS NULL OR p_weight_kg NOT BETWEEN 0.001 AND 999999999.999 OR round(p_weight_kg,3)<>p_weight_kg
 OR p_cost_per_kg IS NULL OR p_cost_per_kg NOT BETWEEN 0 AND 9999999999.99
 OR p_selling_price_per_kg NOT BETWEEN 0 AND 9999999999.99 THEN
   RAISE EXCEPTION 'Check scrap name, weight and prices' USING ERRCODE='22023';
 END IF;
 INSERT INTO public.inventory_transactions(transaction_code,transaction_type,transaction_date,reference_number,job_id,status,notes,created_by)
 VALUES ('SCR-'||suffix,'SCRAP',now(),'OLD-'||suffix,NULL,'POSTED',trim(p_notes),p_created_by) RETURNING id INTO tx;
 INSERT INTO public.material_scrap(scrap_code,workshop_label,product_id,inventory_item_id,source_issue_item_id,transaction_id,weight_kg,status,cost_per_kg,selling_price_per_kg,total_selling_value,sold_weight_kg,notes,created_by)
 VALUES ('OLD-'||suffix,trim(p_label),NULL,NULL,NULL,tx,p_weight_kg,'AVAILABLE',p_cost_per_kg,p_selling_price_per_kg,0,0,trim(p_notes),p_created_by)
 RETURNING id INTO scrap;
 RETURN scrap;
END;
$$;
REVOKE ALL ON FUNCTION public.record_existing_scrap(text,numeric,numeric,numeric,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_existing_scrap(text,numeric,numeric,numeric,text,uuid) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
