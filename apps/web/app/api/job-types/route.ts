import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const selectedColumns =
  'id, name, description, is_active, created_by, updated_by, created_at, updated_at'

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

function readDescription(value: unknown) {
  if (value === undefined || value === null) {
    return { valid: true as const, value: null }
  }

  if (typeof value !== 'string' || value.trim().length > 500) {
    return {
      valid: false as const,
      error: 'Description must be 500 characters or fewer.',
    }
  }

  return { valid: true as const, value: value.trim() || null }
}

export async function GET(request: NextRequest) {
  try {
    const { user, response } = await getAuthorizedUser()
    if (response || !user) return response

    const search = request.nextUrl.searchParams.get('search')?.trim() ?? ''
    const includeInactive =
      request.nextUrl.searchParams.get('include_inactive') === 'true'

    if (includeInactive && !managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to view inactive job types.' },
        { status: 403 }
      )
    }

    let query = supabaseAdmin
      .from('job_types')
      .select(selectedColumns)
      .order('name', { ascending: true })

    if (!includeInactive) query = query.eq('is_active', true)

    const safeSearch = search.replace(/[,%()\\]/g, '').trim()
    if (safeSearch) query = query.ilike('name', `%${safeSearch}%`)

    const { data, error } = await query
    if (error) {
      console.error('Job types GET database error:', error)
      return NextResponse.json(
        { error: 'Failed to load job types.' },
        { status: 500 }
      )
    }

    return NextResponse.json({ job_types: data ?? [] })
  } catch (error) {
    console.error('Job types GET error:', error)
    return NextResponse.json(
      { error: 'Unable to load job types.' },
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
        { error: 'You do not have permission to create job types.' },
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
        { error: 'Invalid job type details.' },
        { status: 400 }
      )
    }

    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (name.length < 2 || name.length > 100) {
      return NextResponse.json(
        { error: 'Job type name must be between 2 and 100 characters.' },
        { status: 400 }
      )
    }

    const description = readDescription(body.description)
    if (!description.valid) {
      return NextResponse.json({ error: description.error }, { status: 400 })
    }

    const { data, error } = await supabaseAdmin
      .from('job_types')
      .insert({
        name,
        description: description.value,
        created_by: user.id,
        updated_by: user.id,
      })
      .select(selectedColumns)
      .single()

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'A job type with this name already exists.' },
          { status: 409 }
        )
      }

      console.error('Job types POST database error:', error)
      return NextResponse.json(
        { error: 'Failed to create job type.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      { message: 'Job type created successfully.', job_type: data },
      { status: 201 }
    )
  } catch (error) {
    console.error('Job types POST error:', error)
    return NextResponse.json(
      { error: 'Unable to create job type.' },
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
        { error: 'You do not have permission to update job types.' },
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
        { error: 'A valid job type ID is required.' },
        { status: 400 }
      )
    }

    const updates: {
      name?: string
      description?: string | null
      is_active?: boolean
      updated_by: string
      updated_at: string
    } = {
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    }

    if ('name' in body) {
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (name.length < 2 || name.length > 100) {
        return NextResponse.json(
          { error: 'Job type name must be between 2 and 100 characters.' },
          { status: 400 }
        )
      }
      updates.name = name
    }

    if ('description' in body) {
      const description = readDescription(body.description)
      if (!description.valid) {
        return NextResponse.json({ error: description.error }, { status: 400 })
      }
      updates.description = description.value
    }

    if ('is_active' in body) {
      if (typeof body.is_active !== 'boolean') {
        return NextResponse.json(
          { error: 'Active status must be true or false.' },
          { status: 400 }
        )
      }
      updates.is_active = body.is_active
    }

    if (Object.keys(updates).length === 2) {
      return NextResponse.json(
        { error: 'No job type changes were provided.' },
        { status: 400 }
      )
    }

    const { data, error } = await supabaseAdmin
      .from('job_types')
      .update(updates)
      .eq('id', body.id)
      .select(selectedColumns)
      .maybeSingle()

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'A job type with this name already exists.' },
          { status: 409 }
        )
      }

      console.error('Job types PATCH database error:', error)
      return NextResponse.json(
        { error: 'Failed to update job type.' },
        { status: 500 }
      )
    }

    if (!data) {
      return NextResponse.json(
        { error: 'Job type not found.' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      message: 'Job type updated successfully.',
      job_type: data,
    })
  } catch (error) {
    console.error('Job types PATCH error:', error)
    return NextResponse.json(
      { error: 'Unable to update job type.' },
      { status: 500 }
    )
  }
}
