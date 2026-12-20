import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { validPayment } from '@/lib/payments'

const uuid = (value: unknown) => typeof value === 'string' &&
  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })
const migration = 'Apply the customer advances migration first.'

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !['admin', 'manager'].includes(user.role)) return fail('Unauthorized', 403)
  const id = request.nextUrl.searchParams.get('job_id')
  if (!uuid(id)) return fail('Invalid job.')
  const [job, advances, invoices] = await Promise.all([
    supabaseAdmin.from('jobs').select('id,job_code,title,status,estimated_amount,customer_id,customers(name)').eq('id', id).single(),
    supabaseAdmin.from('customer_advances')
      .select('id,receipt_no,amount,applied,payment_date,payment_method,reference_number,notes,bank:workshop_bank_accounts(bank_name,last_four),customers(name)')
      .eq('job_id', id).order('receipt_no', { ascending: false }),
    supabaseAdmin.from('invoices').select('id').eq('job_id', id).in('status', ['ISSUED','PARTIAL','PAID']).limit(1),
  ])
  if (advances.error?.code === 'PGRST205') return fail(migration, 503)
  if (job.error || advances.error || invoices.error) return fail('Unable to load advances.', 500)
  return NextResponse.json({ job: job.data, advances: advances.data, issued: !!invoices.data.length })
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  const origin = request.headers.get('origin')
  if (!user || !['admin', 'manager'].includes(user.role) ||
      (origin && origin !== request.nextUrl.origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return fail('Unauthorized', 403)
  }
  const body = await request.json().catch(() => null)
  if (!body || !uuid(body.request_id) || !uuid(body.job_id) || !uuid(body.customer_id) ||
      !validPayment(body) || typeof body.amount !== 'number' || !Number.isFinite(body.amount) ||
      body.amount <= 0 || body.amount > 999999999999.99 || Number(body.amount.toFixed(2)) !== body.amount ||
      typeof body.payment_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.payment_date) ||
      typeof body.reference_number !== 'string' || body.reference_number.length > 100 ||
      typeof body.notes !== 'string' || body.notes.length > 1000) return fail('Check advance details.')
  const { data, error } = await supabaseAdmin.rpc('record_customer_advance', {
    p_request: body.request_id, p_job: body.job_id, p_customer: body.customer_id,
    p_amount: body.amount, p_date: body.payment_date, p_method: body.payment_method,
    p_bank: body.bank_account_id || null, p_reference: body.reference_number.trim() || null,
    p_notes: body.notes.trim() || null, p_actor: user.id,
  })
  if (error?.code === 'PGRST202') return fail(migration, 503)
  if (error) return fail(error.code === 'P0001' ? error.message : 'Check advance details.')
  return NextResponse.json({ id: data }, { status: 201 })
}
