
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

function isManager(role: string) {
  return ['admin', 'manager'].includes(role.toLowerCase())
}

function checkOrigin(request: NextRequest) {
  const origin = request.headers.get('origin')

  if (origin && new URL(origin).origin !== request.nextUrl.origin) {
    return false
  }

  return request.headers.get('sec-fetch-site') !== 'cross-site'
}

// GET /api/suppliers
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser()

    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const searchParams = request.nextUrl.searchParams
    const search = searchParams.get('search')?.trim()
    const includeInactive = searchParams.get('include_inactive') === 'true'

    let query = supabaseAdmin
      .from('suppliers')
      .select('*')
      .order('name', { ascending: true })

    if (!(includeInactive && isManager(user.role))) {
      query = query.eq('is_active', true)
    }

    if (search) {
      const safeSearch = search.replace(/[,%()]/g, '').trim()

      if (safeSearch) {
        query = query.or(
          `name.ilike.%${safeSearch}%,supplier_code.ilike.%${safeSearch}%,contact_person.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%`
        )
      }
    }

    const { data, error } = await query

    if (error) {
      console.error('Suppliers GET error:', error)
      return NextResponse.json(
        { error: 'Failed to load suppliers' },
        { status: 500 }
      )
    }

    return NextResponse.json({ suppliers: data ?? [] })
  } catch (error) {
    console.error('Suppliers GET error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// POST /api/suppliers
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()

    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    if (!isManager(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to create suppliers' },
        { status: 403 }
      )
    }

    if (!checkOrigin(request)) {
      return NextResponse.json(
        { error: 'Invalid request origin' },
        { status: 403 }
      )
    }

    const body = await request.json()

    const name = typeof body.name === 'string' ? body.name.trim() : ''

    if (!name) {
      return NextResponse.json(
        { error: 'Supplier name is required' },
        { status: 400 }
      )
    }

    const supplier = {
      supplier_code: body.supplier_code?.trim() || null,
      name,
      contact_person: body.contact_person?.trim() || null,
      phone: body.phone?.trim() || null,
      email: body.email?.trim() || null,
      address: body.address?.trim() || null,
      notes: body.notes?.trim() || null,
      is_active: true,
    }

    const { data, error } = await supabaseAdmin
      .from('suppliers')
      .insert(supplier)
      .select()
      .single()

    if (error) {
      console.error('Suppliers POST error:', error)

      return NextResponse.json(
        {
          error: error.code === '23505'
            ? 'Supplier code already exists'
            : 'Failed to create supplier',
        },
        { status: error.code === '23505' ? 409 : 500 }
      )
    }

    return NextResponse.json(
      { message: 'Supplier created successfully', supplier: data },
      { status: 201 }
    )
  } catch (error) {
    console.error('Suppliers POST error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// PATCH /api/suppliers
export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUser()

    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    if (!isManager(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to update suppliers' },
        { status: 403 }
      )
    }

    if (!checkOrigin(request)) {
      return NextResponse.json(
        { error: 'Invalid request origin' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const id = typeof body.id === 'string' ? body.id : ''

    if (!id) {
      return NextResponse.json(
        { error: 'Supplier ID is required' },
        { status: 400 }
      )
    }

    const allowedFields = [
      'supplier_code',
      'name',
      'contact_person',
      'phone',
      'email',
      'address',
      'notes',
      'is_active',
    ] as const

    const updates: Record<string, unknown> = {}

    for (const field of allowedFields) {
      if (field in body) {
        if (field === 'is_active') {
          if (typeof body[field] !== 'boolean') {
            return NextResponse.json(
              { error: 'Invalid active status' },
              { status: 400 }
            )
          }

          updates[field] = body[field]
        } else if (field === 'name') {
          const value = typeof body[field] === 'string'
            ? body[field].trim()
            : ''

          if (!value) {
            return NextResponse.json(
              { error: 'Supplier name is required' },
              { status: 400 }
            )
          }

          updates[field] = value
        } else {
          updates[field] =
            typeof body[field] === 'string' && body[field].trim()
              ? body[field].trim()
              : null
        }
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid fields provided' },
        { status: 400 }
      )
    }

    updates.updated_at = new Date().toISOString()

    const { data, error } = await supabaseAdmin
      .from('suppliers')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Suppliers PATCH error:', error)

      return NextResponse.json(
        {
          error: error.code === '23505'
            ? 'Supplier code already exists'
            : 'Failed to update supplier',
        },
        { status: error.code === '23505' ? 409 : 500 }
      )
    }

    return NextResponse.json({
      message: 'Supplier updated successfully',
      supplier: data,
    })
  } catch (error) {
    console.error('Suppliers PATCH error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
