import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin as db } from '@/lib/supabase/admin'

async function details(id: string) {
  function query<T extends string>(table: string, fields: T) {
    return db.from(table).select(fields, { count: 'exact' }).eq('job_id', id)
  }
  const [quotes, stock, cuts, usage, work, expenses, invoices, advances, reservations] = await Promise.all([
    query('quotations', 'id,quotation_number,status,total_amount,created_at,quotation_items(description,quantity,unit,line_total)'),
    query('inventory_transactions', 'transaction_code,transaction_type,transaction_date,inventory_transaction_items(quantity,products(name,unit))')
      .eq('status','POSTED').in('transaction_type',['ISSUE','RETURN']),
    query('inventory_cut_batches', 'source_length,remaining_length,length_unit,created_at,inventory_cut_details(cut_length,line_cost,sequence_number)'),
    query('material_usage_records', 'usage_code,usage_date,material_usage_items(quantity,total_cost,products(name,unit))'),
    query('worker_attendance', 'work_date,paid_days,daily_rate,workshop_workers(full_name)'),
    query('expenses', 'expense_number,expense_date,description,amount,paid_amount,category,payment_status'),
    query('invoices', 'invoice_number,invoice_date,total_amount,paid_amount,status,invoice_payments(payment_date,amount,payment_method,reference_number)'),
    query('customer_advances','receipt_no,amount,applied,payment_date,payment_method'),
    query('inventory_reservations','reservation_code,created_at,status')
  ])
  const missing = advances.error?.code === 'PGRST205'
  for (const result of [quotes, stock, cuts, usage, work, expenses, invoices, reservations, ...(missing ? [] : [advances])]) {
    if (result.error || result.count !== result.data?.length) {
      console.error('Job details query failed', result.error?.code, result.error?.message)
      throw new Error('Incomplete job history')
    }
  }
  const sum = (values: number[]) => Math.round(values.reduce((a,b) => a + Number(b), 0) * 100) / 100
  const converted=quotes.data?.find(q=>q.status==='CONVERTED')
  const estimate=converted?await db.from('quotation_estimates').select('costs').eq('quotation_id',converted.id).maybeSingle():null
  const costs=estimate?.data?.costs
  const estimatedCost=costs?Number(costs.materials)+Number(costs.labour)+Number(costs.other):null
  const billed = invoices.data!.filter(i => ['ISSUED','PARTIAL','PAID'].includes(i.status))
  const revenue = sum(billed.map(i => i.total_amount))
  const paid = sum(billed.map(i => i.paid_amount))
  const credit = missing ? null : sum(advances.data!.map(a => a.amount - a.applied))
  const materials = sum(usage.data!.flatMap(u => u.material_usage_items.map(i => i.total_cost)))
  const cutting = sum(cuts.data!.flatMap(c => c.inventory_cut_details.map(d => d.line_cost)))
  const labour = sum(work.data!.map(w => w.paid_days * w.daily_rate))
  const other = sum(expenses.data!.map(e => e.amount))
  const cost = sum([materials, cutting, labour, other])
  return {
    estimatedCost,revenue, paid, credit, materials, cutting, labour, other, cost,
    profit: billed.length ? sum([revenue, -cost]) : null,
    quotes: quotes.data!, stock: stock.data!, cuts: cuts.data!, usage: usage.data!,
    work: work.data!, expenses: expenses.data!, invoices: invoices.data!,
    advances: advances.data ?? [], reservations: reservations.data!
  }
}

export type JobDetailsData = Awaited<ReturnType<typeof details>>

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !['admin','manager'].includes(user.role)) {
    return NextResponse.json({error:'Access denied'}, {status:user ? 403 : 401})
  }
  const id = request.nextUrl.searchParams.get('id') ?? ''
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) {
    return NextResponse.json({error:'Invalid job'}, {status:400})
  }
  try {
    const job = await db.from('jobs').select('id').eq('id',id).maybeSingle()
    if (job.error) throw job.error
    if (!job.data) return NextResponse.json({error:'Job not found'}, {status:404})
    return NextResponse.json(await details(id), {headers:{'Cache-Control':'private, no-store'}})
  } catch {
    return NextResponse.json({error:'Unable to load complete job details'}, {status:500})
  }
}
