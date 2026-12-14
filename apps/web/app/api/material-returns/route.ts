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
        { error: 'You do not have permission to manage material returns.' },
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
    const { data: transactions, count, error: transactionsError } =
      await supabaseAdmin
        .from('inventory_transactions')
        .select(
          'id, transaction_code, transaction_date, reference_number, job_id, return_of_transaction_id, notes',
          { count: 'exact' }
        )
        .eq('transaction_type', 'RETURN')
        .eq('status', 'POSTED')
        .order('transaction_date', { ascending: false })
        .range(from, from + pageSize - 1)

    if (transactionsError) {
      console.error('Material returns GET transactions error:', transactionsError)
      return NextResponse.json(
        { error: 'Failed to load material return history.' },
        { status: 500 }
      )
    }

    const transactionRows = transactions ?? []
    if (transactionRows.length === 0) {
      return NextResponse.json({
        returns: [],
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
    const issueIds = [
      ...new Set(
        transactionRows
          .map((transaction) => transaction.return_of_transaction_id)
          .filter((id): id is string => Boolean(id))
      ),
    ]
    const { data: items, error: itemsError } = await supabaseAdmin
      .from('inventory_transaction_items')
      .select(
        'transaction_id, product_id, inventory_item_id, movement_type, quantity, length, length_unit, unit_cost'
      )
      .in('transaction_id', transactionIds)

    if (itemsError) {
      console.error('Material returns GET items error:', itemsError)
      return NextResponse.json(
        { error: 'Failed to load material return lines.' },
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
    const [jobsResult, issuesResult, productsResult, inventoryItemsResult] =
      await Promise.all([
        jobIds.length
          ? supabaseAdmin.from('jobs').select('id, job_code, title').in('id', jobIds)
          : Promise.resolve({ data: [], error: null }),
        issueIds.length
          ? supabaseAdmin
              .from('inventory_transactions')
              .select('id, transaction_code')
              .in('id', issueIds)
          : Promise.resolve({ data: [], error: null }),
        productIds.length
          ? supabaseAdmin
              .from('products')
              .select('id, sku, name, unit')
              .in('id', productIds)
          : Promise.resolve({ data: [], error: null }),
        itemIds.length
          ? supabaseAdmin
              .from('inventory_items')
              .select('id, inventory_code')
              .in('id', itemIds)
          : Promise.resolve({ data: [], error: null }),
      ])

    if (
      jobsResult.error ||
      issuesResult.error ||
      productsResult.error ||
      inventoryItemsResult.error
    ) {
      console.error(
        'Material returns GET related data error:',
        jobsResult.error ??
          issuesResult.error ??
          productsResult.error ??
          inventoryItemsResult.error
      )
      return NextResponse.json(
        { error: 'Failed to load material return details.' },
        { status: 500 }
      )
    }

    const jobsById = new Map((jobsResult.data ?? []).map((job) => [job.id, job]))
    const issuesById = new Map(
      (issuesResult.data ?? []).map((issue) => [issue.id, issue])
    )
    const productsById = new Map(
      (productsResult.data ?? []).map((product) => [product.id, product])
    )
    const inventoryCodesById = new Map(
      (inventoryItemsResult.data ?? []).map((item) => [
        item.id,
        item.inventory_code,
      ])
    )
    const itemsByTransaction = new Map<string, typeof items>()

    for (const item of items ?? []) {
      const current = itemsByTransaction.get(item.transaction_id) ?? []
      current.push(item)
      itemsByTransaction.set(item.transaction_id, current)
    }

    return NextResponse.json({
      returns: transactionRows.map((transaction) => ({
        ...transaction,
        issue_code:
          issuesById.get(transaction.return_of_transaction_id ?? '')
            ?.transaction_code ?? 'Unknown issue',
        job_code: jobsById.get(transaction.job_id ?? '')?.job_code ?? 'No job',
        job_title: jobsById.get(transaction.job_id ?? '')?.title ?? '',
        items: (itemsByTransaction.get(transaction.id) ?? []).map((item) => ({
          ...item,
          product_sku: productsById.get(item.product_id)?.sku ?? '',
          product_name:
            productsById.get(item.product_id)?.name ?? 'Unknown material',
          unit: productsById.get(item.product_id)?.unit ?? '',
          inventory_code: item.inventory_item_id
            ? inventoryCodesById.get(item.inventory_item_id) ?? null
            : null,
        })),
      })),
      page,
      page_size: pageSize,
      total: count ?? 0,
    })
  } catch (error) {
    console.error('Material returns GET error:', error)
    return NextResponse.json(
      { error: 'Unable to load material return history.' },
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
        { error: 'Invalid material return details.' },
        { status: 400 }
      )
    }

    const issueTransactionId = body.issue_transaction_id
    const referenceNumber = body.reference_number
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
        { error: 'A return must contain between 1 and 100 lines.' },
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
          { error: 'One or more return lines contain invalid values.' },
          { status: 400 }
        )
      }

      seenIssueItemIds.add(line.issue_item_id)
      lines.push({
        issue_item_id: line.issue_item_id,
        quantity: line.quantity,
      })
    }

    const { data: transactionId, error } = await supabaseAdmin.rpc(
      'post_material_return',
      {
        p_issue_transaction_id: issueTransactionId,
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

      console.error('Material returns POST database error:', error)
      return NextResponse.json(
        { error: 'Failed to post material return.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      {
        message: 'Material return posted and inventory updated.',
        transaction_id: transactionId,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('Material returns POST error:', error)
    return NextResponse.json(
      { error: 'Unable to post material return.' },
      { status: 500 }
    )
  }
}
