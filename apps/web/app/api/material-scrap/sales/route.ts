import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
        { error: 'You do not have permission to sell scrap.' },
        { status: 403 }
      ),
    }
  }

  return { user, response: null }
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
        { error: 'Invalid scrap sale details.' },
        { status: 400 }
      )
    }

    const scrapId = body.scrap_id
    const weightKg = body.weight_kg
    const sellingPricePerKg = body.selling_price_per_kg
    const buyerName = body.buyer_name
    const referenceNumber = body.reference_number
    const notes = body.notes

    if (typeof scrapId !== 'string' || !uuidPattern.test(scrapId)) {
      return NextResponse.json(
        { error: 'Select a valid scrap record.' },
        { status: 400 }
      )
    }

    if (
      typeof weightKg !== 'number' ||
      !Number.isFinite(weightKg) ||
      weightKg < 0.001 ||
      weightKg > 999999999.999 ||
      (sellingPricePerKg !== undefined &&
        sellingPricePerKg !== null &&
        (typeof sellingPricePerKg !== 'number' ||
          !Number.isFinite(sellingPricePerKg) ||
          sellingPricePerKg < 0 ||
          sellingPricePerKg > 9999999999.99))
    ) {
      return NextResponse.json(
        { error: 'Enter valid sale weight and price.' },
        { status: 400 }
      )
    }

    const optionalTextFields = [
      { value: buyerName, maximumLength: 150, label: 'Buyer name' },
      { value: referenceNumber, maximumLength: 100, label: 'Reference number' },
      { value: notes, maximumLength: 2000, label: 'Notes' },
    ]

    for (const field of optionalTextFields) {
      if (
        field.value !== undefined &&
        field.value !== null &&
        (typeof field.value !== 'string' ||
          field.value.length > field.maximumLength)
      ) {
        return NextResponse.json(
          { error: `${field.label} must be ${field.maximumLength} characters or fewer.` },
          { status: 400 }
        )
      }
    }

    const { data: saleId, error } = await supabaseAdmin.rpc(
      'sell_material_scrap',
      {
        p_scrap_id: scrapId,
        p_weight_kg: weightKg,
        p_selling_price_per_kg:
          typeof sellingPricePerKg === 'number' ? sellingPricePerKg : null,
        p_buyer_name: typeof buyerName === 'string' ? buyerName.trim() : null,
        p_reference_number:
          typeof referenceNumber === 'string'
            ? referenceNumber.trim()
            : null,
        p_notes: typeof notes === 'string' ? notes.trim() : null,
        p_sold_by: user.id,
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

      console.error('Scrap sales POST database error:', error.code, error.message)
      return NextResponse.json(
        { error: 'Failed to record scrap sale.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      {
        message: 'Scrap sale recorded.',
        sale_id: saleId,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('Scrap sales POST error:', error)
    return NextResponse.json(
      { error: 'Unable to record scrap sale.' },
      { status: 500 }
    )
  }
}
