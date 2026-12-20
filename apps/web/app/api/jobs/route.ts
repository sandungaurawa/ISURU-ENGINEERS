import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const jobStatuses = [
  'PLANNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'COMPLETED',
  'CANCELLED',
] as const
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const pageSize = 50
const selectedColumns =
  'id, job_code, title, customer_id, job_type_id, description, status, start_date, due_date, completed_at, estimated_amount, notes, created_by, updated_by, created_at, updated_at'

type JobStatus = (typeof jobStatuses)[number]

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

function readOptionalText(value: unknown, maximumLength: number) {
  if (value === undefined || value === null) {
    return { valid: true as const, value: null }
  }

  if (typeof value !== 'string' || value.trim().length > maximumLength) {
    return {
      valid: false as const,
      error: `Text must be ${maximumLength} characters or fewer.`,
    }
  }

  return { valid: true as const, value: value.trim() || null }
}

function readDate(value: unknown) {
  if (value === undefined || value === null || value === '') {
    return { valid: true as const, value: null }
  }

  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { valid: false as const, error: 'Enter a valid calendar date.' }
  }

  const parsedDate = new Date(`${value}T00:00:00.000Z`)
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== value
  ) {
    return { valid: false as const, error: 'Enter a valid calendar date.' }
  }

  return { valid: true as const, value }
}

function isJobStatus(value: unknown): value is JobStatus {
  return typeof value === 'string' && jobStatuses.includes(value as JobStatus)
}

async function validateActiveRelations(
  customerId: string,
  jobTypeId: string
): Promise<string | null> {
  const [customerResult, jobTypeResult] = await Promise.all([
    supabaseAdmin
      .from('customers')
      .select('id, is_active')
      .eq('id', customerId)
      .maybeSingle(),
    supabaseAdmin
      .from('job_types')
      .select('id, is_active')
      .eq('id', jobTypeId)
      .maybeSingle(),
  ])

  if (customerResult.error || jobTypeResult.error) {
    console.error(
      'Jobs relation validation error:',
      customerResult.error ?? jobTypeResult.error
    )
    return 'Unable to validate the selected customer and job type.'
  }

  if (!customerResult.data?.is_active) {
    return 'Select an active customer.'
  }

  if (!jobTypeResult.data?.is_active) {
    return 'Select an active job type.'
  }

  return null
}

export async function GET(request: NextRequest) {
  try {
    const { user, response } = await getAuthorizedUser()
    if (response || !user) return response

    const searchParams = request.nextUrl.searchParams
    const page = Number(searchParams.get('page') ?? '1')
    const status = searchParams.get('status') ?? ''
    const search = searchParams.get('search')?.trim() ?? ''

    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) {
      return NextResponse.json(
        { error: 'Page number is invalid.' },
        { status: 400 }
      )
    }

    if (status && !isJobStatus(status)) {
      return NextResponse.json(
        { error: 'Select a valid job status.' },
        { status: 400 }
      )
    }

    let query = supabaseAdmin
      .from('jobs')
      .select(selectedColumns, { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })

    if (searchParams.get('for') === 'invoice') query = query.neq('status', 'CANCELLED')

    if (status) query = query.eq('status', status)

    const safeSearch = search.replace(/[,%()\\]/g, '').trim()
    if (safeSearch) {
      query = query.or(
        `job_code.ilike.%${safeSearch}%,title.ilike.%${safeSearch}%`
      )
    }

    const from = (page - 1) * pageSize
    const { data: jobs, count, error } = await query.range(
      from,
      from + pageSize - 1
    )

    if (error) {
      console.error('Jobs GET database error:', error)
      return NextResponse.json(
        { error: 'Failed to load workshop jobs.' },
        { status: 500 }
      )
    }

    const rows = jobs ?? []
    const customerIds = [...new Set(rows.map((job) => job.customer_id))]
    const jobTypeIds = [...new Set(rows.map((job) => job.job_type_id))]
    const [customersResult, jobTypesResult] = await Promise.all([
      customerIds.length
        ? supabaseAdmin
            .from('customers')
            .select('id, name, customer_code')
            .in('id', customerIds)
        : Promise.resolve({ data: [], error: null }),
      jobTypeIds.length
        ? supabaseAdmin
            .from('job_types')
            .select('id, name')
            .in('id', jobTypeIds)
        : Promise.resolve({ data: [], error: null }),
    ])

    if (customersResult.error || jobTypesResult.error) {
      console.error(
        'Jobs GET relation error:',
        customersResult.error ?? jobTypesResult.error
      )
      return NextResponse.json(
        { error: 'Failed to load job customer and type details.' },
        { status: 500 }
      )
    }

    const customersById = new Map(
      (customersResult.data ?? []).map((customer) => [
        customer.id,
        customer,
      ])
    )
    const jobTypesById = new Map(
      (jobTypesResult.data ?? []).map((jobType) => [jobType.id, jobType.name])
    )

    return NextResponse.json({
      jobs: rows.map((job) => ({
        ...job,
        customer_name: customersById.get(job.customer_id)?.name ?? 'Unknown customer',
        customer_code:
          customersById.get(job.customer_id)?.customer_code ?? null,
        job_type_name: jobTypesById.get(job.job_type_id) ?? 'Unknown job type',
      })),
      page,
      page_size: pageSize,
      total: count ?? 0,
    })
  } catch (error) {
    console.error('Jobs GET error:', error)
    return NextResponse.json(
      { error: 'Unable to load workshop jobs.' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, response } = await getAuthorizedUser()
    if (response || !user) return response

    if (!managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to create jobs.' },
        { status: 403 }
      )
    }

    if (!sameOrigin(request)) {
      return NextResponse.json(
        { error: 'Invalid request origin.' },
        { status: 403 }
      )
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { error: 'Request body must be valid JSON.' },
        { status: 400 }
      )
    }

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: 'Invalid job details.' },
        { status: 400 }
      )
    }

    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const customerId = body.customer_id
    const jobTypeId = body.job_type_id
    const status = body.status === undefined ? 'PLANNED' : body.status
    const estimatedAmount =
      body.estimated_amount === undefined ? 0 : body.estimated_amount

    if (title.length < 2 || title.length > 150) {
      return NextResponse.json(
        { error: 'Job title must be between 2 and 150 characters.' },
        { status: 400 }
      )
    }

    if (
      typeof customerId !== 'string' ||
      !uuidPattern.test(customerId) ||
      typeof jobTypeId !== 'string' ||
      !uuidPattern.test(jobTypeId)
    ) {
      return NextResponse.json(
        { error: 'Select a valid customer and job type.' },
        { status: 400 }
      )
    }

    if (!isJobStatus(status)) {
      return NextResponse.json(
        { error: 'Select a valid job status.' },
        { status: 400 }
      )
    }

    if (
      typeof estimatedAmount !== 'number' ||
      !Number.isFinite(estimatedAmount) ||
      estimatedAmount < 0 ||
      estimatedAmount > 999999999999.99
    ) {
      return NextResponse.json(
        { error: 'Estimated amount must be a valid non-negative LKR amount.' },
        { status: 400 }
      )
    }

    const description = readOptionalText(body.description, 2000)
    const notes = readOptionalText(body.notes, 2000)
    const startDate = readDate(body.start_date)
    const dueDate = readDate(body.due_date)

    for (const parsed of [description, notes, startDate, dueDate]) {
      if (!parsed.valid) {
        return NextResponse.json({ error: parsed.error }, { status: 400 })
      }
    }

    if (
      startDate.value &&
      dueDate.value &&
      dueDate.value < startDate.value
    ) {
      return NextResponse.json(
        { error: 'Due date cannot be earlier than the start date.' },
        { status: 400 }
      )
    }

    const relationError = await validateActiveRelations(customerId, jobTypeId)
    if (relationError) {
      return NextResponse.json({ error: relationError }, { status: 400 })
    }

    const jobCode = `JOB-${new Date()
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, '')}-${randomUUID().slice(0, 8).toUpperCase()}`
    const now = new Date().toISOString()

    const { data, error } = await supabaseAdmin
      .from('jobs')
      .insert({
        job_code: jobCode,
        title,
        customer_id: customerId,
        job_type_id: jobTypeId,
        description: description.value,
        status,
        start_date: startDate.value,
        due_date: dueDate.value,
        completed_at: status === 'COMPLETED' ? now : null,
        estimated_amount: estimatedAmount,
        notes: notes.value,
        created_by: user.id,
        updated_by: user.id,
      })
      .select(selectedColumns)
      .single()

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'A job with this code already exists. Please try again.' },
          { status: 409 }
        )
      }

      console.error('Jobs POST database error:', error)
      return NextResponse.json(
        { error: 'Failed to create job.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      { message: 'Job created successfully.', job: data },
      { status: 201 }
    )
  } catch (error) {
    console.error('Jobs POST error:', error)
    return NextResponse.json(
      { error: 'Unable to create job.' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user, response } = await getAuthorizedUser()
    if (response || !user) return response

    if (!managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to update jobs.' },
        { status: 403 }
      )
    }

    if (!sameOrigin(request)) {
      return NextResponse.json(
        { error: 'Invalid request origin.' },
        { status: 403 }
      )
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { error: 'Request body must be valid JSON.' },
        { status: 400 }
      )
    }

    if (!isRecord(body) || typeof body.id !== 'string' || !uuidPattern.test(body.id)) {
      return NextResponse.json(
        { error: 'A valid job ID is required.' },
        { status: 400 }
      )
    }

    const updates: {
      title?: string
      customer_id?: string
      job_type_id?: string
      description?: string | null
      status?: JobStatus
      start_date?: string | null
      due_date?: string | null
      completed_at?: string | null
      estimated_amount?: number
      notes?: string | null
      updated_by: string
      updated_at: string
    } = {
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    }

    if ('title' in body) {
      const title = typeof body.title === 'string' ? body.title.trim() : ''
      if (title.length < 2 || title.length > 150) {
        return NextResponse.json(
          { error: 'Job title must be between 2 and 150 characters.' },
          { status: 400 }
        )
      }
      updates.title = title
    }

    if ('customer_id' in body) {
      if (typeof body.customer_id !== 'string' || !uuidPattern.test(body.customer_id)) {
        return NextResponse.json(
          { error: 'Select a valid customer.' },
          { status: 400 }
        )
      }
      updates.customer_id = body.customer_id
    }

    if ('job_type_id' in body) {
      if (typeof body.job_type_id !== 'string' || !uuidPattern.test(body.job_type_id)) {
        return NextResponse.json(
          { error: 'Select a valid job type.' },
          { status: 400 }
        )
      }
      updates.job_type_id = body.job_type_id
    }

    if ('description' in body) {
      const description = readOptionalText(body.description, 2000)
      if (!description.valid) {
        return NextResponse.json({ error: description.error }, { status: 400 })
      }
      updates.description = description.value
    }

    if ('notes' in body) {
      const notes = readOptionalText(body.notes, 2000)
      if (!notes.valid) {
        return NextResponse.json({ error: notes.error }, { status: 400 })
      }
      updates.notes = notes.value
    }

    if ('start_date' in body) {
      const startDate = readDate(body.start_date)
      if (!startDate.valid) {
        return NextResponse.json({ error: startDate.error }, { status: 400 })
      }
      updates.start_date = startDate.value
    }

    if ('due_date' in body) {
      const dueDate = readDate(body.due_date)
      if (!dueDate.valid) {
        return NextResponse.json({ error: dueDate.error }, { status: 400 })
      }
      updates.due_date = dueDate.value
    }

    if ('estimated_amount' in body) {
      if (
        typeof body.estimated_amount !== 'number' ||
        !Number.isFinite(body.estimated_amount) ||
        body.estimated_amount < 0 ||
        body.estimated_amount > 999999999999.99
      ) {
        return NextResponse.json(
          { error: 'Estimated amount must be a valid non-negative LKR amount.' },
          { status: 400 }
        )
      }
      updates.estimated_amount = body.estimated_amount
    }

    if ('status' in body) {
      if (!isJobStatus(body.status)) {
        return NextResponse.json(
          { error: 'Select a valid job status.' },
          { status: 400 }
        )
      }
      updates.status = body.status
      updates.completed_at =
        body.status === 'COMPLETED' ? new Date().toISOString() : null
    }

    if (Object.keys(updates).length === 2) {
      return NextResponse.json(
        { error: 'No job changes were provided.' },
        { status: 400 }
      )
    }

    if (updates.customer_id || updates.job_type_id) {
      const { data: currentJob, error: currentJobError } = await supabaseAdmin
        .from('jobs')
        .select('customer_id, job_type_id')
        .eq('id', body.id)
        .maybeSingle()

      if (currentJobError) {
        console.error('Jobs PATCH lookup error:', currentJobError)
        return NextResponse.json(
          { error: 'Failed to validate the job.' },
          { status: 500 }
        )
      }

      if (!currentJob) {
        return NextResponse.json(
          { error: 'Job not found.' },
          { status: 404 }
        )
      }

      const relationError = await validateActiveRelations(
        updates.customer_id ?? currentJob.customer_id,
        updates.job_type_id ?? currentJob.job_type_id
      )
      if (relationError) {
        return NextResponse.json({ error: relationError }, { status: 400 })
      }
    }

    const { data, error } = await supabaseAdmin
      .from('jobs')
      .update(updates)
      .eq('id', body.id)
      .select(selectedColumns)
      .maybeSingle()

    if (error) {
      if (error.code === '23514') {
        return NextResponse.json(
          { error: 'Due date cannot be earlier than the start date.' },
          { status: 400 }
        )
      }

      if (error.code === 'P0001' && error.message === 'This job has unapplied customer advances.') {
        return NextResponse.json({ error: error.message }, { status: 409 })
      }
      console.error('Jobs PATCH database error:', error)
      return NextResponse.json(
        { error: 'Failed to update job.' },
        { status: 500 }
      )
    }

    if (!data) {
      return NextResponse.json(
        { error: 'Job not found.' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      message: 'Job updated successfully.',
      job: data,
    })
  } catch (error) {
    console.error('Jobs PATCH error:', error)
    return NextResponse.json(
      { error: 'Unable to update job.' },
      { status: 500 }
    )
  }
}
