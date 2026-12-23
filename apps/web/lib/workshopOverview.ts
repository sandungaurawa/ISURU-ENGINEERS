import { workshopDate } from './tools'
import { priority } from './workshopMaterials'

type Customer = { name: string; business_name: string | null }
export type OpenJob = {
  id: string
  customers?: Customer | null
  job_code: string
  title: string
  status: 'PLANNED' | 'IN_PROGRESS' | 'ON_HOLD'
  due_date: string | null
}
export type Stock = {
  cost_price?: number | null
  id: string
  name: string
  unit: string
  sku: string
  category: string | null
  reorder_level: number
  tracking_method: string
}
export type Bill = {
  invoice_number: string
  jobs?: { title: string; customers: Customer | null } | null
  paid_amount: number
  total_amount: number
  due_date: string | null
}
export type Asset = {
  id: string
  version: number
  name: string
  code: string
  status: string
  next_service: string | null
}
export type Quote = { quotation_number: string; title: string; status: string; valid_until: string | null }
export type Snapshot = {
  pieces?: { product_id: string; unit_cost: number | null }[] | null
  jobs: OpenJob[] | null
  materials: Stock[] | null
  balances: { product_id: string; quantity: number }[] | null
  customers: number | null
  quotes: Quote[] | null
  bills: Bill[] | null
  workers: { id: string }[] | null
  attendance: { worker_id: string }[] | null
  tools: Asset[] | null
  events: { tool_id: string; version: number; expected_return: string }[] | null
}
export function summarize(s: Snapshot, manager: boolean, today = workshopDate()) {
  const week = new Date(Date.parse(today) + 7 * 86400000).toISOString().slice(0, 10)
  const jobs = s.jobs
    ?.slice()
    .sort(
      (a, b) =>
        (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.title.localeCompare(b.title),
    )
  const balance = new Map(s.balances?.map((b) => [b.product_id, Number(b.quantity)]))
  const sunday = new Date(Date.parse(today) + (7 - (new Date(today).getUTCDay() || 7)) * 86400000)
    .toISOString()
    .slice(0, 10)
  const price = new Map<string, { n: number; value: number; unknown: boolean }>()
  for (const item of s.pieces ?? []) {
    const row = price.get(item.product_id) ?? { n: 0, value: 0, unknown: false }
    row.n++
    row.value += Number(item.unit_cost ?? 0)
    if (!(Number(item.unit_cost) > 0)) row.unknown = true
    price.set(item.product_id, row)
  }
  let stockValue = 0,
    unpriced = 0
  if (manager && s.materials && s.balances)
    for (const p of s.materials) {
      const qty = balance.get(p.id) ?? 0
      if (qty <= 0) continue
      const piece = price.get(p.id)
      if (p.tracking_method === 'INDIVIDUAL') {
        if (!piece || piece.n !== qty || piece.unknown) unpriced++
        else stockValue += piece.value
      } else if (Number(p.cost_price) > 0) stockValue += qty * Number(p.cost_price)
      else unpriced++
    }
  const stock =
    s.balances &&
    s.materials
      ?.map((p) => ({ ...p, qty: balance.get(p.id) ?? 0 }))
      .filter((p) => p.qty <= p.reorder_level)
      .sort(
        (a, b) =>
          Number(a.qty > 0) - Number(b.qty > 0) ||
          priority(a.category) - priority(b.category) ||
          a.name.localeCompare(b.name),
      )
  const outstanding = s.bills?.filter((i) => Number(i.total_amount) > Number(i.paid_amount))
  const overdue = outstanding?.filter((i) => i.due_date && i.due_date < today)
  const sum = (rows: Bill[]) =>
    rows.reduce((n, i) => n + Math.round(i.total_amount * 100) - Math.round(i.paid_amount * 100), 0) / 100
  const present = new Set(s.attendance?.map((a) => a.worker_id))
  const dates = new Map(s.events?.map((e) => [e.tool_id + '/' + e.version, e.expected_return]))
  const assets = s.tools?.filter((t) => t.status !== 'RETIRED')
  const service = assets
    ?.filter((t) => t.next_service && t.next_service <= week)
    .sort((a, b) => a.next_service!.localeCompare(b.next_service!))
  const issued = assets?.filter((t) => ['AT_WORKSITE', 'ISSUED'].includes(t.status))
  return {
    today,
    updatedAt: new Date().toISOString(),
    activeCustomers: s.customers,
    activeMaterials: s.materials?.length ?? null,
    openJobs: jobs?.length ?? null,
    jobs: jobs
      ? {
          active: jobs.filter((j) => j.status === 'IN_PROGRESS').length,
          planned: jobs.filter((j) => j.status === 'PLANNED').length,
          held: jobs.filter((j) => j.status === 'ON_HOLD').length,
          late: jobs.filter((j) => j.due_date && j.due_date < today).length,
          today: jobs.filter((j) => j.due_date === today).length,
          week: jobs.filter((j) => j.due_date && j.due_date >= today && j.due_date <= sunday).length,
          sunday,
          rows: jobs,
        }
      : null,
    stock: stock
      ? {
          valuation: manager ? { value: Math.round(stockValue * 100) / 100, unpriced } : null,
          count: stock.length,
          empty: stock.filter((p) => p.qty <= 0).length,
          rows: stock.slice(0, 4).map(({ id, name, sku, qty, reorder_level, tracking_method, unit }) => ({
            id,
            name,
            sku,
            qty,
            reorder_level,
            tracking_method,
            unit,
          })),
        }
      : null,
    quotes: s.quotes
      ? {
          rows: s.quotes
            .filter((q) => q.status === 'APPROVED' || q.status === 'SENT')
            .sort(
              (a, b) =>
                a.status.localeCompare(b.status) ||
                (a.valid_until ?? '9999').localeCompare(b.valid_until ?? '9999') ||
                b.quotation_number.localeCompare(a.quotation_number),
            ),
          draft: s.quotes.filter((q) => q.status === 'DRAFT').length,
          sent: s.quotes.filter((q) => q.status === 'SENT').length,
          approved: s.quotes.filter((q) => q.status === 'APPROVED').length,
          expiring: s.quotes.filter(
            (q) => q.status === 'SENT' && q.valid_until && q.valid_until >= today && q.valid_until <= week,
          ).length,
        }
      : null,
    finance:
      manager && outstanding && overdue
        ? {
            rows: outstanding
              .slice()
              .sort(
                (a, b) =>
                  (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') ||
                  a.invoice_number.localeCompare(b.invoice_number),
              )
              .slice(0, 5)
              .map((i) => ({
                code: i.invoice_number,
                customer: i.jobs?.customers?.business_name || i.jobs?.customers?.name || i.jobs?.title,
                due: i.due_date,
                balance: sum([i]),
              })),
            total: sum(outstanding),
            count: outstanding.length,
            late: sum(overdue),
            lateCount: overdue.length,
          }
        : null,
    team:
      s.workers && s.attendance
        ? { total: s.workers.length, recorded: s.workers.filter((w) => present.has(w.id)).length }
        : null,
    tools:
      assets && service && issued
        ? {
            total: assets.length,
            available: assets.filter((t) => t.status === 'AVAILABLE').length,
            out: issued.length,
            repair: assets.filter((t) => ['DAMAGED', 'UNDER_MAINTENANCE'].includes(t.status)).length,
            late: s.events
              ? issued.filter((t) => (dates.get(t.id + '/' + t.version) ?? '9999') < today).length
              : null,
            due: service.length,
            next: service[0]?.name ?? null,
          }
        : null,
  }
}
export type Overview = ReturnType<typeof summarize>
