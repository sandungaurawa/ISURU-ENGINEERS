import { supabaseAdmin as db } from './supabase/admin'
import { activity } from './dashboardActivity'
import { workshopDate } from './tools'
import { summarize, type Snapshot, type Bill } from './workshopOverview'
import { priority } from './workshopMaterials'

const blank: Snapshot = {
  jobs: null,
  materials: null,
  balances: null,
  customers: null,
  quotes: null,
  bills: null,
  workers: null,
  attendance: null,
  tools: null,
  events: null,
}

async function all<T>(
  fetchPage: (offset: number) => PromiseLike<{ data: T[] | null; count: number | null; error: unknown }>,
) {
  const items: T[] = []
  for (;;) {
    const { data, count, error } = await fetchPage(items.length)
    if (error || !data || count == null) return null
    items.push(...data)
    if (items.length === count) return items
    if (!data.length || items.length > count) return null
  }
}

export async function materialSummary(admin: boolean) {
  const [materials, balances, pieces, scrap, transactions] = await Promise.all([
    all((i) =>
      db
        .from('products')
        .select('id,name,sku,category,unit,reorder_level,tracking_method,cost_price', { count: 'exact' })
        .eq('is_active', true)
        .order('id')
        .range(i, i + 499),
    ),
    all((i) =>
      db
        .from('inventory_balances')
        .select('product_id,quantity', { count: 'exact' })
        .order('product_id')
        .range(i, i + 499),
    ),
    all((i) =>
      db
        .from('inventory_items')
        .select(
          'id,product_id,unit_cost,item_type,opening_piece,current_length,length_unit,location,inventory_code',
          { count: 'exact' },
        )
        .eq('status', 'AVAILABLE')
        .is('voided_at', null)
        .order('id')
        .range(i, i + 499),
    ),
    all((i) =>
      db
        .from('material_scrap')
        .select('weight_kg,sold_weight_kg', { count: 'exact' })
        .eq('status', 'AVAILABLE')
        .order('id')
        .range(i, i + 499),
    ),
    db
      .from('inventory_transactions')
      .select('transaction_code,transaction_date,transaction_type')
      .eq('status', 'POSTED')
      .order('transaction_date', { ascending: false })
      .limit(6),
  ])
  if (!materials || !balances) throw Error('Missing inventory')
  const lookup = new Map(materials.map((p) => [p.id, p]))
  const qty = new Map(balances.map((b) => [b.product_id, Number(b.quantity)]))
  const available = pieces?.filter((p) => lookup.get(p.product_id)?.tracking_method === 'INDIVIDUAL')
  const cuts = available
    ?.filter((p) => p.opening_piece || p.item_type === 'OFFCUT')
    .map((p) => {
      const product = lookup.get(p.product_id)!
      return {
        code: p.inventory_code,
        sku: product.sku,
        name: product.name,
        length: p.current_length,
        unit: p.length_unit,
        location: p.location,
      }
    })
  const groups = new Map<string, { name: string; count: number; low: number }>()
  const reorder = materials
    .map((p) => {
      const balance = qty.get(p.id) ?? 0
      const name = p.category || '—'
      const group = groups.get(name) ?? { name, count: 0, low: 0 }
      group.count++
      if (balance <= Number(p.reorder_level)) group.low++
      groups.set(name, group)
      return {
        id: p.id,
        name: p.name,
        sku: p.sku,
        qty: balance,
        threshold: Number(p.reorder_level),
        unit: p.tracking_method === 'INDIVIDUAL' ? 'pcs' : p.unit,
        category: name,
      }
    })
    .filter((row) => row.qty <= row.threshold)
    .sort(
      (a, b) =>
        Number(a.qty > 0) - Number(b.qty > 0) ||
        priority(a.category) - priority(b.category) ||
        a.name.localeCompare(b.name),
    )
  return {
    total: materials.length,
    reorder,
    empty: reorder.filter((r) => r.qty <= 0).length,
    groups: [...groups.values()].sort((a, b) => priority(a.name) - priority(b.name) || b.count - a.count),
    valuation:
      admin && pieces ? summarize({ ...blank, materials, balances, pieces }, true).stock?.valuation : null,
    originals: available && cuts ? available.length - cuts.length : null,
    cuts: cuts ?? null,
    scrap: scrap
      ? scrap.reduce((n, row) => n + Number(row.weight_kg) - Number(row.sold_weight_kg), 0)
      : null,
    transactions: transactions.data,
  }
}

export async function financeSummary(admin: boolean) {
  const today = workshopDate()
  const [details, bills, workers, attendance, payroll, expenses] = await Promise.all([
    activity(admin),
    all((i) =>
      db
        .from('invoices')
        .select(
          'invoice_number,total_amount,paid_amount,due_date,jobs(title,customers(name,business_name))',
          { count: 'exact' },
        )
        .in('status', ['ISSUED', 'PARTIAL'])
        .eq('currency', 'LKR')
        .order('id')
        .range(i, i + 499),
    ),
    all((i) =>
      db
        .from('workshop_workers')
        .select('id,full_name', { count: 'exact' })
        .eq('is_active', true)
        .order('id')
        .range(i, i + 499),
    ),
    all((i) =>
      db
        .from('worker_attendance')
        .select('worker_id', { count: 'exact' })
        .eq('work_date', today)
        .order('id')
        .range(i, i + 499),
    ),
    all((i) =>
      db
        .from('payroll_runs')
        .select('net_total,paid_total', { count: 'exact' })
        .in('status', ['OPEN', 'PARTIAL'])
        .order('id')
        .range(i, i + 499),
    ),
    all((i) =>
      db
        .from('expenses')
        .select('amount,paid_amount', { count: 'exact' })
        .neq('payment_status', 'PAID')
        .order('id')
        .range(i, i + 499),
    ),
  ])
  const present = new Set(attendance?.map((a) => a.worker_id))
  const finance = summarize({ ...blank, bills: bills as unknown as Bill[] | null }, true, today).finance
  return {
    today,
    month: details.owner?.month,
    recent: details.owner?.recent,
    billing: details.billing,
    team:
      workers && attendance
        ? {
            total: workers.length,
            missing: workers.filter((w) => !present.has(w.id)).map((w) => w.full_name),
          }
        : null,
    outstanding: finance
      ? {
          count: finance.count,
          lateCount: finance.lateCount,
          total: admin ? finance.total : null,
          late: admin ? finance.late : null,
          rows: finance.rows.map((r) => ({ ...r, balance: admin ? r.balance : null })),
        }
      : null,
    payroll: payroll
      ? {
          count: payroll.length,
          due: admin ? payroll.reduce((n, r) => n + Number(r.net_total) - Number(r.paid_total), 0) : null,
        }
      : null,
    expenses: expenses
      ? {
          count: expenses.length,
          due: admin ? expenses.reduce((n, r) => n + Number(r.amount) - Number(r.paid_amount), 0) : null,
        }
      : null,
  }
}
export async function customerSummary() {
  const today = workshopDate()
  const contactFields =
    'id,name,business_name,phone,contact_phone,contact_person,customer_code,created_at' as const
  const [details, customers, quotes, jobs] = await Promise.all([
    activity(false),
    db
      .from('customers')
      .select(contactFields, { count: 'exact' })
      .eq('is_active', true)
      .order('created_at', { ascending: false, nullsFirst: false })
      .order('id')
      .limit(6),
    all((i) =>
      db
        .from('quotations')
        .select(
          'quotation_number,title,status,valid_until,created_at,walk_in_name,walk_in_phone,customers(name,business_name,phone,contact_phone,contact_person,customer_code)',
          { count: 'exact' },
        )
        .in('status', ['DRAFT', 'SENT', 'APPROVED'])
        .is('job_id', null)
        .order('id')
        .range(i, i + 499),
    ),
    all((i) =>
      db
        .from('jobs')
        .select(
          'id,job_code,title,status,due_date,job_types(name),customers(name,business_name,phone,contact_phone,contact_person,customer_code)',
          { count: 'exact' },
        )
        .in('status', ['IN_PROGRESS', 'PLANNED', 'ON_HOLD'])
        .order('id')
        .range(i, i + 499),
    ),
  ])
  const one = <T>(value: T | T[]) => (Array.isArray(value) ? value[0] : value)
  function contact(
    c:
      | {
          name: string
          phone: string | null
          customer_code: string | null
          contact_person: string | null
          business_name: string | null
          contact_phone: string | null
        }
      | null
      | undefined,
  ) {
    return {
      customer: c?.business_name || c?.name,
      phone: c?.contact_phone || c?.phone,
      person: c?.contact_person,
      code: c?.customer_code,
    }
  }
  const sketches = new Map(details.drawings?.map((d) => [d.id, d.status]))
  return {
    today,
    completed: details.completed,
    top: details.top,
    billing: details.billing,
    customerCount: customers.count,
    recent: customers.data?.map((c) => ({ ...contact(c), id: c.id, created: c.created_at })) ?? null,
    quotes:
      quotes
        ?.map((q) => {
          const c = contact(one(q.customers))
          return {
            ref: q.quotation_number,
            title: q.title,
            status: q.status,
            until: q.valid_until,
            created: q.created_at,
            ...c,
            customer: c.customer || q.walk_in_name,
            phone: c.phone || q.walk_in_phone,
          }
        })
        .sort(
          (a, b) =>
            (a.until ?? '9999').localeCompare(b.until ?? '9999') || b.created.localeCompare(a.created),
        ) ?? null,
    jobs:
      jobs
        ?.map((j) => ({
          id: j.id,
          job_code: j.job_code,
          title: j.title,
          status: j.status,
          due_date: j.due_date,
          type: one(j.job_types)?.name,
          ...contact(one(j.customers)),
          drawing: sketches.get(j.id),
        }))
        .sort(
          (a, b) =>
            (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.title.localeCompare(b.title),
        ) ?? null,
  }
}
export type CustomerSummary = Awaited<ReturnType<typeof customerSummary>>
export type MaterialsSummary = Awaited<ReturnType<typeof materialSummary>>
export type FinanceSummary = Awaited<ReturnType<typeof financeSummary>>
