-- Include cumulative sales in the locked row used for the overflow check.
CREATE OR REPLACE FUNCTION public.sell_material_scrap(
    p_scrap_id uuid,
    p_weight_kg numeric,
    p_selling_price_per_kg numeric,
    p_buyer_name text,
    p_reference_number text,
    p_notes text,
    p_sold_by uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_scrap record;
    v_sale_id uuid;
    v_sale_code text;
    v_transaction_id uuid;
    v_transaction_code text;
    v_price numeric;
    v_total_value numeric;
    v_sold_weight numeric;
BEGIN
    IF p_sold_by IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.app_users
        WHERE id = p_sold_by
          AND status = 'approved'
          AND role IN ('admin', 'manager')
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '42501',
            MESSAGE = 'An approved administrator or manager is required.';
    END IF;

    IF p_scrap_id IS NULL
       OR p_weight_kg IS NULL
       OR p_weight_kg < 0.001
       OR (p_selling_price_per_kg IS NOT NULL
           AND (p_selling_price_per_kg < 0
                OR p_selling_price_per_kg > 9999999999.99))
       OR length(coalesce(p_buyer_name, '')) > 150
       OR length(coalesce(p_reference_number, '')) > 100
       OR length(coalesce(p_notes, '')) > 2000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Enter valid scrap sale details.';
    END IF;

    SELECT id, scrap_code, weight_kg, sold_weight_kg, status, total_selling_value,
           selling_price_per_kg
    INTO v_scrap
    FROM public.material_scrap
    WHERE id = p_scrap_id
    FOR UPDATE;

    IF NOT FOUND OR v_scrap.status <> 'AVAILABLE' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select scrap that is still available for sale.';
    END IF;

    IF p_weight_kg > v_scrap.weight_kg - v_scrap.sold_weight_kg THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Sale weight exceeds the unsold scrap weight.';
    END IF;

    v_price := coalesce(p_selling_price_per_kg, v_scrap.selling_price_per_kg);
    IF v_price IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Enter a selling price per kilogram.';
    END IF;

    IF p_weight_kg * v_price > 9999999999.99
       OR coalesce(v_scrap.total_selling_value, 0)
          + round(p_weight_kg * v_price, 2) > 9999999999.99 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Scrap sale value exceeds the allowed amount.';
    END IF;

    v_total_value := round(p_weight_kg * v_price, 2);
    v_sold_weight := v_scrap.sold_weight_kg + p_weight_kg;
    v_sale_code :=
        'SCS-' ||
        to_char(clock_timestamp(), 'YYYYMMDD-HH24MISSMS') ||
        '-' ||
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    v_transaction_code := v_sale_code;

    INSERT INTO public.inventory_transactions (
        transaction_code,
        transaction_type,
        transaction_date,
        reference_number,
        status,
        notes,
        created_by
    )
    VALUES (
        v_transaction_code,
        'SCRAP',
        now(),
        coalesce(nullif(btrim(p_reference_number), ''), v_scrap.scrap_code),
        'POSTED',
        nullif(btrim(p_notes), ''),
        p_sold_by
    )
    RETURNING id INTO v_transaction_id;

    INSERT INTO public.material_scrap_sales (
        sale_code,
        scrap_id,
        transaction_id,
        weight_kg,
        selling_price_per_kg,
        total_value,
        buyer_name,
        reference_number,
        notes,
        sold_by
    )
    VALUES (
        v_sale_code,
        v_scrap.id,
        v_transaction_id,
        p_weight_kg,
        v_price,
        v_total_value,
        nullif(btrim(p_buyer_name), ''),
        nullif(btrim(p_reference_number), ''),
        nullif(btrim(p_notes), ''),
        p_sold_by
    )
    RETURNING id INTO v_sale_id;

    UPDATE public.material_scrap
    SET sold_weight_kg = v_sold_weight,
        total_selling_value = coalesce(total_selling_value, 0) + v_total_value,
        status = CASE
            WHEN v_sold_weight = v_scrap.weight_kg THEN 'SOLD'
            ELSE 'AVAILABLE'
        END,
        sold_at = CASE
            WHEN v_sold_weight = v_scrap.weight_kg THEN now()
            ELSE sold_at
        END,
        updated_at = now()
    WHERE id = v_scrap.id;

    RETURN v_sale_id;
END;
$$;

REVOKE ALL ON FUNCTION public.sell_material_scrap(uuid, numeric, numeric, text, text, text, uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sell_material_scrap(uuid, numeric, numeric, text, text, text, uuid)
    TO service_role;
