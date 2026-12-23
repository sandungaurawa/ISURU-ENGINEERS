import { supabaseAdmin as db } from '@/lib/supabase/admin'
import { workshopDate } from './tools'

async function ownerSummary(today: string, start: string) {
  const [report, advances, cutRows, security, payments, deposits] = await Promise.all([
    db.rpc('get_workshop_reports', { p_date_from: start, p_date_to: today }),
    db.rpc('customer_advance_total', { p_from: start, p_to: today }),
    db
      .from('inventory_cut_details')
      .select('line_cost,inventory_cut_batches!inner(created_at)', { count: 'exact' })
      .gte('inventory_cut_batches.created_at', start + 'T00:00:00+05:30')
      .lte('inventory_cut_batches.created_at', new Date().toISOString()),
    db
      .from('admin_account_audit')
      .select('action,occurred_at,actor_username,target_username', { count: 'exact' })
      .in('action', ['delete_account', 'reset_password', 'change_password'])
      .gte('occurred_at', today + 'T00:00:00+05:30')
      .order('occurred_at', { ascending: false })
      .limit(3),
    db
      .from('invoice_payments')
      .select('amount,payment_date,created_at,invoices(invoice_number)')
      .order('created_at', { ascending: false })
      .limit(5),
    db
      .from('customer_advances')
      .select('amount,payment_date,created_at,jobs(job_code)')
      .order('created_at', { ascending: false })
      .limit(5),
  ])
  const r = report.data
  const cuts =
    cutRows.data && cutRows.count === cutRows.data.length
      ? cutRows.data.reduce((n, c) => n + Math.round(Number(c.line_cost) * 100), 0) / 100
      : null
  const one = <T>(x: T | T[]) => (Array.isArray(x) ? x[0] : x)
  return {
    security: security.count,
    latestSecurity: security.data?.[0] ?? null,
    recent:
      payments.data && deposits.data
        ? [
            ...payments.data.map((p) => ({
              code: one(p.invoices)?.invoice_number,
              amount: p.amount,
              day: p.payment_date,
              time: p.created_at,
              section: 'invoices',
            })),
            ...deposits.data.map((p) => ({
              code: one(p.jobs)?.job_code,
              amount: p.amount,
              day: p.payment_date,
              time: p.created_at,
              section: 'jobs',
            })),
          ]
            .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
            .slice(0, 5)
        : null,
    month: r
      ? {
          invoiced: r.invoices.invoiced,
          paid: r.invoices.collections,
          advances: advances.data ?? null,
          usage: r.materials.consumed_cost,
          cuts,
          labour: r.payroll.earned,
          expenses: r.expenses.incurred,
        }
      : null,
  }
}

export async function activity(admin: boolean) {
  const today = workshopDate(),
    start = today.slice(0, 7) + '01'
  const [done, owner, billing, drawings] = await Promise.all([
    db
      .from('jobs')
      .select('job_types(name)', { count: 'exact' })
      .eq('status', 'COMPLETED')
      .gte('completed_at', start + 'T00:00:00+05:30')
      .lte('completed_at', new Date().toISOString()),
    admin ? ownerSummary(today, start) : null,
    db
      .from('jobs')
      .select(
        'job_code,title,completed_at,customers(name,business_name),invoices(invoice_number,status),issued:invoices()',
        { count: 'exact' },
      )
      .eq('status', 'COMPLETED')
      .in('issued.status', ['ISSUED', 'PARTIAL', 'PAID'])
      .is('issued', null)
      .order('completed_at', { ascending: true })
      .limit(20),
    db
      .from('jobs')
      .select('id,job_drawings(revision,approved_at),quotations(status,quotation_sketches(quotation_id))')
      .in('status', ['PLANNED', 'IN_PROGRESS', 'ON_HOLD']),
  ])
  const categories = new Map<string, number>()
  for (const job of done.data ?? []) {
    const type = Array.isArray(job.job_types) ? job.job_types[0] : job.job_types
    if (type?.name) categories.set(type.name, (categories.get(type.name) ?? 0) + 1)
  }
  return {
    billing: billing.data
      ? {
          count: billing.count,
          rows: billing.data.map((job) => {
            const customer = Array.isArray(job.customers) ? job.customers[0] : job.customers
            return {
              code: job.job_code,
              title: job.title,
              customer: customer?.business_name || customer?.name,
              draft: job.invoices.find((i) => i.status === 'DRAFT')?.invoice_number,
            }
          }),
        }
      : null,
    drawings:
      drawings.data?.map((job) => {
        const latest = job.job_drawings.sort((a, b) => b.revision - a.revision)[0]
        const original = job.quotations.some(
          (q) =>
            q.status === 'CONVERTED' &&
            (Array.isArray(q.quotation_sketches)
              ? q.quotation_sketches.length > 0
              : !!q.quotation_sketches),
        )
        return {
          id: job.id,
          status: latest ? (latest.approved_at ? 'ready' : 'review') : original ? 'ready' : 'missing',
        }
      }) ?? null,
    completed: done.count,
    top: done.count === done.data?.length ? [...categories].sort((a, b) => b[1] - a[1]).slice(0, 3) : null,
    owner,
  }
}
export type Activity = Awaited<ReturnType<typeof activity>>
