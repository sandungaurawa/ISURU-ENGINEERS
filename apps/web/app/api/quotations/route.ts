import { readWithBusiness } from '@/lib/businessCustomers'
import { isBarUnit } from '@/lib/barBilling'
import { connection, NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const itemTypes = ['MATERIAL', 'LABOUR', 'SERVICE', 'OTHER'] as const
const statuses = ['DRAFT', 'SENT', 'APPROVED', 'REJECTED', 'EXPIRED'] as const

type QuotationStatus = (typeof statuses)[number]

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

function optionalText(value: unknown, maximum: number) {
  if (value === undefined || value === null) {
    return { valid: true as const, value: null }
  }
  if (typeof value !== 'string' || value.trim().length > maximum) {
    return { valid: false as const }
  }
  return { valid: true as const, value: value.trim() || null }
}

function validDate(value: unknown): value is string | null {
  if (value === undefined || value === null || value === '') return true
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

async function authorizedUser() {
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
  await connection()

  try {
    const { user, response } = await authorizedUser()
    if (response || !user) return response

    const sketchId = request.nextUrl.searchParams.get('sketch')
    if (sketchId !== null) {
      if (!uuidPattern.test(sketchId))
        return NextResponse.json({ error: 'Invalid quotation.' }, { status: 400 })
      const { data, error } = await supabaseAdmin
        .from('quotation_sketches')
        .select('image,caption')
        .eq('quotation_id', sketchId)
        .single()
      if (error || !data)
        return NextResponse.json({ error: 'Drawing unavailable.' }, { status: 404 })
      return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    const jobId = request.nextUrl.searchParams.get('job_id')
    if (jobId !== null) {
      if (!uuidPattern.test(jobId)) {
        return NextResponse.json({ error: 'Invalid job ID.' }, { status: 400 })
      }
      const { data, error } = await supabaseAdmin
        .from('quotations')
        .select(
          'quotation_number, total_amount, discount_amount, quotation_items(description, quantity, unit, unit_price)',
        )
        .eq('job_id', jobId)
        .eq('status', 'CONVERTED')
        .maybeSingle()
      if (error) return NextResponse.json({ error: 'Unable to load quotation.' }, { status: 500 })
      return NextResponse.json({ quotation: data })
    }

    const { data, error } = await readWithBusiness((extended) =>
      supabaseAdmin
        .from('quotations')
        .select(
          `id, quotation_number, title, customer_id, job_type_id, description, status, valid_until, currency, subtotal, discount_amount, total_amount, notes, job_id, created_at, updated_at, jobs(job_code), customers(name, customer_code, phone, email, address${extended ? ',business_name,billing_address' : ''}), job_types(name), quotation_items(id, description, item_type, product_id, quantity, unit, unit_price, line_total)` as const,
        )
        .order('created_at', { ascending: false })
        .limit(200),
    )

    if (error) {
      console.error('Quotations GET database error:', error)
      return NextResponse.json(
        { error: 'Failed to load quotations. Apply the workshop quotations migration first.' },
        { status: 500 },
      )
    }
    const quotes = data ?? []
    if (!quotes.length) return NextResponse.json({ quotations: [] })
    const drawings = await supabaseAdmin
      .from('quotation_sketches')
      .select('quotation_id')
      .in(
        'quotation_id',
        quotes.map((q) => q.id),
      )
    if (drawings.error && !['PGRST205', '42P01'].includes(drawings.error.code)) {
      return NextResponse.json({ error: 'Unable to check quotation drawings.' }, { status: 500 })
    }
    const estimates = managerRoles.includes(user.role)
      ? await supabaseAdmin
          .from('quotation_estimates')
          .select('quotation_id,previous_number,costs')
          .in(
            'quotation_id',
            quotes.map((q) => q.id),
          )
      : null
    if (estimates?.error && !['42P01', 'PGRST205'].includes(estimates.error.code))
      return NextResponse.json({ error: 'Could not load private estimates.' }, { status: 500 })
    const byId = new Map(estimates?.data?.map((row) => [row.quotation_id, row]))
    const walkIds = quotes.filter((q) => !q.customer_id).map((q) => q.id)
    const guests = walkIds.length
      ? await supabaseAdmin
          .from('quotations')
          .select('id,walk_in_name,walk_in_phone')
          .in('id', walkIds)
      : null
    if (guests?.error)
      return NextResponse.json({ error: 'Unable to load Quick Quote details.' }, { status: 500 })
    const walkIns = new Map(guests?.data?.map((g) => [g.id, g]))
    const attached = new Set(drawings.data?.map((row) => row.quotation_id))
    return NextResponse.json({
      quotations: quotes.map((q) => ({
        ...q,
        ...walkIns.get(q.id),
        estimate: byId.get(q.id),
        has_sketch: attached.has(q.id),
      })),
    })
  } catch (error) {
    console.error('Quotations GET error:', error)
    return NextResponse.json({ error: 'Unable to load quotations.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, response } = await authorizedUser()
    if (response || !user) return response
    if (!managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to create quotations.' },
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
      return NextResponse.json({ error: 'Invalid quotation details.' }, { status: 400 })
    }

    const title = typeof body.title === 'string' ? body.title.trim() : ''
    if (title.length < 2 || title.length > 150) {
      return NextResponse.json(
        { error: 'Title must be between 2 and 150 characters.' },
        { status: 400 },
      )
    }
    const walk = body.walk_in === true
    const guestName = body.walk_in_name ?? ''
    const guestPhone = body.walk_in_phone ?? ''
    if (
      walk &&
      (body.customer_id != null ||
        typeof guestName !== 'string' ||
        guestName.length > 150 ||
        typeof guestPhone !== 'string' ||
        guestPhone.length > 50)
    )
      return NextResponse.json({ error: 'Check the Quick Quote name and phone.' }, { status: 400 })
    if (
      (!walk && (typeof body.customer_id !== 'string' || !uuidPattern.test(body.customer_id))) ||
      typeof body.job_type_id !== 'string' ||
      !uuidPattern.test(body.job_type_id)
    ) {
      return NextResponse.json({ error: 'Select a valid customer and job type.' }, { status: 400 })
    }
    if (!validDate(body.valid_until)) {
      return NextResponse.json({ error: 'Enter a valid quotation expiry date.' }, { status: 400 })
    }
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100) {
      return NextResponse.json({ error: 'Add between 1 and 100 quotation lines.' }, { status: 400 })
    }

    const parsedItems: Array<{
      description: string
      item_type: (typeof itemTypes)[number]
      product_id: string | null
      quantity: number
      unit: string
      unit_price: number
    }> = []
    for (const rawItem of body.items) {
      if (!isRecord(rawItem)) {
        return NextResponse.json({ error: 'Quotation line details are invalid.' }, { status: 400 })
      }
      const description = typeof rawItem.description === 'string' ? rawItem.description.trim() : ''
      const unit = typeof rawItem.unit === 'string' ? rawItem.unit.trim() : 'unit'
      const itemType = rawItem.item_type ?? 'SERVICE'
      const quantity = rawItem.quantity
      if (isBarUnit(unit) && !Number.isInteger(quantity)) {
        return NextResponse.json(
          { error: 'Enter whole bars at the full bar price. Offcuts stay in workshop stock.' },
          { status: 400 },
        )
      }
      const unitPrice = rawItem.unit_price
      const productId = rawItem.product_id ?? null
      const quantityRounded = typeof quantity === 'number' ? Math.round(quantity * 1000) : 0
      const priceRounded = typeof unitPrice === 'number' ? Math.round(unitPrice * 100) : 0
      if (
        description.length < 1 ||
        description.length > 250 ||
        unit.length < 1 ||
        unit.length > 30 ||
        typeof itemType !== 'string' ||
        !itemTypes.includes(itemType as (typeof itemTypes)[number]) ||
        typeof quantity !== 'number' ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > 99999999999 ||
        typeof unitPrice !== 'number' ||
        !Number.isFinite(unitPrice) ||
        unitPrice < 0 ||
        unitPrice > 999999999999.99 ||
        Math.abs(quantity * 1000 - quantityRounded) > 1e-7 ||
        Math.abs(unitPrice * 100 - priceRounded) > 1e-7 ||
        (productId !== null && (typeof productId !== 'string' || !uuidPattern.test(productId)))
      ) {
        return NextResponse.json(
          { error: 'Check the description, type, quantity and unit price on each line.' },
          { status: 400 },
        )
      }
      parsedItems.push({
        description,
        item_type: itemType as (typeof itemTypes)[number],
        product_id: productId as string | null,
        quantity,
        unit,
        unit_price: unitPrice,
      })
    }

    const referencedProductIds = [
      ...new Set(
        parsedItems.map((item) => item.product_id).filter((id): id is string => id !== null),
      ),
    ]
    if (referencedProductIds.length) {
      const { data: activeProducts, error: productsError } = await supabaseAdmin
        .from('products')
        .select('id')
        .eq('is_active', true)
        .in('id', referencedProductIds)
      if (productsError) {
        console.error('Quotation product validation error:', productsError)
        return NextResponse.json(
          { error: 'Unable to validate quotation materials.' },
          { status: 500 },
        )
      }
      if ((activeProducts ?? []).length !== referencedProductIds.length) {
        return NextResponse.json(
          { error: 'One or more selected materials are inactive or unavailable.' },
          { status: 400 },
        )
      }
    }

    const description = optionalText(body.description, 2000)
    const notes = optionalText(body.notes, 2000)
    if (!description.valid || !notes.valid) {
      return NextResponse.json(
        { error: 'Description or notes exceed the allowed length.' },
        { status: 400 },
      )
    }

    const subtotal = parsedItems.reduce(
      (sum, item) => sum + Math.round(item.quantity * item.unit_price * 100) / 100,
      0,
    )
    if (!Number.isFinite(subtotal) || subtotal > 999999999999.99) {
      return NextResponse.json(
        { error: 'Quotation subtotal exceeds the supported LKR limit.' },
        { status: 400 },
      )
    }
    const discount = body.discount_amount ?? 0
    if (
      typeof discount !== 'number' ||
      !Number.isFinite(discount) ||
      discount < 0 ||
      discount > subtotal ||
      discount > 999999999999.99 ||
      Math.abs(discount * 100 - Math.round(discount * 100)) > 1e-7
    ) {
      return NextResponse.json(
        { error: 'Discount must be between zero and the quotation subtotal.' },
        { status: 400 },
      )
    }

    const previous = body.previous_id ?? null
    if (previous !== null && (typeof previous !== 'string' || !uuidPattern.test(previous)))
      return NextResponse.json({ error: 'Invalid revision.' }, { status: 400 })
    const costs = body.costs ?? null
    const keys = ['materials', 'labour', 'other']
    if (
      costs !== null &&
      (!isRecord(costs) ||
        Object.keys(costs).length !== 3 ||
        keys.some((key) => {
          const n = costs[key]
          return (
            typeof n !== 'number' ||
            !Number.isFinite(n) ||
            n < 0 ||
            n >= 1e12 ||
            Number(n.toFixed(2)) !== n
          )
        }))
    )
      return NextResponse.json({ error: 'Enter valid internal costs.' }, { status: 400 })
    const extended = walk || !!previous || !!costs
    const sketch = body.sketch
    if (
      sketch != null &&
      (!isRecord(sketch) ||
        typeof sketch.image !== 'string' ||
        sketch.image.length > 2000000 ||
        !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(sketch.image) ||
        typeof sketch.caption !== 'string' ||
        sketch.caption.length > 200)
    ) {
      return NextResponse.json({ error: 'Invalid drawing or caption.' }, { status: 400 })
    }
    const { data: quotationId, error } = await supabaseAdmin.rpc(
      walk
        ? 'save_walk_in_quotation'
        : extended
          ? 'save_quotation_estimate'
          : sketch
            ? 'create_quotation_with_sketch'
            : 'create_workshop_quotation',
      {
        ...(extended
          ? { p_previous: previous, p_costs: costs, p_image: null, p_caption: null }
          : {}),
        ...(sketch ? { p_image: sketch.image, p_caption: String(sketch.caption).trim() } : {}),
        p_title: title,
        ...(walk
          ? { p_name: guestName, p_phone: guestPhone }
          : { p_customer_id: body.customer_id }),
        p_job_type_id: body.job_type_id,
        p_description: description.value,
        p_valid_until: body.valid_until || null,
        p_discount_amount: discount,
        p_notes: notes.value,
        p_items: parsedItems,
        p_user_id: user.id,
      },
    )
    if (error) {
      if (walk && error.code === 'PGRST202')
        return NextResponse.json(
          { error: 'Apply the Quick Quote migration first.' },
          { status: 503 },
        )
      if (extended && error.code === 'PGRST202')
        return NextResponse.json(
          { error: 'Apply the quotation estimates SQL migration first.' },
          { status: 503 },
        )
      if (extended && error.code === 'P0002')
        return NextResponse.json(
          { error: 'This quotation can no longer be revised. Refresh and check its status.' },
          { status: 409 },
        )
      if (sketch && error.code === 'PGRST202')
        return NextResponse.json(
          { error: 'Apply the quotation sketches SQL migration before attaching a drawing.' },
          { status: 503 },
        )
      console.error('Quotations POST database error:', error.code)
      return NextResponse.json(
        {
          error:
            'Failed to save quotation. Confirm the migration is applied and the selected customer/job type is active.',
        },
        { status: 500 },
      )
    }
    return NextResponse.json(
      { message: 'Quotation created.', quotation_id: quotationId },
      { status: 201 },
    )
  } catch (error) {
    console.error('Quotations POST error:', error)
    return NextResponse.json({ error: 'Unable to create quotation.' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user, response } = await authorizedUser()
    if (response || !user) return response
    if (!managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to update quotations.' },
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
      return NextResponse.json({ error: 'A valid quotation ID is required.' }, { status: 400 })
    }

    if (body.action === 'convert') {
      const link = body.customer_id != null
      if (link && (typeof body.customer_id !== 'string' || !uuidPattern.test(body.customer_id)))
        return NextResponse.json({ error: 'Select a customer.' }, { status: 400 })
      const { data, error } = await supabaseAdmin.rpc(
        link ? 'convert_walk_in_quotation' : 'convert_quotation_to_job',
        {
          ...(link ? { p_customer_id: body.customer_id } : {}),
          p_quotation_id: body.id,
          p_user_id: user.id,
        },
      )
      if (error) {
        console.error('Quotation conversion error:', error)
        return NextResponse.json(
          { error: 'Only an approved quotation can be converted to a job.' },
          { status: 400 },
        )
      }
      return NextResponse.json({ message: 'Quotation converted to a job.', job_id: data })
    }

    if (typeof body.status !== 'string' || !statuses.includes(body.status as QuotationStatus)) {
      return NextResponse.json({ error: 'Select a valid quotation status.' }, { status: 400 })
    }

    const { data: current, error: readError } = await supabaseAdmin
      .from('quotations')
      .select('id, status, valid_until')
      .eq('id', body.id)
      .maybeSingle()
    if (readError || !current) {
      if (readError) console.error('Quotation status lookup error:', readError)
      return NextResponse.json({ error: 'Quotation not found.' }, { status: 404 })
    }

    const transitions: Record<string, string[]> = {
      DRAFT: ['SENT'],
      SENT: ['APPROVED', 'REJECTED', 'EXPIRED'],
      APPROVED: [],
      REJECTED: [],
      EXPIRED: [],
      CONVERTED: [],
    }
    if (!transitions[current.status]?.includes(body.status)) {
      return NextResponse.json(
        { error: 'That quotation status transition is not allowed.' },
        { status: 409 },
      )
    }
    if (
      body.status === 'APPROVED' &&
      current.valid_until &&
      current.valid_until <
        new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date())
    ) {
      return NextResponse.json(
        { error: 'An expired quotation cannot be approved.' },
        { status: 409 },
      )
    }
    if (
      body.status === 'EXPIRED' &&
      (!current.valid_until ||
        current.valid_until >=
          new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date()))
    ) {
      return NextResponse.json(
        { error: 'Only a quotation past its validity date can be marked expired.' },
        { status: 409 },
      )
    }

    const { data: updated, error: updateError } = await supabaseAdmin
      .from('quotations')
      .update({
        status: body.status,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', body.id)
      .eq('status', current.status)
      .select('id')
      .maybeSingle()
    if (updateError) {
      console.error('Quotation status update error:', updateError)
      return NextResponse.json({ error: 'Failed to update quotation status.' }, { status: 500 })
    }
    if (!updated) {
      return NextResponse.json(
        { error: 'Quotation status changed in another request. Reload and try again.' },
        { status: 409 },
      )
    }
    return NextResponse.json({ message: 'Quotation status updated.' })
  } catch (error) {
    console.error('Quotations PATCH error:', error)
    return NextResponse.json({ error: 'Unable to update quotation.' }, { status: 500 })
  }
}
