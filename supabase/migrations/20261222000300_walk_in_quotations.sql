BEGIN;
ALTER TABLE public.quotations
 ALTER COLUMN customer_id DROP NOT NULL,
 ADD COLUMN IF NOT EXISTS walk_in_name varchar(150),
 ADD COLUMN IF NOT EXISTS walk_in_phone varchar(50);

CREATE OR REPLACE FUNCTION public.create_workshop_quotation(
    p_title text,
    p_customer_id uuid,
    p_job_type_id uuid,
    p_description text,
    p_valid_until date,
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
    v_id uuid;
    v_subtotal numeric;
    v_discount numeric(14, 2);
    v_number text;
BEGIN
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Quotation lines must be a JSON array';
    END IF;
    IF jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 100 THEN
        RAISE EXCEPTION 'Quotation must contain between 1 and 100 lines';
    END IF;

    IF (p_customer_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.customers
        WHERE id = p_customer_id AND is_active = true
    )) OR NOT EXISTS (
        SELECT 1 FROM public.job_types
        WHERE id = p_job_type_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Select an active customer and job type';
    END IF;

    SELECT sum(round(
        (line->>'quantity')::numeric * (line->>'unit_price')::numeric, 2
    ))
    INTO v_subtotal
    FROM jsonb_array_elements(p_items) AS lines(line);

    v_discount := COALESCE(p_discount_amount, 0);
    IF v_subtotal IS NULL OR v_subtotal < 0 OR v_subtotal > 999999999999.99
       OR v_discount < 0 OR v_discount > v_subtotal THEN
        RAISE EXCEPTION 'Quotation amount is invalid';
    END IF;

    v_number := 'QUO-' || to_char(current_date, 'YYYYMMDD') || '-' ||
        lpad(nextval('public.quotation_code_seq')::text, 6, '0');

    INSERT INTO public.quotations (
        quotation_number, title, customer_id, job_type_id, description,
        valid_until, subtotal, discount_amount, total_amount, notes,
        created_by, updated_by
    ) VALUES (
        v_number, p_title, p_customer_id, p_job_type_id, p_description,
        p_valid_until, v_subtotal, v_discount, v_subtotal - v_discount,
        p_notes, p_user_id, p_user_id
    )
    RETURNING id INTO v_id;

    INSERT INTO public.quotation_items (
        quotation_id, description, item_type, product_id, quantity, unit, unit_price
    )
    SELECT
        v_id,
        line->>'description',
        COALESCE(line->>'item_type', 'SERVICE'),
        NULLIF(line->>'product_id', '')::uuid,
        (line->>'quantity')::numeric,
        COALESCE(NULLIF(line->>'unit', ''), 'unit'),
        (line->>'unit_price')::numeric
    FROM jsonb_array_elements(p_items) AS lines(line);

    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.convert_quotation_to_job(
    p_quotation_id uuid,
    p_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_quotation public.quotations%ROWTYPE;
    v_job_id uuid;
    v_job_code text;
BEGIN
    SELECT * INTO v_quotation
    FROM public.quotations
    WHERE id = p_quotation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Quotation not found';
    END IF;

    IF v_quotation.job_id IS NOT NULL THEN
        RETURN v_quotation.job_id;
    END IF;

    IF v_quotation.customer_id IS NULL THEN RAISE EXCEPTION 'Select a registered customer before conversion'; END IF;
    IF v_quotation.status <> 'APPROVED' THEN
        RAISE EXCEPTION 'Only approved quotations can be converted';
    END IF;

    v_job_code := 'JOB-' || to_char(current_date, 'YYYYMMDD') || '-' ||
        upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

    INSERT INTO public.jobs (
        job_code, title, customer_id, job_type_id, description, status,
        estimated_amount, notes, created_by, updated_by
    ) VALUES (
        v_job_code, v_quotation.title, v_quotation.customer_id,
        v_quotation.job_type_id, v_quotation.description, 'PLANNED',
        v_quotation.total_amount,
        concat_ws(E'\n', v_quotation.notes, 'Created from quotation ' || v_quotation.quotation_number),
        p_user_id, p_user_id
    )
    RETURNING id INTO v_job_id;

    UPDATE public.quotations
    SET status = 'CONVERTED',
        job_id = v_job_id,
        updated_by = p_user_id,
        updated_at = now()
    WHERE id = p_quotation_id;

    RETURN v_job_id;
END;
$$;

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
   WHERE id=p_previous AND customer_id IS NOT DISTINCT FROM p_customer_id AND job_id IS NULL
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

CREATE OR REPLACE FUNCTION public.save_walk_in_quotation(
 p_title text, p_job_type_id uuid, p_description text, p_valid_until date,
 p_discount_amount numeric, p_notes text, p_items jsonb, p_user_id uuid,
 p_image text, p_caption text, p_previous uuid, p_costs jsonb,
 p_name text, p_phone text
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE q uuid;
BEGIN
 q := public.save_quotation_estimate(p_title,NULL,p_job_type_id,p_description,p_valid_until,
   p_discount_amount,p_notes,p_items,p_user_id,p_image,p_caption,p_previous,p_costs);
 UPDATE public.quotations SET walk_in_name=nullif(trim(p_name),''),walk_in_phone=nullif(trim(p_phone),'') WHERE id=q;
 RETURN q;
END;
$$;

CREATE OR REPLACE FUNCTION public.convert_walk_in_quotation(p_quotation_id uuid,p_customer_id uuid,p_user_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM 1 FROM public.customers WHERE id=p_customer_id AND is_active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Select an active customer'; END IF;
 UPDATE public.quotations SET customer_id=p_customer_id,updated_by=p_user_id,updated_at=now()
 WHERE id=p_quotation_id AND status='APPROVED' AND customer_id IS NULL AND job_id IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Only an approved walk-in quotation can be linked'; END IF;
 RETURN public.convert_quotation_to_job(p_quotation_id,p_user_id);
END;
$$;
REVOKE ALL ON FUNCTION public.save_walk_in_quotation(text,uuid,text,date,numeric,text,jsonb,uuid,text,text,uuid,jsonb,text,text), public.convert_walk_in_quotation(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_walk_in_quotation(text,uuid,text,date,numeric,text,jsonb,uuid,text,text,uuid,jsonb,text,text), public.convert_walk_in_quotation(uuid,uuid,uuid) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
