import { NextRequest, NextResponse } from 'next/server'
import { readReceiptShop, receiptNotes } from '@/lib/receiptShop'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const allowedRoles = ['admin', 'manager']
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type ReceiptLineInput = {
  purchase_unit?: string
  units_per_purchase?: number
  stock_unit?: string
  product_id: string
  quantity: number
  unit_cost: number
  length?: number
  length_unit?: string
  notes?: string
}

function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')

  if (!origin || !host) return false

  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

async function getAuthorizedUser() {
  const user = await getCurrentUser()

  if (!user) {
    return { user: null, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }

  if (!allowedRoles.includes(user.role)) {
    return {
      user: null,
      response: NextResponse.json(
        { error: 'You do not have permission to manage material receipts.' },
        { status: 403 }
      ),
    }
  }

  return { user, response: null }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readReceiptLine(value: unknown): ReceiptLineInput | null {
  if (!isRecord(value)) return null

  const productId = value.product_id
  const quantity = value.quantity
  const unitCost = value.unit_cost
  const length = value.length
  const lengthUnit = value.length_unit
  const notes = value.notes

  if (
    typeof productId !== 'string' ||
    !uuidPattern.test(productId) ||
    typeof quantity !== 'number' ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    quantity > 10000000 ||
    typeof unitCost !== 'number' ||
    !Number.isFinite(unitCost) ||
    unitCost < 0 ||
    unitCost > 1000000000000
  ) {
    return null
  }

  if (
    length !== undefined &&
    length !== null &&
    (typeof length !== 'number' ||
      !Number.isFinite(length) ||
      length <= 0 ||
      length > 1000000)
  ) {
    return null
  }

  if (
    lengthUnit !== undefined &&
    lengthUnit !== null &&
    (typeof lengthUnit !== 'string' || lengthUnit.trim().length > 20)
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
    quantity,
    unit_cost: unitCost,
    ...(typeof length === 'number' ? { length } : {}),
    ...(typeof lengthUnit === 'string' ? { length_unit: lengthUnit.trim() } : {}),
    ...(typeof notes === 'string' ? { notes: notes.trim() } : {}),
  }
}

export async function GET(request:NextRequest) {
  try {
    const { user, response: authorizationResponse } = await getAuthorizedUser()
    if (authorizationResponse) return authorizationResponse

    const productId=request.nextUrl.searchParams.get('product_id')
    if(productId && !uuidPattern.test(productId))return NextResponse.json({error:'Invalid material.'},{status:400})
    const fields='id, transaction_code, transaction_date, reference_number, supplier_id, notes'
    const transactionsTable=supabaseAdmin.from('inventory_transactions')
    const receiptQuery = (productId
      ? transactionsTable.select(`${fields},inventory_transaction_items!inner(product_id)`).eq('inventory_transaction_items.product_id',productId)
      : transactionsTable.select(fields))
        .eq('transaction_type', 'RECEIPT')
        .eq('status', 'POSTED')
        .order('transaction_date', { ascending: false })
        .limit(50)
    const {data:transactions,error:transactionError}=await receiptQuery

    if (transactionError) {
      console.error('Material receipts GET transaction error:', transactionError)
      return NextResponse.json(
        { error: 'Failed to load material receipts.' },
        { status: 500 }
      )
    }

    const receiptRows = transactions ?? []
    if (receiptRows.length === 0) {
      return NextResponse.json({ receipts: [] })
    }

    const transactionIds = receiptRows.map((receipt) => receipt.id)
    const supplierIds = [
      ...new Set(
        receiptRows
          .map((receipt) => receipt.supplier_id)
          .filter((id): id is string => Boolean(id))
      ),
    ]

    const { data: items, error: itemsError } = await supabaseAdmin
      .from('inventory_transaction_items')
      .select(
        'transaction_id, product_id, inventory_item_id, movement_type, quantity, length, length_unit, unit_cost, notes'
      )
      .in('transaction_id', transactionIds)

    if (itemsError) {
      console.error('Material receipts GET items error:', itemsError)
      return NextResponse.json(
        { error: 'Failed to load receipt lines.' },
        { status: 500 }
      )
    }

    const productIds = [
      ...new Set((items ?? []).map((item) => item.product_id)),
    ]
    const { data: corrections, error: correctionsError } = await supabaseAdmin
      .from('inventory_receipt_corrections')
      .select(
        'original_transaction_id, reversal_transaction_id, replacement_transaction_id, created_at'
      )
      .in('original_transaction_id', transactionIds)

    if (correctionsError) {
      console.error('Material receipts GET corrections error:', correctionsError)
      return NextResponse.json(
        { error: 'Failed to load receipt correction history.' },
        { status: 500 }
      )
    }

    const correctionRows = corrections ?? []
    const replacementTransactionIds = correctionRows.map(
      (correction) => correction.replacement_transaction_id
    )

    const [productsResult, suppliersResult, replacementsResult] = await Promise.all([
      productIds.length
        ? supabaseAdmin
            .from('products')
            .select('id, sku, name, tracking_method, unit')
            .in('id', productIds)
        : Promise.resolve({ data: [], error: null }),
      supplierIds.length
        ? supabaseAdmin
            .from('suppliers')
            .select('id, name')
            .in('id', supplierIds)
        : Promise.resolve({ data: [], error: null }),
      replacementTransactionIds.length
        ? supabaseAdmin
            .from('inventory_transactions')
            .select('id, transaction_code')
            .in('id', replacementTransactionIds)
        : Promise.resolve({ data: [], error: null }),
    ])

    if (
      productsResult.error ||
      suppliersResult.error ||
      replacementsResult.error
    ) {
      console.error(
        'Material receipts GET related data error:',
        productsResult.error ??
          suppliersResult.error ??
          replacementsResult.error
      )
      return NextResponse.json(
        { error: 'Failed to load receipt details.' },
        { status: 500 }
      )
    }

    const productsById = new Map(
      (productsResult.data ?? []).map((product) => [product.id, product])
    )
    const suppliersById = new Map(
      (suppliersResult.data ?? []).map((supplier) => [supplier.id, supplier])
    )
    const replacementsById = new Map(
      (replacementsResult.data ?? []).map((replacement) => [
        replacement.id,
        replacement.transaction_code,
      ])
    )
    const correctionsByOriginalId = new Map(
      correctionRows.map((correction) => [
        correction.original_transaction_id,
        correction,
      ])
    )
    const itemsByTransaction = new Map<string, typeof items>()

    for (const item of items ?? []) {
      const current = itemsByTransaction.get(item.transaction_id) ?? []
      current.push(item)
      itemsByTransaction.set(item.transaction_id, current)
    }

    return NextResponse.json({
      receipts: receiptRows.map((receipt) => {
        const receiptItems = itemsByTransaction.get(receipt.id) ?? []
        const correction = correctionsByOriginalId.get(receipt.id) ?? null
        const shop = readReceiptShop(receipt.supplier_id ? null : receipt.notes)
        const productsInReceipt = new Set(
          receiptItems.map((item) => item.product_id)
        )

        return {
          ...receipt,
          notes: receipt.supplier_id ? receipt.notes : shop.notes,
          supplier_name: receipt.supplier_id
            ? suppliersById.get(receipt.supplier_id)?.name ?? 'Unknown supplier'
            : shop.name,
          can_correct: user?.role === 'admin' &&
            !correction &&
            receiptItems.length > 0 &&
            productsInReceipt.size === 1 &&
            receiptItems.every(
              (item) =>
                item.inventory_item_id !== null &&
                item.movement_type === 'IN' &&
                productsById.get(item.product_id)?.tracking_method ===
                  'INDIVIDUAL'
            ),
          correction: correction
            ? {
                reversal_transaction_id: correction.reversal_transaction_id,
                replacement_transaction_id:
                  correction.replacement_transaction_id,
                replacement_transaction_code:
                  replacementsById.get(
                    correction.replacement_transaction_id
                  ) ?? null,
                created_at: correction.created_at,
              }
            : null,
          items: receiptItems.map((item) => ({
            ...item,
            product_name:
              productsById.get(item.product_id)?.name ?? 'Unknown material',
            product_sku: productsById.get(item.product_id)?.sku ?? '',
            tracking_method:
              productsById.get(item.product_id)?.tracking_method ?? 'BULK',
            unit: productsById.get(item.product_id)?.unit ?? '',
          })),
        }
      }),
    })
  } catch (error) {
    console.error('Material receipts GET error:', error)
    return NextResponse.json(
      { error: 'Unable to load material receipts.' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!isSameOrigin(request)) {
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
        { error: 'Invalid receipt details.' },
        { status: 400 }
      )
    }

    const rack=typeof body.rack==='string'? body.rack.trim():''
    const opening=body.opening===true
    const piece=body.cut_piece===true
    if(rack.length>80 || (piece && !opening))return NextResponse.json({error:'Check rack or opening stock.'},{status:400})
    const supplierId = body.supplier_id
    const referenceNumber = body.reference_number
    const notes = body.notes
    const rawLines = body.lines
    const correctionOf = body.correction_of
    if (correctionOf && user.role !== 'admin') return NextResponse.json({error:'Admin approval required.'},{status:403})
    const shop = body.one_time_shop
    if (shop != null && (typeof shop !== 'string' || !shop.trim() || shop.length > 120 ||
        /[\r\n]/.test(shop) || supplierId || opening || correctionOf)) {
      return NextResponse.json({error:'Enter a shop name for this purchase only.'},{status:400})
    }

    if (
      correctionOf !== undefined &&
      (typeof correctionOf !== 'string' || !uuidPattern.test(correctionOf))
    ) {
      return NextResponse.json(
        { error: 'Select a valid receipt to correct.' },
        { status: 400 }
      )
    }

    if (
      supplierId !== undefined &&
      supplierId !== null &&
      (typeof supplierId !== 'string' || !uuidPattern.test(supplierId))
    ) {
      return NextResponse.json(
        { error: 'Select a valid supplier.' },
        { status: 400 }
      )
    }

    if (
      referenceNumber !== undefined &&
      referenceNumber !== null &&
      (typeof referenceNumber !== 'string' || referenceNumber.trim().length > 100)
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

    const savedNotes = receiptNotes(typeof shop === 'string' ? shop.trim() : '', typeof notes === 'string' ? notes : '')
    if (savedNotes && savedNotes.length > 2000) {
      return NextResponse.json({error:'Shorten the receipt notes to leave room for the shop name.'},{status:400})
    }
    if (!Array.isArray(rawLines) || rawLines.length < 1 || rawLines.length > 100) {
      return NextResponse.json(
        { error: 'A receipt must contain between 1 and 100 lines.' },
        { status: 400 }
      )
    }

    const lines = rawLines.map(raw => {
      const line = readReceiptLine(raw)
      if (!line || !isRecord(raw) || !('purchase_unit' in raw)) return line
      if (correctionOf || !Number.isInteger(line.quantity) ||
          typeof raw.purchase_unit !== 'string' || typeof raw.stock_unit !== 'string' ||
          typeof raw.units_per_purchase !== 'number' || raw.units_per_purchase <= 0 ||
          line.quantity * raw.units_per_purchase > 10000000) return null
      return { ...line, purchase_unit: raw.purchase_unit, stock_unit: raw.stock_unit,
        units_per_purchase: raw.units_per_purchase }
    })
    if (lines.some((line) => line === null)) {
      return NextResponse.json(
        { error: 'One or more receipt lines contain invalid values.' },
        { status: 400 }
      )
    }

    if (typeof correctionOf === 'string' && lines.length !== 1) {
      return NextResponse.json(
        { error: 'A receipt correction must contain one material line.' },
        { status: 400 }
      )
    }

    const { data: receiptResult, error } =
      typeof correctionOf === 'string'
        ? await supabaseAdmin.rpc('correct_individual_material_receipt', {
            p_original_transaction_id: correctionOf,
            p_created_by: user.id,
            p_lines: lines,
          })
        : await supabaseAdmin.rpc(rack||opening?'receive_workshop_stock':lines.some(l => l?.purchase_unit != null) ? 'post_pack_receipt' : 'post_material_receipt', {
            ...(rack||opening?{p_rack:rack||null,p_opening:opening,p_piece:piece}:{}),
            p_supplier_id:
              typeof supplierId === 'string' ? supplierId : null,
            p_reference_number:
              typeof referenceNumber === 'string'
                ? referenceNumber.trim()
                : null,
            p_notes: savedNotes,
            p_created_by: user.id,
            p_lines: lines,
          }).setHeader('x-workshop-actor', user.id)

    if (error) {
      if(error.code==='PGRST202')return NextResponse.json({error:'Apply the workshop stock migration before using opening stock or racks.'},{status:503})
      if (['22023', '22P02', '23503', '23514'].includes(error.code ?? '')) {
        return NextResponse.json({ error: error.message }, { status: 400 })
      }
      if (error.code === '42501') {
        return NextResponse.json({ error: error.message }, { status: 403 })
      }

      console.error('Material receipt POST database error:', error)
      return NextResponse.json(
        { error: 'Failed to post material receipt.' },
        { status: 500 }
      )
    }

    if (typeof correctionOf === 'string') {
      const correctionResult = receiptResult as {
        reversal_transaction_id?: unknown
        replacement_transaction_id?: unknown
        replacement_transaction_code?: unknown
      } | null

      if (
        !correctionResult ||
        typeof correctionResult.reversal_transaction_id !== 'string' ||
        typeof correctionResult.replacement_transaction_id !== 'string' ||
        typeof correctionResult.replacement_transaction_code !== 'string'
      ) {
        console.error('Material receipt correction returned an invalid result.')
        return NextResponse.json(
          { error: 'Receipt correction completed, but its result was invalid.' },
          { status: 500 }
        )
      }

      return NextResponse.json(
        {
          message: 'Material receipt corrected successfully.',
          correction: correctionResult,
        },
        { status: 201 }
      )
    }

    return NextResponse.json(
      {
        message: 'Material receipt posted successfully.',
        receipt_id: receiptResult,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('Material receipts POST error:', error)
    return NextResponse.json(
      { error: 'Unable to post material receipt.' },
      { status: 500 }
    )
  }
}
