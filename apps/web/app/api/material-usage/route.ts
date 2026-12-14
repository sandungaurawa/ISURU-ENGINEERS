import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const pageSize = 50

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

  if (!managerRoles.includes(user.role)) {
    return {
      user: null,
      response: NextResponse.json(
        { error: 'You do not have permission to record material usage.' },
        { status: 403 }
      ),
    }
  }

  return { user, response: null }
}

export async function GET(request: NextRequest) {
  try {
    const { response: authorizationResponse } = await getAuthorizedUser()
    if (authorizationResponse) return authorizationResponse

    const page = Number(request.nextUrl.searchParams.get('page') ?? '1')
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) {
      return NextResponse.json(
        { error: 'Page number is invalid.' },
        { status: 400 }
      )
    }

    const from = (page - 1) * pageSize
    const { data: records, count, error: recordsError } = await supabaseAdmin
      .from('material_usage_records')
      .select(
        'id, usage_code, issue_transaction_id, job_id, usage_date, notes, created_at',
        { count: 'exact' }
      )
      .order('usage_date', { ascending: false })
      .range(from, from + pageSize - 1)

    if (recordsError) {
      console.error('Material usage GET records error:', recordsError)
      return NextResponse.json(
        { error: 'Failed to load material usage history.' },
        { status: 500 }
      )
    }

    const recordRows = records ?? []
    if (recordRows.length === 0) {
      return NextResponse.json({
        usage: [],
        page,
        page_size: pageSize,
        total: count ?? 0,
      })
    }

    const recordIds = recordRows.map((record) => record.id)
    const issueIds = [...new Set(recordRows.map((record) => record.issue_transaction_id))]
    const jobIds = [...new Set(recordRows.map((record) => record.job_id))]
    const { data: items, error: itemsError } = await supabaseAdmin
      .from('material_usage_items')
      .select(
        'id, usage_record_id, issue_item_id, inventory_item_id, product_id, quantity, unit_cost, total_cost'
      )
      .in('usage_record_id', recordIds)

    if (itemsError) {
      console.error('Material usage GET items error:', itemsError)
      return NextResponse.json(
        { error: 'Failed to load material usage lines.' },
        { status: 500 }
      )
    }

    const productIds = [...new Set((items ?? []).map((item) => item.product_id))]
    const inventoryItemIds = [
      ...new Set(
        (items ?? [])
          .map((item) => item.inventory_item_id)
          .filter((id): id is string => Boolean(id))
      ),
    ]
    const [issuesResult, jobsResult, productsResult, inventoryItemsResult] =
      await Promise.all([
        supabaseAdmin
          .from('inventory_transactions')
          .select('id, transaction_code')
          .in('id', issueIds),
        supabaseAdmin.from('jobs').select('id, job_code, title').in('id', jobIds),
        productIds.length
          ? supabaseAdmin
              .from('products')
              .select('id, sku, name, unit')
              .in('id', productIds)
          : Promise.resolve({ data: [], error: null }),
        inventoryItemIds.length
          ? supabaseAdmin
              .from('inventory_items')
              .select('id, inventory_code, current_length, length_unit')
              .in('id', inventoryItemIds)
          : Promise.resolve({ data: [], error: null }),
      ])

    if (
      issuesResult.error ||
      jobsResult.error ||
      productsResult.error ||
      inventoryItemsResult.error
    ) {
      console.error(
        'Material usage GET related data error:',
        issuesResult.error ??
          jobsResult.error ??
          productsResult.error ??
          inventoryItemsResult.error
      )
      return NextResponse.json(
        { error: 'Failed to load material usage details.' },
        { status: 500 }
      )
    }

    const issuesById = new Map(
      (issuesResult.data ?? []).map((issue) => [issue.id, issue])
    )
    const jobsById = new Map((jobsResult.data ?? []).map((job) => [job.id, job]))
    const productsById = new Map(
      (productsResult.data ?? []).map((product) => [product.id, product])
    )
    const inventoryItemsById = new Map(
      (inventoryItemsResult.data ?? []).map((item) => [item.id, item])
    )
    const itemsByRecordId = new Map<string, typeof items>()

    for (const item of items ?? []) {
      const current = itemsByRecordId.get(item.usage_record_id) ?? []
      current.push(item)
      itemsByRecordId.set(item.usage_record_id, current)
    }

    return NextResponse.json({
      usage: recordRows.map((record) => ({
        ...record,
        issue_code:
          issuesById.get(record.issue_transaction_id)?.transaction_code ??
          'Unknown issue',
        job_code: jobsById.get(record.job_id)?.job_code ?? 'Unknown job',
        job_title: jobsById.get(record.job_id)?.title ?? '',
        items: (itemsByRecordId.get(record.id) ?? []).map((item) => {
          const inventoryItem = item.inventory_item_id
            ? inventoryItemsById.get(item.inventory_item_id)
            : null
          return {
            ...item,
            quantity: Number(item.quantity),
            unit_cost: Number(item.unit_cost),
            total_cost: Number(item.total_cost),
            product_sku: productsById.get(item.product_id)?.sku ?? '',
            product_name:
              productsById.get(item.product_id)?.name ?? 'Unknown material',
            unit: productsById.get(item.product_id)?.unit ?? '',
            inventory_code: inventoryItem?.inventory_code ?? null,
            length: inventoryItem?.current_length ?? null,
            length_unit: inventoryItem?.length_unit ?? null,
          }
        }),
      })),
      page,
      page_size: pageSize,
      total: count ?? 0,
    })
  } catch (error) {
    console.error('Material usage GET error:', error)
    return NextResponse.json(
      { error: 'Unable to load material usage history.' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) {
      return NextResponse.json(
        { error: 'Invalid request origin.' },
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
        { error: 'Request body must be valid JSON.' },
        { status: 400 }
      )
    }

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: 'Invalid material usage details.' },
        { status: 400 }
      )
    }

    const issueTransactionId = body.issue_transaction_id
    const notes = body.notes
    const rawLines = body.lines

    if (
      typeof issueTransactionId !== 'string' ||
      !uuidPattern.test(issueTransactionId)
    ) {
      return NextResponse.json(
        { error: 'Select a valid original material issue.' },
        { status: 400 }
      )
    }

    if (
      notes !== undefined &&
      notes !== null &&
      (typeof notes !== 'string' || notes.length > 2000)
    ) {
      return NextResponse.json(
        { error: 'Notes must be 2000 characters or fewer.' },
        { status: 400 }
      )
    }

    if (!Array.isArray(rawLines) || rawLines.length < 1 || rawLines.length > 100) {
      return NextResponse.json(
        { error: 'A usage record must contain between 1 and 100 lines.' },
        { status: 400 }
      )
    }

    const lines: { issue_item_id: string; quantity: number }[] = []
    const seenIssueItemIds = new Set<string>()

    for (const line of rawLines) {
      if (
        !isRecord(line) ||
        typeof line.issue_item_id !== 'string' ||
        !uuidPattern.test(line.issue_item_id) ||
        typeof line.quantity !== 'number' ||
        !Number.isFinite(line.quantity) ||
        line.quantity <= 0 ||
        line.quantity > 10000000 ||
        seenIssueItemIds.has(line.issue_item_id)
      ) {
        return NextResponse.json(
          { error: 'One or more usage lines contain invalid values.' },
          { status: 400 }
        )
      }

      seenIssueItemIds.add(line.issue_item_id)
      lines.push({
        issue_item_id: line.issue_item_id,
        quantity: line.quantity,
      })
    }

    const { data: usageRecordId, error } = await supabaseAdmin.rpc(
      'post_material_usage',
      {
        p_issue_transaction_id: issueTransactionId,
        p_notes: typeof notes === 'string' ? notes.trim() : null,
        p_created_by: user.id,
        p_lines: lines,
      }
    )

    if (error) {
      if (['22023', '22P02', '23503', '23514'].includes(error.code ?? '')) {
        return NextResponse.json({ error: error.message }, { status: 400 })
      }
      if (error.code === '42501') {
        return NextResponse.json({ error: error.message }, { status: 403 })
      }

      console.error('Material usage POST database error:', error)
      return NextResponse.json(
        { error: 'Failed to record material usage.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      {
        message: 'Material usage recorded.',
        usage_record_id: usageRecordId,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('Material usage POST error:', error)
    return NextResponse.json(
      { error: 'Unable to record material usage.' },
      { status: 500 }
    )
  }
}
