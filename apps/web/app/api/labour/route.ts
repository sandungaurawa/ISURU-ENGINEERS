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

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function isMoney(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= 999999999999.99 &&
    Math.abs(value * 100 - Math.round(value * 100)) <= 1e-7
  )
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
  operation: 'worker' | 'attendance' | 'advance' | 'payroll' | 'payment'
) {
  if (error.code === 'P0001') {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  if (error.code === '23514' || error.code === '23503') {
    return NextResponse.json(
      { error: 'Check the submitted details and related records.' },
      { status: 400 }
    )
  }
  if (error.code === '23505') {
    return NextResponse.json(
      {
        error:
          operation === 'payroll'
            ? 'Payroll for that month has already been generated.'
            : 'A record with these details already exists.',
      },
      { status: 409 }
    )
  }

  console.error(`Workshop ${operation} database error:`, error)
  const messages = {
    worker: 'Failed to save worker details.',
    attendance: 'Failed to record attendance.',
    advance: 'Failed to record worker advance.',
    payroll: 'Failed to generate payroll.',
    payment: 'Failed to record payroll payment.',
  }
  return NextResponse.json({ error: messages[operation] }, { status: 500 })
}

export async function GET() {
  await connection()
  try {
    const { user, response } = await getAuthorizedUser()
    if (response || !user) return response
    if (!managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to view labour and payroll.' },
        { status: 403 }
      )
    }

    const [workersResult, attendanceResult, advancesResult, payrollsResult, allocationsResult] =
      await Promise.all([
        supabaseAdmin
          .from('workshop_workers')
          .select('id, worker_code, full_name, phone, daily_rate, is_active, notes, created_at')
          .order('worker_code')
          .limit(1000),
        supabaseAdmin
          .from('worker_attendance')
          .select('id, worker_id, work_date, paid_days, daily_rate, job_id, notes, workshop_workers(worker_code, full_name), jobs(job_code, title)')
          .order('work_date', { ascending: false })
          .limit(1000),
        withBank(fields => supabaseAdmin
          .from('worker_advances')
          .select(`id, worker_id, amount, advance_date, payment_method, ${fields} reference_number, notes, workshop_workers(worker_code, full_name)`)
          .order('advance_date', { ascending: false })
          .limit(1000)),
        withBank(fields => supabaseAdmin
          .from('payroll_runs')
          .select(`id, period_start, period_end, status, gross_total, advances_total, net_total, paid_total, created_at, payroll_lines(id, worker_id, paid_days, gross_amount, advance_amount, net_amount, paid_amount, payment_status, workshop_workers(worker_code, full_name), payroll_payments(id, amount, payment_date, payment_method, ${fields} reference_number, notes, created_at))`)
          .order('period_start', { ascending: false })
          .limit(36)),
        supabaseAdmin
          .from('payroll_advance_allocations')
          .select('id, advance_id, amount, payroll_line_id')
          .limit(5000),
      ])

    const queryError =
      workersResult.error ??
      attendanceResult.error ??
      advancesResult.error ??
      payrollsResult.error ??
      allocationsResult.error
    if (queryError) {
      console.error('Workshop labour GET database error:', queryError)
      return NextResponse.json(
        { error: 'Failed to load labour records. Apply the workshop labour and payroll migration first.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      workers: workersResult.data ?? [],
      attendance: attendanceResult.data ?? [],
      advances: advancesResult.data ?? [],
      payrolls: payrollsResult.data ?? [],
      advance_allocations: allocationsResult.data ?? [],
    })
  } catch (error) {
    console.error('Workshop labour GET error:', error)
    return NextResponse.json({ error: 'Unable to load labour records.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, response } = await getAuthorizedUser()
    if (response || !user) return response
    if (!managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to manage labour and payroll.' },
        { status: 403 }
      )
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
    if (!isRecord(body) || typeof body.action !== 'string') {
      return NextResponse.json({ error: 'Invalid labour request.' }, { status: 400 })
    }

    if (body.action === 'create_worker' || body.action === 'update_worker') {
      const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
      const phone = optionalText(body.phone, 30)
      const notes = optionalText(body.notes, 2000)
      if (
        fullName.length < 2 ||
        fullName.length > 150 ||
        !phone.valid ||
        !notes.valid ||
        !isMoney(body.daily_rate)
      ) {
        return NextResponse.json({ error: 'Check the worker name, daily wage and contact details.' }, { status: 400 })
      }

      if (body.action === 'update_worker' && user.role !== 'admin') {
        const {data} = await supabaseAdmin.from('workshop_workers').select('daily_rate').eq('id', body.worker_id).maybeSingle()
        if (!data || Number(data.daily_rate) !== body.daily_rate) return NextResponse.json({error:'Admin approval required.'},{status:403})
      }
      if (body.action === 'create_worker') {
        const { data, error } = await supabaseAdmin.rpc('create_workshop_worker', {
          p_full_name: fullName,
          p_phone: phone.value,
          p_daily_rate: body.daily_rate,
          p_notes: notes.value,
          p_user_id: user.id,
        })
        if (error) return rpcErrorResponse(error, 'worker')
        return NextResponse.json({ message: 'Worker created successfully.', worker_id: data }, { status: 201 })
      }

      if (
        typeof body.worker_id !== 'string' ||
        !uuidPattern.test(body.worker_id) ||
        typeof body.is_active !== 'boolean'
      ) {
        return NextResponse.json({ error: 'Select a valid worker and status.' }, { status: 400 })
      }
      const { error } = await supabaseAdmin.rpc('update_workshop_worker', {
        p_worker_id: body.worker_id,
        p_full_name: fullName,
        p_phone: phone.value,
        p_daily_rate: body.daily_rate,
        p_is_active: body.is_active,
        p_notes: notes.value,
        p_user_id: user.id,
      })
      if (error) return rpcErrorResponse(error, 'worker')
      return NextResponse.json({ message: 'Worker details updated successfully.' })
    }

    if (body.action === 'record_attendance') {
      const notes = optionalText(body.notes, 1000)
      if (
        typeof body.worker_id !== 'string' ||
        !uuidPattern.test(body.worker_id) ||
        !validDate(body.work_date) ||
        (body.paid_days !== 0.5 && body.paid_days !== 1) ||
        !notes.valid ||
        (body.job_id !== undefined &&
          body.job_id !== null &&
          body.job_id !== '' &&
          (typeof body.job_id !== 'string' || !uuidPattern.test(body.job_id)))
      ) {
        return NextResponse.json({ error: 'Check the worker, work date and paid day value.' }, { status: 400 })
      }
      const { data, error } = await supabaseAdmin.rpc('record_workshop_worker_attendance', {
        p_worker_id: body.worker_id,
        p_work_date: body.work_date,
        p_paid_days: body.paid_days,
        p_job_id: body.job_id || null,
        p_notes: notes.value,
        p_user_id: user.id,
      })
      if (error) return rpcErrorResponse(error, 'attendance')
      return NextResponse.json({ message: 'Attendance recorded successfully.', attendance_id: data }, { status: 201 })
    }

    if (body.action === 'record_advance') {
      const reference = optionalText(body.reference_number, 100)
      const notes = optionalText(body.notes, 1000)
      if (
        typeof body.worker_id !== 'string' ||
        !uuidPattern.test(body.worker_id) ||
        !isMoney(body.amount) ||
        !validDate(body.advance_date) ||
        !validPayment(body) ||
        !reference.valid ||
        !notes.valid
      ) {
        return NextResponse.json({ error: 'Check the worker advance details.' }, { status: 400 })
      }
      const { data, error } = await recordPayment('advance', body, {
        p_worker_id: body.worker_id,
        p_amount: body.amount,
        p_advance_date: body.advance_date,
        p_payment_method: body.payment_method,
        p_reference_number: reference.value,
        p_notes: notes.value,
        p_user_id: user.id,
      })
      if (error) return rpcErrorResponse(error, 'advance')
      return NextResponse.json({ message: 'Worker advance recorded successfully.', advance_id: data }, { status: 201 })
    }

    if (body.action === 'generate_payroll') {
      if (!validDate(body.period_start) || !validDate(body.period_end)) {
        return NextResponse.json({ error: 'Select a valid payroll month.' }, { status: 400 })
      }
      const start = new Date(`${body.period_start}T00:00:00.000Z`)
      const end = new Date(`${body.period_end}T00:00:00.000Z`)
      const expectedEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0))
        .toISOString()
        .slice(0, 10)
      if (start.getUTCDate() !== 1 || body.period_end !== expectedEnd || end < start) {
        return NextResponse.json({ error: 'Select a complete calendar month.' }, { status: 400 })
      }
      const { data, error } = await supabaseAdmin.rpc('create_workshop_payroll_run', {
        p_period_start: body.period_start,
        p_period_end: body.period_end,
        p_user_id: user.id,
      })
      if (error) return rpcErrorResponse(error, 'payroll')
      return NextResponse.json({ message: 'Payroll generated successfully.', payroll_id: data }, { status: 201 })
    }

    if (body.action === 'record_payment') {
      if (user.role !== 'admin') return NextResponse.json({error:'Admin approval required.'},{status:403})
      const reference = optionalText(body.reference_number, 100)
      const notes = optionalText(body.notes, 1000)
      if (
        typeof body.payroll_line_id !== 'string' ||
        !uuidPattern.test(body.payroll_line_id) ||
        !isMoney(body.amount) ||
        !validDate(body.payment_date) ||
        !validPayment(body) ||
        !reference.valid ||
        !notes.valid
      ) {
        return NextResponse.json({ error: 'Check the payroll payment details.' }, { status: 400 })
      }
      const { data, error } = await recordPayment('payroll', body, {
        p_payroll_line_id: body.payroll_line_id,
        p_amount: body.amount,
        p_payment_date: body.payment_date,
        p_payment_method: body.payment_method,
        p_reference_number: reference.value,
        p_notes: notes.value,
        p_user_id: user.id,
      })
      if (error) return rpcErrorResponse(error, 'payment')
      return NextResponse.json({ message: 'Payroll payment recorded successfully.', payment_id: data }, { status: 201 })
    }

    return NextResponse.json({ error: 'Unsupported labour action.' }, { status: 400 })
  } catch (error) {
    console.error('Workshop labour POST error:', error)
    return NextResponse.json({ error: 'Unable to save labour records.' }, { status: 500 })
  }
}
