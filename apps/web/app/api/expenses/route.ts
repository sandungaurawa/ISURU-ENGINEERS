import { connection, NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const expenseCategories = [
  'MATERIALS',
  'TRANSPORT',
  'UTILITIES',
  'WAGES',
  'RENT',
  'MAINTENANCE',
  'OTHER',
] as const
const paymentMethods = [
  'CASH',
  'BANK_TRANSFER',
  'CARD',
  'CHEQUE',
  'OTHER',
] as const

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

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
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
  if (typeof value !== 'number' || !Number.isFinite(value)) return false
  if (allowZero ? value < 0 : value <= 0) return false
  return (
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
  operation: 'create' | 'payment'
) {
  if (error.code === 'P0001' || error.code === '23514' || error.code === '23503') {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  console.error(`Expense ${operation} database error:`, error)
  return NextResponse.json(
    {
      error:
        operation === 'payment'
          ? 'Failed to record expense payment.'
          : 'Failed to create expense.',
    },
    { status: 500 }
  )
}

export async function GET() {
  await connection()

  try {
    const { user, response } = await getAuthorizedUser()
    if (response || !user) return response

    const { data, error } = await supabaseAdmin
      .from('expenses')
      .select(
        'id, expense_number, description, category, expense_date, amount, paid_amount, payment_status, supplier_id, job_id, reference_number, notes, currency, created_at, suppliers(name), jobs(job_code, title), expense_payments(id, amount, payment_date, payment_method, reference_number, notes, created_at), expense_events(id, event_type, details, created_at)'
      )
      .order('expense_date', { ascending: false })
      .limit(500)

    if (error) {
      console.error('Expenses GET database error:', error)
      return NextResponse.json(
        { error: 'Failed to load expenses. Apply the workshop expenses migration first.' },
        { status: 500 }
      )
    }
    return NextResponse.json({ expenses: data ?? [] })
  } catch (error) {
    console.error('Expenses GET error:', error)
    return NextResponse.json({ error: 'Unable to load expenses.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, response } = await getAuthorizedUser()
    if (response || !user) return response
    if (!managerRoles.includes(user.role)) {
      return NextResponse.json({ error: 'You do not have permission to manage expenses.' }, { status: 403 })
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
      return NextResponse.json({ error: 'Invalid expense details.' }, { status: 400 })
    }

    if (body.action === 'record_payment') {
      if (typeof body.expense_id !== 'string' || !uuidPattern.test(body.expense_id)) {
        return NextResponse.json({ error: 'A valid expense ID is required.' }, { status: 400 })
      }
      if (!isMoney(body.amount) || !validDate(body.payment_date)) {
        return NextResponse.json({ error: 'Enter a valid payment amount and date.' }, { status: 400 })
      }
      if (
        typeof body.payment_method !== 'string' ||
        !paymentMethods.includes(body.payment_method as (typeof paymentMethods)[number])
      ) {
        return NextResponse.json({ error: 'Select a valid payment method.' }, { status: 400 })
      }
      const reference = optionalText(body.reference_number, 100)
      const notes = optionalText(body.notes, 1000)
      if (!reference.valid || !notes.valid) {
        return NextResponse.json({ error: 'Payment reference or notes exceed the allowed length.' }, { status: 400 })
      }

      const { data, error } = await supabaseAdmin.rpc(
        'record_workshop_expense_payment',
        {
          p_expense_id: body.expense_id,
          p_amount: body.amount,
          p_payment_date: body.payment_date,
          p_payment_method: body.payment_method,
          p_reference_number: reference.value,
          p_notes: notes.value,
          p_user_id: user.id,
        }
      )
      if (error) return rpcErrorResponse(error, 'payment')
      return NextResponse.json({ message: 'Expense payment recorded.', payment_id: data }, { status: 201 })
    }

    const description =
      typeof body.description === 'string' ? body.description.trim() : ''
    if (description.length < 2 || description.length > 500) {
      return NextResponse.json({ error: 'Description must be between 2 and 500 characters.' }, { status: 400 })
    }
    if (
      typeof body.category !== 'string' ||
      !expenseCategories.includes(body.category as (typeof expenseCategories)[number])
    ) {
      return NextResponse.json({ error: 'Select a valid expense category.' }, { status: 400 })
    }
    if (!isMoney(body.amount) || !validDate(body.expense_date)) {
      return NextResponse.json({ error: 'Enter a valid positive LKR amount and expense date.' }, { status: 400 })
    }
    for (const field of ['supplier_id', 'job_id'] as const) {
      const value = body[field]
      if (value !== undefined && value !== null && value !== '' &&
          (typeof value !== 'string' || !uuidPattern.test(value))) {
        return NextResponse.json({ error: `Select a valid ${field === 'job_id' ? 'job' : 'supplier'}.` }, { status: 400 })
      }
    }
    const reference = optionalText(body.reference_number, 100)
    const notes = optionalText(body.notes, 2000)
    if (!reference.valid || !notes.valid) {
      return NextResponse.json({ error: 'Reference or notes exceed the allowed length.' }, { status: 400 })
    }

    const { data, error } = await supabaseAdmin.rpc('create_workshop_expense', {
      p_description: description,
      p_category: body.category,
      p_expense_date: body.expense_date,
      p_amount: body.amount,
      p_supplier_id: body.supplier_id || null,
      p_job_id: body.job_id || null,
      p_reference_number: reference.value,
      p_notes: notes.value,
      p_user_id: user.id,
    })
    if (error) return rpcErrorResponse(error, 'create')
    return NextResponse.json({ message: 'Expense recorded.', expense_id: data }, { status: 201 })
  } catch (error) {
    console.error('Expenses POST error:', error)
    return NextResponse.json({ error: 'Unable to save expense.' }, { status: 500 })
  }
}
