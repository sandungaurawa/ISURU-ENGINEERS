import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const pageSize = 50

type ReservationEventRow = {
  id: string
  reservation_id: string
  reservation_item_id: string
  transaction_id: string
  event_type: 'RESERVE' | 'RELEASE' | 'CONSUME'
  quantity: number
  notes: string | null
  created_at: string
}

type ReservationLineInput = {
  product_id: string
  quantity?: number
  inventory_item_ids?: string[]
}

type ReleaseLineInput = {
  reservation_item_id: string
  quantity: number
}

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
      response: NextResponse.json({ error: 'පද්ධතියට පිවිසෙන්න.' }, { status: 401 }),
    }
  }

  if (!managerRoles.includes(user.role)) {
    return {
      user: null,
      response: NextResponse.json(
        { error: 'ද්‍රව්‍ය වෙන් කිරීමට අවසර නැත.' },
        { status: 403 }
      ),
    }
  }

  return { user, response: null }
}

function readReservationLine(value: unknown): ReservationLineInput | null {
  if (!isRecord(value)) return null

  const productId = value.product_id
  const hasQuantity = 'quantity' in value
  const hasItemIds = 'inventory_item_ids' in value
  const quantity = value.quantity
  const itemIds = value.inventory_item_ids

  if (
    typeof productId !== 'string' ||
    !uuidPattern.test(productId) ||
    hasQuantity === hasItemIds
  ) {
    return null
  }

  if (
    hasQuantity &&
    (typeof quantity !== 'number' ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 10000000 ||
      Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 0.000001)
  ) {
    return null
  }

  if (
    hasItemIds &&
    (!Array.isArray(itemIds) ||
      itemIds.length < 1 ||
      itemIds.length > 500 ||
      !itemIds.every((id) => typeof id === 'string' && uuidPattern.test(id)) ||
      new Set(itemIds).size !== itemIds.length)
  ) {
    return null
  }

  return {
    product_id: productId,
    ...(typeof quantity === 'number' ? { quantity } : {}),
    ...(Array.isArray(itemIds) ? { inventory_item_ids: itemIds as string[] } : {}),
  }
}

function readReleaseLine(value: unknown): ReleaseLineInput | null {
  if (!isRecord(value)) return null

  const itemId = value.reservation_item_id
  const quantity = value.quantity
  if (
    typeof itemId !== 'string' ||
    !uuidPattern.test(itemId) ||
    typeof quantity !== 'number' ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    quantity > 10000000 ||
    Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 0.000001
  ) {
    return null
  }

  return { reservation_item_id: itemId, quantity }
}

function validNotes(value: unknown): value is string | null | undefined {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.length <= 2000)
  )
}

export async function GET(request: NextRequest) {
  try {
    const { response: authorizationResponse } = await getAuthorizedUser()
    if (authorizationResponse) return authorizationResponse

    const page = Number(request.nextUrl.searchParams.get('page') ?? '1')
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) {
      return NextResponse.json(
        { error: 'පිටු අංකය නිවැරදි නොවේ.' },
        { status: 400 }
      )
    }

    const from = (page - 1) * pageSize
    const [
      { data: reservations, count, error: reservationsError },
      { data: jobs, error: jobsError },
      { data: materials, error: materialsError },
    ] = await Promise.all([
      supabaseAdmin
        .from('inventory_reservations')
        .select(
          'id, reservation_code, transaction_id, job_id, status, notes, created_at',
          { count: 'exact' }
        )
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1),
      supabaseAdmin
        .from('jobs')
        .select('id, job_code, title, status')
        .in('status', ['PLANNED', 'IN_PROGRESS', 'ON_HOLD'])
        .order('created_at', { ascending: false })
        .limit(500),
      supabaseAdmin
        .from('products')
        .select('id, sku, name, unit, tracking_method')
        .eq('is_active', true)
        .order('name', { ascending: true })
        .limit(500),
    ])

    if (reservationsError || jobsError || materialsError) {
      console.error(
        'Material reservations GET initial data error:',
        reservationsError ?? jobsError ?? materialsError
      )
      return NextResponse.json(
        { error: 'වෙන්කිරීම් දත්ත පූරණය කළ නොහැක.' },
        { status: 500 }
      )
    }

    const rows = reservations ?? []
    const productRows = materials ?? []
    const reservationJobIds = [
      ...new Set(rows.map((reservation) => reservation.job_id)),
    ]
    const [balancesResult, itemsResult, eventsResult, historyJobsResult] =
      await Promise.all([
        productRows.length
          ? supabaseAdmin
              .from('inventory_balances')
              .select('product_id, quantity')
              .in(
                'product_id',
                productRows.map((product) => product.id)
              )
          : Promise.resolve({ data: [], error: null }),
        rows.length
          ? supabaseAdmin
              .from('inventory_reservation_items')
              .select(
                'id, reservation_id, product_id, inventory_item_id, reserved_quantity, consumed_quantity, released_quantity, remaining_quantity, status, created_at'
              )
              .in(
                'reservation_id',
                rows.map((reservation) => reservation.id)
              )
              .order('created_at', { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        rows.length
          ? supabaseAdmin
              .from('inventory_reservation_events')
              .select(
                'id, reservation_id, reservation_item_id, transaction_id, event_type, quantity, notes, created_at'
              )
              .in(
                'reservation_id',
                rows.map((reservation) => reservation.id)
              )
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        reservationJobIds.length
          ? supabaseAdmin
              .from('jobs')
              .select('id, job_code, title, status')
              .in('id', reservationJobIds)
          : Promise.resolve({ data: [], error: null }),
      ])

    if (
      balancesResult.error ||
      itemsResult.error ||
      eventsResult.error ||
      historyJobsResult.error
    ) {
      console.error(
        'Material reservations GET details error:',
        balancesResult.error ??
          itemsResult.error ??
          eventsResult.error ??
          historyJobsResult.error
      )
      return NextResponse.json(
        { error: 'වෙන්කිරීම් විස්තර පූරණය කළ නොහැක.' },
        { status: 500 }
      )
    }

    const reservationItems = itemsResult.data ?? []
    const itemIds = [
      ...new Set(
        reservationItems
          .map((item) => item.inventory_item_id)
          .filter((id): id is string => Boolean(id))
      ),
    ]
    const transactionIds = [
      ...new Set([
        ...rows.map((reservation) => reservation.transaction_id),
        ...(eventsResult.data ?? []).map((event) => event.transaction_id),
      ]),
    ]
    const [inventoryItemsResult, transactionsResult] = await Promise.all([
      itemIds.length
        ? supabaseAdmin
            .from('inventory_items')
            .select('id, inventory_code, current_length, length_unit')
            .in('id', itemIds)
        : Promise.resolve({ data: [], error: null }),
      transactionIds.length
        ? supabaseAdmin
            .from('inventory_transactions')
            .select('id, transaction_code')
            .in('id', transactionIds)
        : Promise.resolve({ data: [], error: null }),
    ])

    if (inventoryItemsResult.error || transactionsResult.error) {
      console.error(
        'Material reservations GET reference data error:',
        inventoryItemsResult.error ?? transactionsResult.error
      )
      return NextResponse.json(
        { error: 'වෙන්කිරීම් යොමු දත්ත පූරණය කළ නොහැක.' },
        { status: 500 }
      )
    }

    const jobById = new Map(
      [...(jobs ?? []), ...(historyJobsResult.data ?? [])].map((job) => [
        job.id,
        job,
      ])
    )
    const productById = new Map(productRows.map((product) => [product.id, product]))
    const balanceByProduct = new Map(
      (balancesResult.data ?? []).map((balance) => [
        balance.product_id,
        Number(balance.quantity),
      ])
    )
    const inventoryItemById = new Map(
      (inventoryItemsResult.data ?? []).map((item) => [item.id, item])
    )
    const transactionById = new Map(
      (transactionsResult.data ?? []).map((transaction) => [
        transaction.id,
        transaction.transaction_code,
      ])
    )
    const itemsByReservation = new Map<string, typeof reservationItems>()
    for (const item of reservationItems) {
      const current = itemsByReservation.get(item.reservation_id) ?? []
      current.push(item)
      itemsByReservation.set(item.reservation_id, current)
    }
    const eventsByReservation = new Map<string, ReservationEventRow[]>()
    for (const event of eventsResult.data ?? []) {
      const current = eventsByReservation.get(event.reservation_id) ?? []
      current.push(event)
      eventsByReservation.set(event.reservation_id, current)
    }

    return NextResponse.json({
      reservations: rows.map((reservation) => {
        const job = jobById.get(reservation.job_id)
        return {
          ...reservation,
          job_code: job?.job_code ?? 'නොදන්නා වැඩ ඇණවුම',
          job_title: job?.title ?? '',
          transaction_code:
            transactionById.get(reservation.transaction_id) ??
            reservation.reservation_code,
          items: (itemsByReservation.get(reservation.id) ?? []).map((item) => {
            const product = productById.get(item.product_id)
            const inventoryItem = item.inventory_item_id
              ? inventoryItemById.get(item.inventory_item_id)
              : null
            return {
              ...item,
              reserved_quantity: Number(item.reserved_quantity),
              consumed_quantity: Number(item.consumed_quantity),
              released_quantity: Number(item.released_quantity),
              remaining_quantity: Number(item.remaining_quantity),
              product_sku: product?.sku ?? '',
              product_name: product?.name ?? 'නොදන්නා ද්‍රව්‍යය',
              unit: product?.unit ?? '',
              tracking_method: product?.tracking_method ?? 'BULK',
              inventory_code: inventoryItem?.inventory_code ?? null,
              length: inventoryItem?.current_length ?? null,
              length_unit: inventoryItem?.length_unit ?? null,
            }
          }),
          events: (eventsByReservation.get(reservation.id) ?? []).map(
            (event) => ({
              ...event,
              quantity: Number(event.quantity),
              transaction_code:
                transactionById.get(event.transaction_id) ?? '',
            })
          ),
        }
      }),
      jobs: jobs ?? [],
      materials: productRows.map((product) => ({
        ...product,
        current_stock: balanceByProduct.get(product.id) ?? 0,
      })),
      page,
      page_size: pageSize,
      total: count ?? 0,
    })
  } catch (error) {
    console.error('Material reservations GET error:', error)
    return NextResponse.json(
      { error: 'වෙන්කිරීම් පූරණය කිරීමේදී දෝෂයක් ඇති විය.' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) {
      return NextResponse.json(
        { error: 'අවලංගු ඉල්ලීම් මූලාශ්‍රයකි.' },
        { status: 403 }
      )
    }

    const { user, response: authorizationResponse } = await getAuthorizedUser()
    if (authorizationResponse || !user) return authorizationResponse

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { error: 'ඉල්ලීමේ දත්ත JSON ආකාරයෙන් තිබිය යුතුය.' },
        { status: 400 }
      )
    }

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: 'වෙන්කිරීමේ විස්තර නිවැරදි නොවේ.' },
        { status: 400 }
      )
    }

    if (
      typeof body.job_id !== 'string' ||
      !uuidPattern.test(body.job_id) ||
      !validNotes(body.notes) ||
      !Array.isArray(body.lines) ||
      body.lines.length < 1 ||
      body.lines.length > 100
    ) {
      return NextResponse.json(
        { error: 'වැඩ ඇණවුම, සටහන් සහ ද්‍රව්‍ය පේළි නිවැරදිව ඇතුළත් කරන්න.' },
        { status: 400 }
      )
    }

    const lines = body.lines.map(readReservationLine)
    if (lines.some((line) => line === null)) {
      return NextResponse.json(
        { error: 'එක් හෝ කිහිප ද්‍රව්‍ය පේළියක අගයන් නිවැරදි නොවේ.' },
        { status: 400 }
      )
    }

    const { data: reservationId, error } = await supabaseAdmin.rpc(
      'reserve_inventory_for_job',
      {
        p_job_id: body.job_id,
        p_notes: typeof body.notes === 'string' ? body.notes.trim() || null : null,
        p_created_by: user.id,
        p_lines: lines,
      }
    )

    if (error) {
      if (
        ['22023', '22P02', '23503', '23514', '22003', '23505'].includes(
          error.code ?? ''
        )
      ) {
        return NextResponse.json({ error: error.message }, { status: 400 })
      }
      if (error.code === '42501') {
        return NextResponse.json({ error: error.message }, { status: 403 })
      }

      console.error('Material reservations POST database error:', error)
      return NextResponse.json(
        { error: 'ද්‍රව්‍ය වෙන්කිරීම සුරැකිය නොහැක.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      { message: 'ද්‍රව්‍ය වෙන්කිරීම සුරැකිණි.', reservation_id: reservationId },
      { status: 201 }
    )
  } catch (error) {
    console.error('Material reservations POST error:', error)
    return NextResponse.json(
      { error: 'ද්‍රව්‍ය වෙන්කිරීමේදී දෝෂයක් ඇති විය.' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  try {
    if (!sameOrigin(request)) {
      return NextResponse.json(
        { error: 'අවලංගු ඉල්ලීම් මූලාශ්‍රයකි.' },
        { status: 403 }
      )
    }

    const { user, response: authorizationResponse } = await getAuthorizedUser()
    if (authorizationResponse || !user) return authorizationResponse

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { error: 'ඉල්ලීමේ දත්ත JSON ආකාරයෙන් තිබිය යුතුය.' },
        { status: 400 }
      )
    }

    if (
      !isRecord(body) ||
      typeof body.reservation_id !== 'string' ||
      !uuidPattern.test(body.reservation_id) ||
      !validNotes(body.notes) ||
      !Array.isArray(body.lines) ||
      body.lines.length < 1 ||
      body.lines.length > 100
    ) {
      return NextResponse.json(
        { error: 'නිදහස් කිරීමේ විස්තර නිවැරදිව ඇතුළත් කරන්න.' },
        { status: 400 }
      )
    }

    const lines = body.lines.map(readReleaseLine)
    if (
      lines.some((line) => line === null) ||
      new Set(
        (lines as (ReleaseLineInput | null)[])
          .filter((line): line is ReleaseLineInput => line !== null)
          .map((line) => line.reservation_item_id)
      ).size !== lines.length
    ) {
      return NextResponse.json(
        { error: 'නිදහස් කිරීමේ ද්‍රව්‍ය පේළි නිවැරදි නොවේ.' },
        { status: 400 }
      )
    }

    const { data: transactionId, error } = await supabaseAdmin.rpc(
      'release_inventory_reservation',
      {
        p_reservation_id: body.reservation_id,
        p_notes: typeof body.notes === 'string' ? body.notes.trim() || null : null,
        p_created_by: user.id,
        p_lines: lines,
      }
    )

    if (error) {
      if (
        ['22023', '22P02', '23503', '23514', '22003'].includes(error.code ?? '')
      ) {
        return NextResponse.json({ error: error.message }, { status: 400 })
      }
      if (error.code === '42501') {
        return NextResponse.json({ error: error.message }, { status: 403 })
      }

      console.error('Material reservations PATCH database error:', error)
      return NextResponse.json(
        { error: 'වෙන්කිරීම නිදහස් කළ නොහැක.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      message: 'තෝරාගත් වෙන්කිරීම නිදහස් කෙරිණි.',
      transaction_id: transactionId,
    })
  } catch (error) {
    console.error('Material reservations PATCH error:', error)
    return NextResponse.json(
      { error: 'වෙන්කිරීම නිදහස් කිරීමේදී දෝෂයක් ඇති විය.' },
      { status: 500 }
    )
  }
}
