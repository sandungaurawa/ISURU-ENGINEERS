import {readWithBusiness} from '@/lib/businessCustomers'
import { isBarUnit } from '@/lib/barBilling'
import { validPayment, recordPayment, withBank } from '@/lib/payments'
import { connection, NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin')
  if (origin) {
    try {
      if (new URL(origin).origin !== request.nextUrl.origin) return false
    } catch {
      return false
    }
  }
  return request.headers.get('sec-fetch-site') !== 'cross-site'
}

function validDate(value: unknown, optional = false): value is string | null {
  if (optional && (value === undefined || value === null || value === '')) return true
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function optionalText(value: unknown, maximum: number) {
  if (value === undefined || value === null || value === '') {
    return { valid: true as const, value: null }
  }
  if (typeof value !== 'string' || value.trim().length > maximum) {
    return { valid: false as const }
  }
  return { valid: true as const, value: value.trim() || null }
}

function isMoney(value: unknown, allowZero = false): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    (allowZero ? value >= 0 : value > 0) &&
    value <= 999999999999.99 &&
    Math.abs(value * 100 - Math.round(value * 100)) <= 1e-7
  )
}

async function getAuthorizedUser() {
  const user = await getCurrentUser()
  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    }
  }
  return { user, response: null }
}

function rpcErrorResponse(
  error: { code?: string; message: string },
  operation: 'create' | 'issue' | 'payment' | 'void'
) {
  if (error.code === 'P0001' || error.code === '23514' || error.code === '23503') {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  console.error(`Invoice ${operation} database error:`, error)
  const messages = {
    create: 'Failed to create invoice.',
    issue: 'Failed to issue invoice.',
    payment: 'Failed to record invoice payment.',
    void: 'Failed to void invoice.',
  }
  return NextResponse.json({ error: messages[operation] }, { status: 500 })
}

export async function GET() {
  await connection()
  try {
    const { user, response } = await getAuthorizedUser()
    if (response || !user) return response
    const { data, error } = await readWithBusiness(extended=>withBank(fields => supabaseAdmin
      .from('invoices')
      .select(
        `id, invoice_number, job_id, customer_id, invoice_date, due_date, status, subtotal, discount_amount, total_amount, paid_amount, currency, notes, created_at, jobs(job_code, title, customers(name, phone, email, address${extended?',business_name,billing_address':''})), invoice_items(id, description, quantity, unit, unit_price, line_total), invoice_payments(id, amount, payment_date, payment_method, ${fields} reference_number, notes, created_at), invoice_events(id, event_type, details, created_at)`
      )
      .order('invoice_date', { ascending: false })
      .limit(500)))
    if (error) {
      console.error('Invoices GET database error:', error)
      return NextResponse.json(
        { error: 'Failed to load invoices. Apply the workshop invoices migration first.' },
        { status: 500 }
      )
    }
    return NextResponse.json({ invoices: data ?? [] })
  } catch (error) {
    console.error('Invoices GET error:', error)
    return NextResponse.json({ error: 'Unable to load invoices.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, response } = await getAuthorizedUser()
    if (response || !user) return response
    if (!managerRoles.includes(user.role)) {
      return NextResponse.json({ error: 'You do not have permission to manage invoices.' }, { status: 403 })
    }
    if (!sameOrigin(request)) {
      return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
    }
    if (!isRecord(body)) {
      return NextResponse.json({ error: 'Invalid invoice details.' }, { status: 400 })
    }

    if (body.action === 'void' && user.role !== 'admin') return NextResponse.json({error:'Admin approval required.'},{status:403})
    if (body.action === 'issue' || body.action === 'void') {
      if (typeof body.id !== 'string' || !uuidPattern.test(body.id)) {
        return NextResponse.json({ error: 'A valid invoice ID is required.' }, { status: 400 })
      }
      const rpcName = body.action === 'issue'
        ? 'issue_workshop_invoice'
        : 'void_workshop_invoice'
      const { error } = await supabaseAdmin.rpc(rpcName, {
        p_invoice_id: body.id,
        p_user_id: user.id,
      })
      if (error) return rpcErrorResponse(error, body.action)
      return NextResponse.json({
        message: body.action === 'issue' ? 'Invoice issued.' : 'Invoice voided.',
      })
    }

    if (body.action === 'record_payment') {
      if (typeof body.invoice_id !== 'string' || !uuidPattern.test(body.invoice_id)) {
        return NextResponse.json({ error: 'A valid invoice ID is required.' }, { status: 400 })
      }
      if (!isMoney(body.amount) || !validDate(body.payment_date)) {
        return NextResponse.json({ error: 'Enter a valid payment amount and date.' }, { status: 400 })
      }
      if (
        !validPayment(body)
      ) {
        return NextResponse.json({ error: 'Select a valid payment method.' }, { status: 400 })
      }
      const reference = optionalText(body.reference_number, 100)
      const notes = optionalText(body.notes, 1000)
      if (!reference.valid || !notes.valid) {
        return NextResponse.json({ error: 'Payment reference or notes exceed the allowed length.' }, { status: 400 })
      }
      const { data, error } = await recordPayment('invoice', body,
        {
          p_invoice_id: body.invoice_id,
          p_amount: body.amount,
          p_payment_date: body.payment_date,
          p_payment_method: body.payment_method,
          p_reference_number: reference.value,
          p_notes: notes.value,
          p_user_id: user.id,
        }
      )
      if (error) return rpcErrorResponse(error, 'payment')
      return NextResponse.json({ message: 'Invoice payment recorded.', payment_id: data }, { status: 201 })
    }

    if (typeof body.job_id !== 'string' || !uuidPattern.test(body.job_id)) {
      return NextResponse.json({ error: 'Select a valid workshop job.' }, { status: 400 })
    }
    const invoiceDate =
      typeof body.invoice_date === 'string' ? body.invoice_date : ''
    const dueDate =
      typeof body.due_date === 'string' && body.due_date ? body.due_date : null
    if (
      !validDate(invoiceDate) ||
      (body.due_date !== undefined &&
        body.due_date !== null &&
        body.due_date !== '' &&
        (typeof body.due_date !== 'string' || !validDate(dueDate)))
    ) {
      return NextResponse.json({ error: 'Enter valid invoice and due dates.' }, { status: 400 })
    }
    if (dueDate && dueDate < invoiceDate) {
      return NextResponse.json({ error: 'Due date cannot be earlier than invoice date.' }, { status: 400 })
    }
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100) {
      return NextResponse.json({ error: 'Add between 1 and 100 invoice lines.' }, { status: 400 })
    }

    const items: Array<{ description: string; quantity: number; unit: string; unit_price: number }> = []
    for (const rawItem of body.items) {
      if (!isRecord(rawItem)) {
        return NextResponse.json({ error: 'Invoice line details are invalid.' }, { status: 400 })
      }
      const description = typeof rawItem.description === 'string' ? rawItem.description.trim() : ''
      const unit = typeof rawItem.unit === 'string' ? rawItem.unit.trim() : 'unit'
      const quantity = rawItem.quantity
      if (isBarUnit(unit) && !Number.isInteger(quantity)) {
        return NextResponse.json({error:'Enter whole bars at the full bar price. Offcuts stay in workshop stock.'},{status:400})
      }
      const unitPrice = rawItem.unit_price
      if (
        description.length < 1 || description.length > 250 ||
        unit.length < 1 || unit.length > 30 ||
        typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0 ||
        quantity > 99999999999 || Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 1e-7 ||
        !isMoney(unitPrice, true)
      ) {
        return NextResponse.json({ error: 'Check the description, quantity and unit price on each line.' }, { status: 400 })
      }
      items.push({ description, quantity, unit, unit_price: unitPrice })
    }

    const subtotal = items.reduce(
      (sum, item) => sum + Math.round(item.quantity * item.unit_price * 100) / 100,
      0
    )
    if (!Number.isFinite(subtotal) || subtotal > 999999999999.99) {
      return NextResponse.json({ error: 'Invoice subtotal exceeds the supported LKR limit.' }, { status: 400 })
    }
    const discount = body.discount_amount ?? 0
    if (
      !isMoney(discount, true) ||
      discount >= subtotal ||
      Math.abs(discount * 100 - Math.round(discount * 100)) > 1e-7
    ) {
      return NextResponse.json({ error: 'Discount must be between zero and the invoice subtotal.' }, { status: 400 })
    }
    const notes = optionalText(body.notes, 2000)
    if (!notes.valid) {
      return NextResponse.json({ error: 'Notes exceed the allowed length.' }, { status: 400 })
    }

    const { data, error } = await supabaseAdmin.rpc('create_workshop_invoice', {
      p_job_id: body.job_id,
      p_invoice_date: invoiceDate,
      p_due_date: dueDate,
      p_discount_amount: discount,
      p_notes: notes.value,
      p_items: items,
      p_user_id: user.id,
    })
    if (error) return rpcErrorResponse(error, 'create')
    return NextResponse.json({ message: 'Invoice created.', invoice_id: data }, { status: 201 })
  } catch (error) {
    console.error('Invoices POST error:', error)
    return NextResponse.json({ error: 'Unable to save invoice.' }, { status: 500 })
  }
}
