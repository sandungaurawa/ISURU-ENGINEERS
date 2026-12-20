import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const pageSize = 50

type IssueLineInput = {
  product_id: string
  quantity?: number
  inventory_item_ids?: string[]
  notes?: string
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
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    }
  }

  if (!managerRoles.includes(user.role)) {
    return {
      user: null,
      response: NextResponse.json(
        { error: 'You do not have permission to issue materials.' },
        { status: 403 }
      ),
    }
  }

  return { user, response: null }
}

function readIssueLine(value: unknown): IssueLineInput | null {
  if (!isRecord(value)) return null

  const productId = value.product_id
  const hasQuantity = 'quantity' in value
  const hasItemIds = 'inventory_item_ids' in value
  const quantity = value.quantity
  const rawItemIds = value.inventory_item_ids
  const notes = value.notes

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
      quantity > 10000000)
  ) {
    return null
  }

  if (
    hasItemIds &&
    (!Array.isArray(rawItemIds) ||
      rawItemIds.length < 1 ||
      rawItemIds.length > 500 ||
      !rawItemIds.every(
        (id) => typeof id === 'string' && uuidPattern.test(id)
      ) ||
      new Set(rawItemIds).size !== rawItemIds.length)
  ) {
    return null
  }

  if (
    notes !== undefined &&
    notes !== null &&
    (typeof notes !== 'string' || notes.length > 500)
  ) {
    return null
  }

  return {
    product_id: productId,
    ...(typeof quantity === 'number' ? { quantity } : {}),
    ...(Array.isArray(rawItemIds)
      ? { inventory_item_ids: rawItemIds as string[] }
      : {}),
    ...(typeof notes === 'string' ? { notes: notes.trim() } : {}),
  }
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
    const { data: transactions, count, error: transactionsError } =
      await supabaseAdmin
        .from('inventory_transactions')
        .select(
          'id, transaction_code, transaction_date, reference_number, job_id, notes',
          { count: 'exact' }
        )
        .eq('transaction_type', 'ISSUE')
        .eq('status', 'POSTED')
        .order('transaction_date', { ascending: false })
        .range(from, from + pageSize - 1)

    if (transactionsError) {
      console.error('Material issues GET transactions error:', transactionsError)
      return NextResponse.json(
        { error: 'Failed to load material issue history.' },
        { status: 500 }
      )
    }

    const transactionRows = transactions ?? []
    if (transactionRows.length === 0) {
      return NextResponse.json({
        issues: [],
        page,
        page_size: pageSize,
        total: count ?? 0,
      })
    }

    const transactionIds = transactionRows.map((transaction) => transaction.id)
    const jobIds = [
      ...new Set(
        transactionRows
          .map((transaction) => transaction.job_id)
          .filter((id): id is string => Boolean(id))
      ),
    ]
    const { data: items, error: itemsError } = await supabaseAdmin
      .from('inventory_transaction_items')
      .select(
        'id, transaction_id, product_id, inventory_item_id, movement_type, quantity, length, length_unit, unit_cost'
      )
      .in('transaction_id', transactionIds)

    if (itemsError) {
      console.error('Material issues GET items error:', itemsError)
      return NextResponse.json(
        { error: 'Failed to load material issue lines.' },
        { status: 500 }
      )
    }

    const productIds = [...new Set((items ?? []).map((item) => item.product_id))]
    const itemIds = [
      ...new Set(
        (items ?? [])
          .map((item) => item.inventory_item_id)
          .filter((id): id is string => Boolean(id))
      ),
    ]
    const issueItemIds = (items ?? []).map((item) => item.id)
    const [
      jobsResult,
      productsResult,
      inventoryItemsResult,
      returnsResult,
      usageResult,
    ] =
      await Promise.all([
        jobIds.length
          ? supabaseAdmin
              .from('jobs')
              .select('id, job_code, title')
              .in('id', jobIds)
          : Promise.resolve({ data: [], error: null }),
        productIds.length
          ? supabaseAdmin
              .from('products')
              .select('id, sku, name, unit, tracking_method')
              .in('id', productIds)
          : Promise.resolve({ data: [], error: null }),
        itemIds.length
          ? supabaseAdmin
              .from('inventory_items')
              .select('id, inventory_code, status')
              .in('id', itemIds)
          : Promise.resolve({ data: [], error: null }),
        issueItemIds.length
          ? supabaseAdmin
              .from('inventory_transaction_items')
              .select('return_of_transaction_item_id, quantity')
              .in('return_of_transaction_item_id', issueItemIds)
          : Promise.resolve({ data: [], error: null }),
        issueItemIds.length
          ? supabaseAdmin
              .from('material_usage_items')
              .select('issue_item_id, quantity')
              .in('issue_item_id', issueItemIds)
          : Promise.resolve({ data: [], error: null }),
      ])

    if (
      jobsResult.error ||
      productsResult.error ||
      inventoryItemsResult.error ||
      returnsResult.error ||
      usageResult.error
    ) {
      console.error(
        'Material issues GET related data error:',
        jobsResult.error ??
          productsResult.error ??
          inventoryItemsResult.error ??
          returnsResult.error ??
          usageResult.error
      )
      return NextResponse.json(
        { error: 'Failed to load material issue details.' },
        { status: 500 }
      )
    }

    const jobsById = new Map(
      (jobsResult.data ?? []).map((job) => [job.id, job])
    )
    const productsById = new Map(
      (productsResult.data ?? []).map((product) => [product.id, product])
    )
    const inventoryCodesById = new Map(
      (inventoryItemsResult.data ?? []).map((item) => [
        item.id,
        { inventory_code: item.inventory_code, status: item.status },
      ])
    )
    const returnedQuantityByIssueItemId = new Map<string, number>()

    for (const returnItem of returnsResult.data ?? []) {
      const issueItemId = returnItem.return_of_transaction_item_id
      if (!issueItemId) continue
      returnedQuantityByIssueItemId.set(
        issueItemId,
        (returnedQuantityByIssueItemId.get(issueItemId) ?? 0) +
          Number(returnItem.quantity)
      )
    }
    const consumedQuantityByIssueItemId = new Map<string, number>()

    for (const usageItem of usageResult.data ?? []) {
      consumedQuantityByIssueItemId.set(
        usageItem.issue_item_id,
        (consumedQuantityByIssueItemId.get(usageItem.issue_item_id) ?? 0) +
          Number(usageItem.quantity)
      )
    }

    // A cut consumes the original piece without creating a usage line.
    // A previously returned piece may have been cut on a later issue.
    for (const item of items ?? []) {
      if (item.inventory_item_id &&
          inventoryCodesById.get(item.inventory_item_id)?.status === 'CONSUMED' &&
          !returnedQuantityByIssueItemId.get(item.id)) {
        consumedQuantityByIssueItemId.set(item.id, Number(item.quantity))
      }
    }

    const itemsByTransaction = new Map<string, typeof items>()

    for (const item of items ?? []) {
      const current = itemsByTransaction.get(item.transaction_id) ?? []
      current.push(item)
      itemsByTransaction.set(item.transaction_id, current)
    }

    return NextResponse.json({
      issues: transactionRows.map((transaction) => ({
        ...transaction,
        job_code: jobsById.get(transaction.job_id ?? '')?.job_code ?? 'Unknown job',
        job_title: jobsById.get(transaction.job_id ?? '')?.title ?? '',
        items: (itemsByTransaction.get(transaction.id) ?? []).map((item) => ({
          ...item,
          returned_quantity:
            returnedQuantityByIssueItemId.get(item.id) ?? 0,
          consumed_quantity:
            consumedQuantityByIssueItemId.get(item.id) ?? 0,
          outstanding_quantity: Math.max(
            0,
            Number(item.quantity) -
              (returnedQuantityByIssueItemId.get(item.id) ?? 0) -
              (consumedQuantityByIssueItemId.get(item.id) ?? 0)
          ),
          product_sku: productsById.get(item.product_id)?.sku ?? '',
          product_name:
            productsById.get(item.product_id)?.name ?? 'Unknown material',
          unit: productsById.get(item.product_id)?.unit ?? '',
          tracking_method:
            productsById.get(item.product_id)?.tracking_method ?? 'BULK',
          inventory_code: item.inventory_item_id
            ? inventoryCodesById.get(item.inventory_item_id)?.inventory_code ??
              null
            : null,
          inventory_status: item.inventory_item_id
            ? inventoryCodesById.get(item.inventory_item_id)?.status ?? null
            : null,
        })),
      })),
      page,
      page_size: pageSize,
      total: count ?? 0,
    })
  } catch (error) {
    console.error('Material issues GET error:', error)
    return NextResponse.json(
      { error: 'Unable to load material issue history.' },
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
        { error: 'Invalid material issue details.' },
        { status: 400 }
      )
    }

    const jobId = body.job_id
    const referenceNumber = body.reference_number
    const notes = body.notes
    const rawLines = body.lines

    if (typeof jobId !== 'string' || !uuidPattern.test(jobId)) {
      return NextResponse.json(
        { error: 'Select a valid workshop job.' },
        { status: 400 }
      )
    }

    if (
      referenceNumber !== undefined &&
      referenceNumber !== null &&
      (typeof referenceNumber !== 'string' ||
        referenceNumber.trim().length > 100)
    ) {
      return NextResponse.json(
        { error: 'Reference number must be 100 characters or fewer.' },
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
        { error: 'An issue must contain between 1 and 100 material lines.' },
        { status: 400 }
      )
    }

    const lines = rawLines.map(readIssueLine)
    if (lines.some((line) => line === null)) {
      return NextResponse.json(
        { error: 'One or more issue lines contain invalid values.' },
        { status: 400 }
      )
    }

    const { data: transactionId, error } = await supabaseAdmin.rpc(
      'post_material_issue',
      {
        p_job_id: jobId,
        p_reference_number:
          typeof referenceNumber === 'string'
            ? referenceNumber.trim()
            : null,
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

      console.error('Material issues POST database error:', error)
      return NextResponse.json(
        { error: 'Failed to post material issue.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      {
        message: 'Material issue posted and inventory updated.',
        transaction_id: transactionId,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('Material issues POST error:', error)
    return NextResponse.json(
      { error: 'Unable to post material issue.' },
      { status: 500 }
    )
  }
}
