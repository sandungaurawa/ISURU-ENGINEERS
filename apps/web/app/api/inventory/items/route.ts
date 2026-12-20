import { connection, NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest) {
  await connection()

  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const productId = searchParams.get('product_id') ?? ''
    const page = Number(searchParams.get('page') ?? '1')
    const requestedPageSize = Number(searchParams.get('page_size') ?? '50')
    const includeInactive = searchParams.get('include_inactive') === 'true'
    const availableOnly = searchParams.get('available_only') === 'true'

    if (!uuidPattern.test(productId)) {
      return NextResponse.json(
        { error: 'A valid material ID is required.' },
        { status: 400 }
      )
    }

    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) {
      return NextResponse.json(
        { error: 'Page number is invalid.' },
        { status: 400 }
      )
    }

    if (![50, 100, 250, 500].includes(requestedPageSize)) {
      return NextResponse.json(
        { error: 'Page size is invalid.' },
        { status: 400 }
      )
    }

    if (includeInactive && !managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to view inactive materials.' },
        { status: 403 }
      )
    }

    const { data: product, error: productError } = await supabaseAdmin
      .from('products')
      .select('id, tracking_method, is_active')
      .eq('id', productId)
      .maybeSingle()

    if (productError) {
      console.error('Inventory items GET material error:', productError)
      return NextResponse.json(
        { error: 'Failed to load material details.' },
        { status: 500 }
      )
    }

    if (!product || (!product.is_active && !includeInactive)) {
      return NextResponse.json(
        { error: 'Material not found.' },
        { status: 404 }
      )
    }

    if (product.tracking_method !== 'INDIVIDUAL') {
      return NextResponse.json(
        { error: 'Piece details are only available for individual-tracked materials.' },
        { status: 400 }
      )
    }

    const from = (page - 1) * requestedPageSize
    let itemsQuery = supabaseAdmin
      .from('inventory_items')
      .select(
        'id, inventory_code, product_id, parent_item_id, item_type, original_length, current_length, length_unit, quantity, status, location, received_at',
        { count: 'exact' }
      )
      .eq('product_id', productId)
      .is('voided_at', null)

    if (availableOnly) itemsQuery = itemsQuery.eq('status', 'AVAILABLE')

    const { data: items, count, error: itemsError } = await itemsQuery
      .order('received_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + requestedPageSize - 1)

    if (itemsError) {
      console.error('Inventory items GET items error:', itemsError)
      return NextResponse.json(
        { error: 'Failed to load individual inventory items.' },
        { status: 500 }
      )
    }

    const parentIds = [
      ...new Set(
        (items ?? [])
          .map((item) => item.parent_item_id)
          .filter((id): id is string => Boolean(id))
      ),
    ]

    const { data: parents, error: parentsError } = parentIds.length
      ? await supabaseAdmin
          .from('inventory_items')
          .select('id, inventory_code')
          .in('id', parentIds)
      : { data: [], error: null }

    if (parentsError) {
      console.error('Inventory items GET parent error:', parentsError)
      return NextResponse.json(
        { error: 'Failed to load offcut parent details.' },
        { status: 500 }
      )
    }

    const parentCodes = new Map(
      (parents ?? []).map((parent) => [parent.id, parent.inventory_code])
    )

    const inventoryItemIds = (items ?? []).map((item) => item.id)
    const { data: activeReservations, error: reservationsError } =
      inventoryItemIds.length
        ? await supabaseAdmin
            .from('inventory_reservation_items')
            .select('id, reservation_id, inventory_item_id')
            .in('inventory_item_id', inventoryItemIds)
            .eq('status', 'ACTIVE')
            .gt('remaining_quantity', 0)
        : { data: [], error: null }

    if (reservationsError) {
      console.error(
        'Inventory items GET reservations error:',
        reservationsError
      )
      return NextResponse.json(
        { error: 'Failed to load individual inventory reservations.' },
        { status: 500 }
      )
    }

    const reservationIds = [
      ...new Set((activeReservations ?? []).map((item) => item.reservation_id)),
    ]
    const { data: reservations, error: reservationHeadersError } =
      reservationIds.length
        ? await supabaseAdmin
            .from('inventory_reservations')
            .select('id, reservation_code, job_id')
            .in('id', reservationIds)
            .eq('status', 'ACTIVE')
        : { data: [], error: null }

    if (reservationHeadersError) {
      console.error(
        'Inventory items GET reservation headers error:',
        reservationHeadersError
      )
      return NextResponse.json(
        { error: 'Failed to load reservation details.' },
        { status: 500 }
      )
    }

    const reservationsById = new Map(
      (reservations ?? []).map((reservation) => [reservation.id, reservation])
    )
    const reservedItemsById = new Map(
      (activeReservations ?? [])
        .map((item) => {
          const reservation = reservationsById.get(item.reservation_id)
          return reservation
            ? [
                item.inventory_item_id,
                {
                  job_id: reservation.job_id,
                  reservation_code: reservation.reservation_code,
                },
              ] as const
            : null
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    )

    const sources = new Map<string,{source:string;opening_piece:boolean}>()
    if (items?.length && searchParams.get('sources')==='true' && managerRoles.includes(user.role)){
      const {data,error}=await supabaseAdmin.rpc('stock_sources',{p_ids:items.map(item=>item.id)})
      if(error && error.code!=='PGRST202')return NextResponse.json({error:'Unable to trace receipts.'},{status:500})
      for(const row of data??[])sources.set(row.piece_id,row)
    }
    return NextResponse.json({
      items: (items ?? []).map((item) => ({
        ...item,
        source:sources.get(item.id)?.source,
        reserved:reservedItemsById.has(item.id),
        item_type:sources.get(item.id)?.opening_piece?'OFFCUT':item.item_type,
        parent_inventory_code: item.parent_item_id
          ? parentCodes.get(item.parent_item_id) ?? null
          : null,
        ...(managerRoles.includes(user.role)
          ? {
              reserved_job_id:
                reservedItemsById.get(item.id)?.job_id ?? null,
              reservation_code:
                reservedItemsById.get(item.id)?.reservation_code ?? null,
            }
          : {}),
      })),
      page,
      page_size: requestedPageSize,
      total: count ?? 0,
    })
  } catch (error) {
    console.error('Inventory items GET error:', error)
    return NextResponse.json(
      { error: 'Unable to load individual inventory items.' },
      { status: 500 }
    )
  }
}
