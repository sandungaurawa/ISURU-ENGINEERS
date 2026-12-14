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
        { error: 'You do not have permission to manage material cutting.' },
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
    const { data: batches, count, error: batchesError } = await supabaseAdmin
      .from('inventory_cut_batches')
      .select(
        'id, transaction_id, source_inventory_item_id, resulting_offcut_item_id, job_id, source_length, consumed_length, remaining_length, length_unit, source_unit_cost, notes, created_at',
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1)

    if (batchesError) {
      console.error('Material cuts GET batches error:', batchesError)
      return NextResponse.json(
        { error: 'Failed to load material cutting history.' },
        { status: 500 }
      )
    }

    const batchRows = batches ?? []
    if (batchRows.length === 0) {
      return NextResponse.json({
        cuts: [],
        page,
        page_size: pageSize,
        total: count ?? 0,
      })
    }

    const batchIds = batchRows.map((batch) => batch.id)
    const transactionIds = [...new Set(batchRows.map((batch) => batch.transaction_id))]
    const itemIds = [
      ...new Set(
        batchRows.flatMap((batch) =>
          [batch.source_inventory_item_id, batch.resulting_offcut_item_id].filter(
            (id): id is string => Boolean(id)
          )
        )
      ),
    ]
    const jobIds = [...new Set(batchRows.map((batch) => batch.job_id))]
    const { data: details, error: detailsError } = await supabaseAdmin
      .from('inventory_cut_details')
      .select('id, batch_id, sequence_number, cut_length, line_cost')
      .in('batch_id', batchIds)
      .order('sequence_number', { ascending: true })

    if (detailsError) {
      console.error('Material cuts GET details error:', detailsError)
      return NextResponse.json(
        { error: 'Failed to load material cut lengths.' },
        { status: 500 }
      )
    }

    const [transactionsResult, itemsResult, jobsResult] = await Promise.all([
      supabaseAdmin
        .from('inventory_transactions')
        .select('id, transaction_code, reference_number')
        .in('id', transactionIds),
      supabaseAdmin
        .from('inventory_items')
        .select('id, inventory_code, product_id')
        .in('id', itemIds),
      supabaseAdmin
        .from('jobs')
        .select('id, job_code, title')
        .in('id', jobIds),
    ])

    if (transactionsResult.error || itemsResult.error || jobsResult.error) {
      console.error(
        'Material cuts GET related data error:',
        transactionsResult.error ?? itemsResult.error ?? jobsResult.error
      )
      return NextResponse.json(
        { error: 'Failed to load material cut details.' },
        { status: 500 }
      )
    }

    const productIds = [
      ...new Set((itemsResult.data ?? []).map((item) => item.product_id)),
    ]
    const { data: products, error: productsError } = productIds.length
      ? await supabaseAdmin
          .from('products')
          .select('id, sku, name')
          .in('id', productIds)
      : { data: [], error: null }

    if (productsError) {
      console.error('Material cuts GET materials error:', productsError)
      return NextResponse.json(
        { error: 'Failed to load material cut materials.' },
        { status: 500 }
      )
    }

    const transactionsById = new Map(
      (transactionsResult.data ?? []).map((transaction) => [
        transaction.id,
        transaction,
      ])
    )
    const itemsById = new Map(
      (itemsResult.data ?? []).map((item) => [item.id, item])
    )
    const jobsById = new Map((jobsResult.data ?? []).map((job) => [job.id, job]))
    const productsById = new Map(
      (products ?? []).map((product) => [product.id, product])
    )
    const detailsByBatchId = new Map<string, typeof details>()

    for (const detail of details ?? []) {
      const current = detailsByBatchId.get(detail.batch_id) ?? []
      current.push(detail)
      detailsByBatchId.set(detail.batch_id, current)
    }

    return NextResponse.json({
      cuts: batchRows.map((batch) => {
        const source = itemsById.get(batch.source_inventory_item_id)
        const product = source ? productsById.get(source.product_id) : null
        return {
          ...batch,
          transaction_code:
            transactionsById.get(batch.transaction_id)?.transaction_code ??
            'Unknown transaction',
          issue_reference:
            transactionsById.get(batch.transaction_id)?.reference_number ?? '',
          job_code: jobsById.get(batch.job_id)?.job_code ?? 'Unknown job',
          job_title: jobsById.get(batch.job_id)?.title ?? '',
          source_inventory_code: source?.inventory_code ?? 'Unknown piece',
          offcut_inventory_code: batch.resulting_offcut_item_id
            ? itemsById.get(batch.resulting_offcut_item_id)?.inventory_code ??
              null
            : null,
          product_sku: product?.sku ?? '',
          product_name: product?.name ?? 'Unknown material',
          cut_lengths: (detailsByBatchId.get(batch.id) ?? []).map((detail) => ({
            ...detail,
            cut_length: Number(detail.cut_length),
            line_cost: Number(detail.line_cost),
          })),
        }
      }),
      page,
      page_size: pageSize,
      total: count ?? 0,
    })
  } catch (error) {
    console.error('Material cuts GET error:', error)
    return NextResponse.json(
      { error: 'Unable to load material cutting history.' },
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
        { error: 'Invalid material cut details.' },
        { status: 400 }
      )
    }

    const issueTransactionId = body.issue_transaction_id
    const sourceItemId = body.source_inventory_item_id
    const rawCutLengths = body.cut_lengths
    const notes = body.notes

    if (
      typeof issueTransactionId !== 'string' ||
      !uuidPattern.test(issueTransactionId) ||
      typeof sourceItemId !== 'string' ||
      !uuidPattern.test(sourceItemId)
    ) {
      return NextResponse.json(
        { error: 'Select a valid posted issue and inventory piece.' },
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

    if (
      !Array.isArray(rawCutLengths) ||
      rawCutLengths.length < 1 ||
      rawCutLengths.length > 100 ||
      !rawCutLengths.every(
        (length) =>
          typeof length === 'number' &&
          Number.isFinite(length) &&
          length > 0 &&
          length <= 10000000
      )
    ) {
      return NextResponse.json(
        { error: 'Enter between 1 and 100 valid cut lengths.' },
        { status: 400 }
      )
    }

    const { data: transactionId, error } = await supabaseAdmin.rpc(
      'post_material_cut',
      {
        p_issue_transaction_id: issueTransactionId,
        p_source_inventory_item_id: sourceItemId,
        p_cut_lengths: rawCutLengths,
        p_notes: typeof notes === 'string' ? notes.trim() : null,
        p_created_by: user.id,
      }
    )

    if (error) {
      if (['22023', '22P02', '23503', '23514'].includes(error.code ?? '')) {
        return NextResponse.json({ error: error.message }, { status: 400 })
      }
      if (error.code === '42501') {
        return NextResponse.json({ error: error.message }, { status: 403 })
      }

      console.error('Material cuts POST database error:', error)
      return NextResponse.json(
        { error: 'Failed to post material cut.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      {
        message: 'Material cut posted and reusable offcut recorded.',
        transaction_id: transactionId,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('Material cuts POST error:', error)
    return NextResponse.json(
      { error: 'Unable to post material cut.' },
      { status: 500 }
    )
  }
}
