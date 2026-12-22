import { customerPrefix, nextCustomerCode } from '@/lib/customerCode'
import {
  businessFields,
  businessColumns,
  readWithBusiness,
  type BusinessField,
} from '@/lib/businessCustomers'
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const customerTypes = ['individual', 'business'] as const
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type CustomerType = (typeof customerTypes)[number]

async function allocateCode(prefix: string) {
  const rows: { customer_code: string | null }[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabaseAdmin
      .from('customers')
      .select('customer_code')
      .ilike('customer_code', prefix + '-%')
      .order('id')
      .range(offset, offset + 499)
    if (error) throw error
    rows.push(...data)
    if (data.length < 500) break
  }
  return nextCustomerCode(prefix, rows)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function businessValues(body: Record<string, unknown>, type: unknown) {
  const values: Partial<Record<BusinessField, string | null>> = {}
  for (const [key, label, max] of businessFields) {
    if (type === 'individual') {
      values[key] = null
      continue
    }
    if (!(key in body)) continue
    const parsed = readOptionalText(body[key], label, max)
    if (!parsed.valid) return parsed
    values[key] = parsed.value
  }
  return { valid: true as const, values }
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

function readOptionalText(
  value: unknown,
  field: string,
  maximumLength: number,
): { valid: true; value: string | null } | { valid: false; error: string } {
  if (value === undefined || value === null) {
    return { valid: true, value: null }
  }

  if (typeof value !== 'string' || value.trim().length > maximumLength) {
    return {
      valid: false,
      error: `${field} must be ${maximumLength} characters or fewer.`,
    }
  }

  return { valid: true, value: value.trim() || null }
}

function isValidEmail(email: string | null) {
  return email === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

async function requireUser() {
  const user = await getCurrentUser()

  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    }
  }

  return { user, response: null }
}

export async function GET(request: NextRequest) {
  try {
    const { user, response } = await requireUser()
    if (response || !user) return response

    const searchParams = request.nextUrl.searchParams
    const search = searchParams.get('search')?.trim() ?? ''
    const includeInactive = searchParams.get('include_inactive') === 'true'

    if (includeInactive && !managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to view inactive customers.' },
        { status: 403 },
      )
    }

    const { data, error } = await readWithBusiness((extended) => {
      let query = supabaseAdmin
        .from('customers')
        .select(
          'id, customer_code, name, phone, email, address, customer_type, notes, is_active, created_at, updated_at' +
            (extended ? ',' + businessColumns : ''),
        )
      query = searchParams.get('sort') === 'newest'
        ? query.order('created_at', { ascending: false, nullsFirst: false }).order('id')
        : query.order('name', { ascending: true })

      if (!includeInactive) {
        query = query.eq('is_active', true)
      }

      const safeSearch = search.replace(/[,%()\\]/g, '').trim()
      if (safeSearch) {
        query = query.or(
          `name.ilike.%${safeSearch}%,customer_code.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%${extended ? businessFields.map(([key]) => ',' + key + '.ilike.%' + safeSearch + '%').join('') : ''}`,
        )
      }

      return query
    })

    if (error) {
      console.error('Customers GET database error:', error)
      return NextResponse.json({ error: 'Failed to load customers.' }, { status: 500 })
    }

    return NextResponse.json({ customers: data ?? [] })
  } catch (error) {
    console.error('Customers GET error:', error)
    return NextResponse.json({ error: 'Unable to load customers.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, response } = await requireUser()
    if (response || !user) return response

    if (!managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to create customers.' },
        { status: 403 },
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

    if (!isRecord(body)) {
      return NextResponse.json({ error: 'Invalid customer details.' }, { status: 400 })
    }

    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const customerType = typeof body.customer_type === 'string' ? body.customer_type : 'individual'

    if (name.length < 2 || name.length > 150) {
      return NextResponse.json(
        { error: 'Customer name must be between 2 and 150 characters.' },
        { status: 400 },
      )
    }

    if (!customerTypes.includes(customerType as CustomerType)) {
      return NextResponse.json(
        { error: 'Customer type must be individual or business.' },
        { status: 400 },
      )
    }

    const business = businessValues(body, customerType)
    if (!business.valid) return NextResponse.json({ error: business.error }, { status: 400 })
    const code = readOptionalText(body.customer_code, 'Customer code', 50)
    const phone = readOptionalText(body.phone, 'Phone number', 50)
    const email = readOptionalText(body.email, 'Email', 254)
    const address = readOptionalText(body.address, 'Address', 1000)
    const notes = readOptionalText(body.notes, 'Notes', 2000)
    if (!code.valid) {
      return NextResponse.json({ error: code.error }, { status: 400 })
    }
    if (!phone.valid) {
      return NextResponse.json({ error: phone.error }, { status: 400 })
    }
    if (!email.valid) {
      return NextResponse.json({ error: email.error }, { status: 400 })
    }
    if (!address.valid) {
      return NextResponse.json({ error: address.error }, { status: 400 })
    }
    if (!notes.valid) {
      return NextResponse.json({ error: notes.error }, { status: 400 })
    }

    if (!isValidEmail(email.value)) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
    }

    const generate = () =>
      allocateCode(customerPrefix(customerType, name, business.values.business_name))
    const insert = (customer_code: string) =>
      supabaseAdmin
        .from('customers')
        .insert({
          customer_code,
          name,
          phone: phone.value,
          email: email.value,
          address: address.value,
          customer_type: customerType,
          ...(customerType === 'business' ? business.values : {}),
          notes: notes.value,
          is_active: true,
        })
        .select(
          'id, customer_code, name, phone, email, address, customer_type, notes, is_active, created_at, updated_at',
        )
        .single()
    let result = await insert(
      !code.value || body.auto_code === true ? await generate() : code.value,
    )
    for (
      let attempt = 0;
      attempt < 3 && result.error?.code === '23505' && (!code.value || body.auto_code === true);
      attempt++
    ) {
      result = await insert(await generate())
    }
    const { data, error } = result
    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ error: 'Customer code already exists.' }, { status: 409 })
      }

      console.error('Customers POST database error:', error)
      return NextResponse.json({ error: 'Failed to create customer.' }, { status: 500 })
    }

    return NextResponse.json(
      { message: 'Customer created successfully.', customer: data },
      { status: 201 },
    )
  } catch (error) {
    console.error('Customers POST error:', error)
    return NextResponse.json({ error: 'Unable to create customer.' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user, response } = await requireUser()
    if (response || !user) return response

    if (!managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to update customers.' },
        { status: 403 },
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

    if (!isRecord(body) || typeof body.id !== 'string' || !uuidPattern.test(body.id)) {
      return NextResponse.json({ error: 'A valid customer ID is required.' }, { status: 400 })
    }

    const updates: {
      customer_code?: string | null
      name?: string
      phone?: string | null
      email?: string | null
      address?: string | null
      customer_type?: CustomerType
      notes?: string | null
      is_active?: boolean
      updated_at: string
    } = { updated_at: new Date().toISOString() }

    if ('name' in body) {
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (name.length < 2 || name.length > 150) {
        return NextResponse.json(
          { error: 'Customer name must be between 2 and 150 characters.' },
          { status: 400 },
        )
      }
      updates.name = name
    }

    if ('customer_type' in body) {
      if (
        typeof body.customer_type !== 'string' ||
        !customerTypes.includes(body.customer_type as CustomerType)
      ) {
        return NextResponse.json(
          { error: 'Customer type must be individual or business.' },
          { status: 400 },
        )
      }
      updates.customer_type = body.customer_type as CustomerType
    }

    if (body.customer_type === undefined && businessFields.some(([key]) => key in body)) {
      return NextResponse.json(
        { error: 'Include the customer type with business details.' },
        { status: 400 },
      )
    }
    if (body.customer_type !== undefined) {
      const business = businessValues(body, body.customer_type)
      if (!business.valid) return NextResponse.json({ error: business.error }, { status: 400 })
      Object.assign(updates, business.values)
    }
    const textFields = [
      ['customer_code', 'Customer code', 50],
      ['phone', 'Phone number', 50],
      ['email', 'Email', 254],
      ['address', 'Address', 1000],
      ['notes', 'Notes', 2000],
    ] as const

    for (const [field, label, maxLength] of textFields) {
      if (!(field in body)) continue
      const parsed = readOptionalText(body[field], label, maxLength)
      if (!parsed.valid) {
        return NextResponse.json({ error: parsed.error }, { status: 400 })
      }

      if (field === 'customer_code') updates.customer_code = parsed.value
      if (field === 'phone') updates.phone = parsed.value
      if (field === 'email') updates.email = parsed.value
      if (field === 'address') updates.address = parsed.value
      if (field === 'notes') updates.notes = parsed.value
    }

    if ('is_active' in body) {
      if (user.role !== 'admin') return NextResponse.json({error:'Admin approval required.'},{status:403})
      if (typeof body.is_active !== 'boolean') {
        return NextResponse.json({ error: 'Active status must be true or false.' }, { status: 400 })
      }
      updates.is_active = body.is_active
    }

    if (Object.keys(updates).length === 1) {
      return NextResponse.json({ error: 'No customer changes were provided.' }, { status: 400 })
    }

    if ('email' in updates && !isValidEmail(updates.email ?? null)) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
    }

    const prefix =
      body.auto_code === true && updates.name && updates.customer_type
        ? customerPrefix(
            updates.customer_type,
            updates.name,
            typeof body.business_name === 'string' ? body.business_name : null,
          )
        : ''
    const update = async () => {
      if (prefix) updates.customer_code = await allocateCode(prefix)
      return supabaseAdmin
        .from('customers')
        .update(updates)
        .eq('id', body.id)
        .select(
          'id, customer_code, name, phone, email, address, customer_type, notes, is_active, created_at, updated_at',
        )
        .maybeSingle()
    }
    let result = await update()
    for (let attempt = 0; prefix && attempt < 3 && result.error?.code === '23505'; attempt++)
      result = await update()
    const { data, error } = result
    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ error: 'Customer code already exists.' }, { status: 409 })
      }

      console.error('Customers PATCH database error:', error)
      return NextResponse.json({ error: 'Failed to update customer.' }, { status: 500 })
    }

    if (!data) {
      return NextResponse.json({ error: 'Customer not found.' }, { status: 404 })
    }

    return NextResponse.json({
      message: 'Customer updated successfully.',
      customer: data,
    })
  } catch (error) {
    console.error('Customers PATCH error:', error)
    return NextResponse.json({ error: 'Unable to update customer.' }, { status: 500 })
  }
}
