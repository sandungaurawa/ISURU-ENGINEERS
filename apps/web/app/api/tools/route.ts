import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin as db } from '@/lib/supabase/admin'
import { canUseTools, toolStates, workshopDate } from '@/lib/tools'

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })
const headers = { 'Cache-Control': 'private, no-store' }

function databaseError(error: { code: string }) {
  switch (error.code) {
    case 'PGRST205':
    case 'PGRST202':
    case '42P01':
      return fail('Apply the Tool Management migration first.', 503)
    case '23505':
      return fail('Already registered. Check the list before retrying.', 409)
    case '40001':
      return fail('Tool changed. Refresh the list before trying again.', 409)
    case '42501':
      return fail('Access denied.', 403)
    case '23503':
    case '23514':
    case '22023':
    case '22007':
    case '22008':
      return fail('Check tool status, category, movement date and expected return date.')
    default:
      return fail('Tool data could not be processed. Please refresh.', 500)
  }
}

// Read all pages for the register and reports without transferring photos.
async function rows(table: string, fields: string, order: string) {
  const result: unknown[] = []
  for (;;) {
    const { data, error, count } = await db
      .from(table)
      .select(fields, { count: 'exact' })
      .order(order, { ascending: false })
      .range(result.length, result.length + 499)
    if (error) throw error
    result.push(...data)
    if (!data.length || result.length >= (count ?? 0)) return result
  }
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !canUseTools(user.role)) return fail('Access denied.', user ? 403 : 401)
  try {
    const damage = request.nextUrl.searchParams.get('damage')
    if (damage !== null) {
      if (!/^[1-9]\d*$/.test(damage)) return fail('Invalid event.')
      const { data, error } = await db
        .from('tool_transactions')
        .select('damage_photo')
        .eq('id', damage)
        .maybeSingle()
      if (error) return databaseError(error)
      return NextResponse.json({ image: data?.damage_photo ?? null }, { headers })
    }
    const photo = request.nextUrl.searchParams.get('photo')
    if (photo !== null) {
      if (!uuid.test(photo)) return fail('Invalid tool.')
      const { data, error } = await db.from('tools').select('image').eq('id', photo).maybeSingle()
      if (error) return databaseError(error)
      if (request.nextUrl.searchParams.has('thumbnail')) {
        const prefix = 'data:image/jpeg;base64,'
        if (!data?.image?.startsWith(prefix)) return new NextResponse(null, { status: 204, headers })
        return new NextResponse(Buffer.from(data.image.slice(prefix.length), 'base64'), {
          headers: {
            ...headers,
            'Content-Type': 'image/jpeg',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      }
      return NextResponse.json({ image: data?.image ?? null }, { headers })
    }
    const load = (extended: boolean, codes = false) =>
      Promise.all([
        rows('tool_categories', 'id,name,sample_image,description', 'id').catch((error) => {
          if (error.code !== '42703') throw error
          return rows('tool_categories', 'id,name', 'id')
        }),
        rows(
          'tools',
          'id,code,name,category_id,version,status,condition,location,description,brand,model,serial_number,purchase_date,purchase_price' +
            (extended ? ',next_service' : '') +
            (codes ? ',legacy_code' : ''),
          'id',
        ),
        rows(
          'tool_transactions',
          'id,tool_id,version,event_date,actor_name,action,status,prior_status,holder,expected_return,condition,prior_condition,notes' +
            (extended ? ',repair_cost,next_service,has_damage_photo' : ''),
          'id',
        ),
      ])
    let service = true
    const [categories, tools, history] = await load(true, true)
      .catch((error) => {
        if (error.code !== '42703') throw error
        return load(true)
      })
      .catch((error) => {
        if (error.code !== '42703') throw error
        service = false
        return load(false)
      })
    return NextResponse.json({ categories, tools, history, service }, { headers })
  } catch (error) {
    return databaseError(error as { code: string })
  }
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !canUseTools(user.role)) return fail('Access denied.', user ? 403 : 401)
  if (
    request.headers.get('origin') !== request.nextUrl.origin ||
    request.headers.get('sec-fetch-site') === 'cross-site'
  )
    return fail('Invalid origin.', 403)
  if (Number(request.headers.get('content-length')) > 350000) return fail('Photo too large.', 413)
  const raw = await request.json().catch(() => null)
  if (
    !raw ||
    ![
      'category_delete',
      'category_edit',
      'category_photo',
      'category',
      'register',
      'edit',
      'issue',
      'return',
      'status',
    ].includes(raw.action)
  )
    return fail('Invalid action.')
  if ((raw.status === 'RETIRED' || raw.action.startsWith('category')) && user.role !== 'admin')
    return fail('Admin access required.', 403)
  const data: Record<string, string | number> = { action: raw.action }
  const fields: Record<string, number> = {
    name: raw.action === 'category' ? 80 : 120,
    brand: 80,
    model: 80,
    serial_number: 120,
    location: 120,
    condition: 100,
    description: raw.action.startsWith('category') ? 500 : 1000,
    notes: 1000,
    holder: 120,
  }
  for (const [key, max] of Object.entries(fields)) {
    const value = raw[key] ?? ''
    if (typeof value !== 'string' || value.trim().length > max || value.includes('\0'))
      return fail('Invalid ' + key)
    if (value.trim()) data[key] = value.trim()
  }
  if (['register', 'edit', 'category'].includes(raw.action) && !data.name) return fail('Name required.')
  for (const key of ['purchase_date', 'event_date', 'next_service', 'expected_return']) {
    const date = raw[key]
    if (!date) continue
    if (
      typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      (key !== 'expected_return' && key !== 'next_service' && date > workshopDate())
    )
      return fail('Invalid date.')
    data[key] = date
  }
  if (raw.next_service === '' && ['status', 'return', 'edit'].includes(raw.action))
    Object.assign(data, { next_service: null })
  if (raw.action === 'register' || raw.action === 'edit') {
    for (const key of raw.action === 'edit' ? ['category_id'] : ['category_id', 'registration_id']) {
      if (typeof raw[key] !== 'string' || !uuid.test(raw[key])) return fail('Invalid registration.')
      data[key] = raw[key]
    }
    if (raw.purchase_price != null && raw.purchase_price !== '') {
      if (!/^\d{1,12}(\.\d{1,2})?$/.test(String(raw.purchase_price))) return fail('Invalid price.')
      data.purchase_price = Number(raw.purchase_price)
    }
  }
  if (raw.image) {
    if (
      typeof raw.image !== 'string' ||
      raw.image.length > 300000 ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(raw.image)
    )
      return fail('Choose a smaller photo.')
    if (
      !['category', 'category_edit', 'category_photo', 'edit', 'register', 'return', 'status'].includes(
        raw.action,
      )
    )
      return fail('Invalid photo.')
    data[
      ['category', 'category_edit', 'category_photo', 'edit', 'register'].includes(raw.action)
        ? 'image'
        : 'damage_photo'
    ] = raw.image
  }
  if (raw.action.startsWith('category')) {
    if (raw.action !== 'category') {
      if (typeof raw.category_id !== 'string' || !uuid.test(raw.category_id))
        return fail('Invalid category.')
      data.category_id = raw.category_id
    }
    if (raw.image && raw.image.length > 60000) return fail('Choose a smaller sample photo.')
    const { data: id, error } = await db.rpc('manage_tool_category_details', {
      p_actor: user.id,
      p_data: data,
    })
    if (error?.code === '23503') return fail('Move all tools to another category before deleting.', 409)
    if (error?.code === '23505') return fail('This category already exists.', 409)
    if (error?.code === 'PGRST202') {
      if (raw.action === 'category' && !raw.image && !data.description) {
        const fallback = await db.rpc('record_tool_event', { p_actor: user.id, p_data: data })
        if (fallback.error) return databaseError(fallback.error)
        return NextResponse.json({ id: fallback.data }, { headers })
      }
      return fail('Run 20261224000200_tool_category_details.sql in Supabase first.', 503)
    }
    if (error) return databaseError(error)
    return NextResponse.json({ id }, { headers })
  }
  if (raw.repair_cost != null && raw.repair_cost !== '') {
    if (
      !['status', 'return'].includes(raw.action) ||
      !/^\d{1,12}(\.\d{1,2})?$/.test(String(raw.repair_cost))
    )
      return fail('Invalid repair cost.')
    data.repair_cost = Number(raw.repair_cost)
  }
  if (raw.action === 'edit' || 'next_service' in data || 'repair_cost' in data || 'damage_photo' in data) {
    const { error } = await db.from('tools').select('next_service').order('id').range(0, 0)
    if (error) return fail('Check the Tool Service migration before saving.', 503)
  }
  if (raw.action === 'edit') {
    if (!uuid.test(raw.tool_id) || !Number.isSafeInteger(raw.version)) return fail('Invalid tool.')
    Object.assign(data, { tool_id: raw.tool_id, version: raw.version })
  } else if (raw.action !== 'register' && raw.action !== 'category') {
    if (
      typeof raw.tool_id !== 'string' ||
      !uuid.test(raw.tool_id) ||
      !Number.isSafeInteger(raw.version) ||
      !data.condition ||
      !data.event_date ||
      !toolStates.includes(raw.status)
    )
      return fail('Check tool, date and condition.')
    Object.assign(data, { tool_id: raw.tool_id, version: raw.version, status: raw.status })
  }
  const { data: id, error } = await db.rpc('record_tool_event', { p_actor: user.id, p_data: data })
  if (error) return databaseError(error)
  if (raw.action === 'register') {
    const { data: saved } = await db.from('tools').select('code').eq('id', id).maybeSingle()
    return NextResponse.json({ id, code: saved?.code }, { status: 201, headers })
  }
  return NextResponse.json({ id }, { status: 201, headers })
}
