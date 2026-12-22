import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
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
        { error: 'You do not have permission to manage scrap.' },
        { status: 403 },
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
      return NextResponse.json({ error: 'Page number is invalid.' }, { status: 400 })
    }

    const from = (page - 1) * pageSize
    const [
      { data: scraps, count, error: scrapsError },
      { data: materials, error: materialsError },
    ] = await Promise.all([
      supabaseAdmin
        .from('material_scrap')
        .select(
          'id, scrap_code, product_id, inventory_item_id, source_issue_item_id, transaction_id, weight_kg, sold_weight_kg, status, cost_per_kg, selling_price_per_kg, total_selling_value, sold_at, notes, created_by, created_at, updated_at',
          { count: 'exact' },
        )
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1),
      supabaseAdmin
        .from('products')
        .select('id, sku, name, unit, tracking_method, cost_price')
        .eq('is_active', true)
        .order('name', { ascending: true }),
    ])

    if (scrapsError || materialsError) {
      console.error('Material scrap GET initial data error:', scrapsError ?? materialsError)
      return NextResponse.json(
        { error: 'Failed to load scrap records and materials.' },
        { status: 500 },
      )
    }

    const scrapRows = scraps ?? []
    if (scrapRows.length === 0) {
      return NextResponse.json({
        scraps: [],
        materials: materials ?? [],
        page,
        page_size: pageSize,
        total: count ?? 0,
      })
    }

    const scrapIds = scrapRows.map((scrap) => scrap.id)
    const existingIds = scrapRows.filter((row) => !row.product_id).map((row) => row.id)
    const labels = existingIds.length
      ? await supabaseAdmin.from('material_scrap').select('id,workshop_label').in('id', existingIds)
      : null
    if (labels?.error)
      return NextResponse.json({ error: 'Cannot load workshop scrap labels.' }, { status: 500 })
    const names = new Map(labels?.data?.map((row) => [row.id, row.workshop_label]))
    const productIds = [...new Set(scrapRows.map((scrap) => scrap.product_id).filter(Boolean))]
    const inventoryItemIds = [
      ...new Set(
        scrapRows.map((scrap) => scrap.inventory_item_id).filter((id): id is string => Boolean(id)),
      ),
    ]
    const issueItemIds = [
      ...new Set(
        scrapRows
          .map((scrap) => scrap.source_issue_item_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ]
    const transactionIds = [
      ...new Set(
        scrapRows.map((scrap) => scrap.transaction_id).filter((id): id is string => Boolean(id)),
      ),
    ]
    const { data: sales, error: salesError } = await supabaseAdmin
      .from('material_scrap_sales')
      .select(
        'id, sale_code, scrap_id, transaction_id, weight_kg, selling_price_per_kg, total_value, buyer_name, reference_number, notes, sold_by, sold_at',
      )
      .in('scrap_id', scrapIds)
      .order('sold_at', { ascending: false })

    if (salesError) {
      console.error('Material scrap GET sales error:', salesError)
      return NextResponse.json({ error: 'Failed to load scrap sales history.' }, { status: 500 })
    }

    const { data: issueItems, error: issueItemsError } = issueItemIds.length
      ? await supabaseAdmin
          .from('inventory_transaction_items')
          .select('id, transaction_id')
          .in('id', issueItemIds)
      : { data: [], error: null }

    if (issueItemsError) {
      console.error('Material scrap GET issue lines error:', issueItemsError)
      return NextResponse.json(
        { error: 'Failed to load scrap source issue details.' },
        { status: 500 },
      )
    }

    const sourceIssueTransactionIds = [
      ...new Set((issueItems ?? []).map((item) => item.transaction_id)),
    ]
    const allTransactionIds = [
      ...new Set([
        ...transactionIds,
        ...(sales ?? []).map((sale) => sale.transaction_id),
        ...sourceIssueTransactionIds,
      ]),
    ]
    const [transactionsResult, productsResult, inventoryItemsResult] = await Promise.all([
      allTransactionIds.length
        ? supabaseAdmin
            .from('inventory_transactions')
            .select('id, transaction_code, job_id')
            .in('id', allTransactionIds)
        : Promise.resolve({ data: [], error: null }),
      productIds.length
        ? supabaseAdmin
            .from('products')
            .select('id, sku, name, unit, tracking_method')
            .in('id', productIds)
        : Promise.resolve({ data: [], error: null }),
      inventoryItemIds.length
        ? supabaseAdmin
            .from('inventory_items')
            .select('id, inventory_code, status')
            .in('id', inventoryItemIds)
        : Promise.resolve({ data: [], error: null }),
    ])

    if (transactionsResult.error || productsResult.error || inventoryItemsResult.error) {
      console.error(
        'Material scrap GET related data error:',
        transactionsResult.error ?? productsResult.error ?? inventoryItemsResult.error,
      )
      return NextResponse.json({ error: 'Failed to load scrap details.' }, { status: 500 })
    }

    const jobIds = [
      ...new Set(
        (transactionsResult.data ?? [])
          .map((transaction) => transaction.job_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ]
    const { data: jobs, error: jobsError } = jobIds.length
      ? await supabaseAdmin.from('jobs').select('id, job_code, title').in('id', jobIds)
      : { data: [], error: null }

    if (jobsError) {
      console.error('Material scrap GET jobs error:', jobsError)
      return NextResponse.json({ error: 'Failed to load scrap job details.' }, { status: 500 })
    }

    const transactionsById = new Map(
      (transactionsResult.data ?? []).map((transaction) => [transaction.id, transaction]),
    )
    const productsById = new Map(
      (productsResult.data ?? []).map((product) => [product.id, product]),
    )
    const inventoryItemsById = new Map(
      (inventoryItemsResult.data ?? []).map((item) => [item.id, item]),
    )
    const issueItemsById = new Map((issueItems ?? []).map((item) => [item.id, item]))
    const jobsById = new Map((jobs ?? []).map((job) => [job.id, job]))
    const salesByScrapId = new Map<string, typeof sales>()

    for (const sale of sales ?? []) {
      const current = salesByScrapId.get(sale.scrap_id) ?? []
      current.push(sale)
      salesByScrapId.set(sale.scrap_id, current)
    }

    return NextResponse.json({
      scraps: scrapRows.map((scrap) => {
        const transaction = scrap.transaction_id ? transactionsById.get(scrap.transaction_id) : null
        const issueItem = scrap.source_issue_item_id
          ? issueItemsById.get(scrap.source_issue_item_id)
          : null
        const issueTransaction = issueItem ? transactionsById.get(issueItem.transaction_id) : null
        const job = transaction?.job_id ? jobsById.get(transaction.job_id) : null

        return {
          ...scrap,
          weight_kg: Number(scrap.weight_kg),
          sold_weight_kg: Number(scrap.sold_weight_kg),
          cost_per_kg: Number(scrap.cost_per_kg),
          selling_price_per_kg:
            scrap.selling_price_per_kg === null ? null : Number(scrap.selling_price_per_kg),
          total_selling_value: Number(scrap.total_selling_value ?? 0),
          transaction_code: transaction?.transaction_code ?? 'No transaction',
          job_code: job?.job_code ?? '',
          job_title: job?.title ?? '',
          source_issue_code: issueTransaction?.transaction_code ?? null,
          inventory_code: scrap.inventory_item_id
            ? (inventoryItemsById.get(scrap.inventory_item_id)?.inventory_code ?? null)
            : null,
          source_inventory_status: scrap.inventory_item_id
            ? (inventoryItemsById.get(scrap.inventory_item_id)?.status ?? null)
            : null,
          product_sku: !scrap.product_id
            ? 'Existing scrap'
            : (productsById.get(scrap.product_id)?.sku ?? ''),
          product_name:
            names.get(scrap.id) ?? productsById.get(scrap.product_id)?.name ?? 'Unknown material',
          unit: productsById.get(scrap.product_id)?.unit ?? '',
          sales: (salesByScrapId.get(scrap.id) ?? []).map((sale) => ({
            ...sale,
            weight_kg: Number(sale.weight_kg),
            selling_price_per_kg: Number(sale.selling_price_per_kg),
            total_value: Number(sale.total_value),
          })),
        }
      }),
      materials: materials ?? [],
      page,
      page_size: pageSize,
      total: count ?? 0,
    })
  } catch (error) {
    console.error('Material scrap GET error:', error)
    return NextResponse.json({ error: 'Unable to load scrap records.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) {
      return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
    }

    const { user, response: authorizationResponse } = await getAuthorizedUser()
    if (authorizationResponse || !user) return authorizationResponse

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
    }

    if (!isRecord(body)) {
      return NextResponse.json({ error: 'Invalid scrap details.' }, { status: 400 })
    }

    const existing = body.origin === 'existing'
    const productId = body.product_id
    const inventoryItemId = body.inventory_item_id
    const sourceIssueItemId = body.source_issue_item_id
    const issueTransactionId = body.issue_transaction_id
    const weightKg = body.weight_kg
    const costPerKg = body.cost_per_kg
    const sellingPricePerKg = body.selling_price_per_kg
    const notes = body.notes

    if (
      (existing
        ? typeof body.label !== 'string' ||
          !body.label.trim() ||
          body.label.length > 120 ||
          productId != null ||
          inventoryItemId != null ||
          sourceIssueItemId != null ||
          issueTransactionId != null
        : typeof productId !== 'string' || !uuidPattern.test(productId)) ||
      (inventoryItemId !== undefined &&
        inventoryItemId !== null &&
        (typeof inventoryItemId !== 'string' || !uuidPattern.test(inventoryItemId))) ||
      (sourceIssueItemId !== undefined &&
        sourceIssueItemId !== null &&
        (typeof sourceIssueItemId !== 'string' || !uuidPattern.test(sourceIssueItemId))) ||
      (issueTransactionId !== undefined &&
        issueTransactionId !== null &&
        (typeof issueTransactionId !== 'string' || !uuidPattern.test(issueTransactionId)))
    ) {
      return NextResponse.json(
        { error: 'Select valid scrap material and source records.' },
        { status: 400 },
      )
    }

    if (
      typeof weightKg !== 'number' ||
      !Number.isFinite(weightKg) ||
      weightKg < 0.001 ||
      weightKg > 999999999.999 ||
      typeof costPerKg !== 'number' ||
      !Number.isFinite(costPerKg) ||
      costPerKg < 0 ||
      costPerKg > 9999999999.99 ||
      (sellingPricePerKg !== undefined &&
        sellingPricePerKg !== null &&
        (typeof sellingPricePerKg !== 'number' ||
          !Number.isFinite(sellingPricePerKg) ||
          sellingPricePerKg < 0 ||
          sellingPricePerKg > 9999999999.99))
    ) {
      return NextResponse.json({ error: 'Enter valid scrap weight and prices.' }, { status: 400 })
    }

    if (
      notes !== undefined &&
      notes !== null &&
      (typeof notes !== 'string' || notes.length > 2000)
    ) {
      return NextResponse.json(
        { error: 'Notes must be 2000 characters or fewer.' },
        { status: 400 },
      )
    }

    const { data: scrapId, error } = existing
      ? await supabaseAdmin.rpc('record_existing_scrap', {
          p_label: body.label,
          p_weight_kg: weightKg,
          p_cost_per_kg: costPerKg,
          p_selling_price_per_kg: sellingPricePerKg ?? null,
          p_notes: notes ?? null,
          p_created_by: user.id,
        })
      : await supabaseAdmin.rpc('record_material_scrap', {
          p_product_id: productId,
          p_weight_kg: weightKg,
          p_cost_per_kg: costPerKg,
          p_selling_price_per_kg: typeof sellingPricePerKg === 'number' ? sellingPricePerKg : null,
          p_inventory_item_id: typeof inventoryItemId === 'string' ? inventoryItemId : null,
          p_source_issue_item_id: typeof sourceIssueItemId === 'string' ? sourceIssueItemId : null,
          p_issue_transaction_id:
            typeof issueTransactionId === 'string' ? issueTransactionId : null,
          p_notes: typeof notes === 'string' ? notes.trim() : null,
          p_created_by: user.id,
        })

    if (error) {
      if (['22023', '22P02', '23503', '23514', '22003'].includes(error.code ?? '')) {
        return NextResponse.json({ error: error.message }, { status: 400 })
      }
      if (error.code === '42501') {
        return NextResponse.json({ error: error.message }, { status: 403 })
      }

      if (existing && error.code === 'PGRST202')
        return NextResponse.json(
          { error: 'Apply the existing scrap migration before recording workshop scrap.' },
          { status: 503 },
        )
      console.error('Material scrap POST database error:', error)
      return NextResponse.json({ error: 'Failed to record scrap material.' }, { status: 500 })
    }

    return NextResponse.json(
      {
        message: 'Scrap material recorded.',
        scrap_id: scrapId,
      },
      { status: 201 },
    )
  } catch (error) {
    console.error('Material scrap POST error:', error)
    return NextResponse.json({ error: 'Unable to record scrap material.' }, { status: 500 })
  }
}
