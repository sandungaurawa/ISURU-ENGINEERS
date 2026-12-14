CREATE OR REPLACE FUNCTION public.get_workshop_reports(
    p_date_from date,
    p_date_to date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_invoice_count bigint;
    v_invoice_total numeric;
    v_invoice_outstanding numeric;
    v_invoice_collections numeric;
    v_expense_count bigint;
    v_expense_total numeric;
    v_expense_outstanding numeric;
    v_expense_payments numeric;
    v_payroll_earned numeric;
    v_payroll_payments numeric;
    v_worker_advances numeric;
    v_scrap_sales numeric;
    v_scrap_weight numeric;
    v_material_cost numeric;
    v_material_quantity numeric;
    v_monthly jsonb;
    v_expense_categories jsonb;
    v_job_statuses jsonb;
    v_materials jsonb;
BEGIN
    IF p_date_from IS NULL OR p_date_to IS NULL
       OR p_date_to < p_date_from
       OR p_date_to - p_date_from > 3660 THEN
        RAISE EXCEPTION 'Select a valid report period of ten years or less';
    END IF;

    SELECT
        count(*),
        coalesce(sum(i.total_amount) FILTER (
            WHERE i.status NOT IN ('DRAFT', 'VOID')
        ), 0),
        coalesce(sum(i.total_amount - i.paid_amount) FILTER (
            WHERE i.status NOT IN ('DRAFT', 'VOID')
        ), 0)
    INTO v_invoice_count, v_invoice_total, v_invoice_outstanding
    FROM public.invoices i
    WHERE i.invoice_date BETWEEN p_date_from AND p_date_to;

    SELECT coalesce(sum(p.amount), 0)
    INTO v_invoice_collections
    FROM public.invoice_payments p
    WHERE p.payment_date BETWEEN p_date_from AND p_date_to;

    SELECT
        count(*),
        coalesce(sum(e.amount), 0),
        coalesce(sum(e.amount - e.paid_amount), 0)
    INTO v_expense_count, v_expense_total, v_expense_outstanding
    FROM public.expenses e
    WHERE e.expense_date BETWEEN p_date_from AND p_date_to;

    SELECT coalesce(sum(p.amount), 0)
    INTO v_expense_payments
    FROM public.expense_payments p
    WHERE p.payment_date BETWEEN p_date_from AND p_date_to;

    SELECT coalesce(sum(a.paid_days * a.daily_rate), 0)
    INTO v_payroll_earned
    FROM public.worker_attendance a
    WHERE a.work_date BETWEEN p_date_from AND p_date_to;

    SELECT coalesce(sum(p.amount), 0)
    INTO v_payroll_payments
    FROM public.payroll_payments p
    WHERE p.payment_date BETWEEN p_date_from AND p_date_to;

    SELECT coalesce(sum(a.amount), 0)
    INTO v_worker_advances
    FROM public.worker_advances a
    WHERE a.advance_date BETWEEN p_date_from AND p_date_to;

    SELECT
        coalesce(sum(s.total_value), 0),
        coalesce(sum(s.weight_kg), 0)
    INTO v_scrap_sales, v_scrap_weight
    FROM public.material_scrap_sales s
    WHERE (s.sold_at AT TIME ZONE 'Asia/Colombo')::date
        BETWEEN p_date_from AND p_date_to;

    SELECT
        coalesce(sum(i.total_cost), 0),
        coalesce(sum(i.quantity), 0)
    INTO v_material_cost, v_material_quantity
    FROM public.material_usage_records r
    JOIN public.material_usage_items i ON i.usage_record_id = r.id
    WHERE (r.usage_date AT TIME ZONE 'Asia/Colombo')::date
        BETWEEN p_date_from AND p_date_to;

    SELECT coalesce(
        jsonb_agg(
            jsonb_build_object(
                'month', activity.month,
                'invoiced', activity.invoiced,
                'expenses', activity.expenses,
                'material_cost', activity.material_cost,
                'labour_earned', activity.labour_earned
            )
            ORDER BY activity.month
        ),
        '[]'::jsonb
    )
    INTO v_monthly
    FROM (
        SELECT
            entries.month,
            sum(entries.invoiced)::numeric(14, 2) AS invoiced,
            sum(entries.expenses)::numeric(14, 2) AS expenses,
            sum(entries.material_cost)::numeric(14, 2) AS material_cost,
            sum(entries.labour_earned)::numeric(14, 2) AS labour_earned
        FROM (
            SELECT
                date_trunc('month', i.invoice_date)::date AS month,
                coalesce(sum(i.total_amount) FILTER (
                    WHERE i.status NOT IN ('DRAFT', 'VOID')
                ), 0) AS invoiced,
                0::numeric AS expenses,
                0::numeric AS material_cost,
                0::numeric AS labour_earned
            FROM public.invoices i
            WHERE i.invoice_date BETWEEN p_date_from AND p_date_to
            GROUP BY 1

            UNION ALL

            SELECT
                date_trunc('month', e.expense_date)::date,
                0::numeric,
                sum(e.amount),
                0::numeric,
                0::numeric
            FROM public.expenses e
            WHERE e.expense_date BETWEEN p_date_from AND p_date_to
            GROUP BY 1

            UNION ALL

            SELECT
                date_trunc('month', r.usage_date AT TIME ZONE 'Asia/Colombo')::date,
                0::numeric,
                0::numeric,
                sum(i.total_cost),
                0::numeric
            FROM public.material_usage_records r
            JOIN public.material_usage_items i ON i.usage_record_id = r.id
            WHERE (r.usage_date AT TIME ZONE 'Asia/Colombo')::date
                BETWEEN p_date_from AND p_date_to
            GROUP BY 1

            UNION ALL

            SELECT
                date_trunc('month', a.work_date)::date,
                0::numeric,
                0::numeric,
                0::numeric,
                sum(a.paid_days * a.daily_rate)
            FROM public.worker_attendance a
            WHERE a.work_date BETWEEN p_date_from AND p_date_to
            GROUP BY 1
        ) entries
        GROUP BY entries.month
    ) activity;

    SELECT coalesce(
        jsonb_agg(
            jsonb_build_object(
                'category', grouped.category,
                'amount', grouped.amount,
                'count', grouped.record_count
            )
            ORDER BY grouped.amount DESC, grouped.category
        ),
        '[]'::jsonb
    )
    INTO v_expense_categories
    FROM (
        SELECT e.category, sum(e.amount)::numeric(14, 2) AS amount, count(*) AS record_count
        FROM public.expenses e
        WHERE e.expense_date BETWEEN p_date_from AND p_date_to
        GROUP BY e.category
    ) grouped;

    SELECT coalesce(
        jsonb_agg(
            jsonb_build_object(
                'status', grouped.status,
                'count', grouped.record_count,
                'estimated_amount', grouped.estimated_amount
            )
            ORDER BY grouped.status
        ),
        '[]'::jsonb
    )
    INTO v_job_statuses
    FROM (
        SELECT
            j.status,
            count(*) AS record_count,
            coalesce(sum(j.estimated_amount), 0)::numeric(14, 2) AS estimated_amount
        FROM public.jobs j
        GROUP BY j.status
    ) grouped;

    SELECT coalesce(
        jsonb_agg(
            jsonb_build_object(
                'product_id', grouped.product_id,
                'name', grouped.name,
                'quantity', grouped.quantity,
                'cost', grouped.cost
            )
            ORDER BY grouped.cost DESC, grouped.name
        ),
        '[]'::jsonb
    )
    INTO v_materials
    FROM (
        SELECT
            p.id AS product_id,
            p.name,
            sum(i.quantity)::numeric(14, 3) AS quantity,
            sum(i.total_cost)::numeric(14, 2) AS cost
        FROM public.material_usage_records r
        JOIN public.material_usage_items i ON i.usage_record_id = r.id
        JOIN public.products p ON p.id = i.product_id
        WHERE (r.usage_date AT TIME ZONE 'Asia/Colombo')::date
            BETWEEN p_date_from AND p_date_to
        GROUP BY p.id, p.name
        ORDER BY sum(i.total_cost) DESC, p.name
        LIMIT 10
    ) grouped;

    RETURN jsonb_build_object(
        'period', jsonb_build_object('from', p_date_from, 'to', p_date_to),
        'invoices', jsonb_build_object(
            'count', v_invoice_count,
            'invoiced', v_invoice_total,
            'outstanding', v_invoice_outstanding,
            'collections', v_invoice_collections
        ),
        'expenses', jsonb_build_object(
            'count', v_expense_count,
            'incurred', v_expense_total,
            'outstanding', v_expense_outstanding,
            'payments', v_expense_payments,
            'by_category', v_expense_categories
        ),
        'payroll', jsonb_build_object(
            'earned', v_payroll_earned,
            'payments', v_payroll_payments,
            'advances', v_worker_advances
        ),
        'materials', jsonb_build_object(
            'consumed_cost', v_material_cost,
            'consumed_quantity', v_material_quantity,
            'top_consumed', v_materials
        ),
        'scrap_sales', jsonb_build_object(
            'revenue', v_scrap_sales,
            'weight_kg', v_scrap_weight
        ),
        'jobs_by_status', v_job_statuses,
        'monthly_activity', v_monthly
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_workshop_reports(date, date)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_workshop_reports(date, date)
    TO service_role;
