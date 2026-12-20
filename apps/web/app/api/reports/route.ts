import { connection, NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const managerRoles = ['admin', 'manager']

function validDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export async function GET(request: NextRequest) {
  await connection()
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to view business reports.' },
        { status: 403 }
      )
    }

    const params = request.nextUrl.searchParams
    const dateFrom = params.get('from')
    const dateTo = params.get('to')
    if (!validDate(dateFrom) || !validDate(dateTo)) {
      return NextResponse.json({ error: 'Select a valid report period.' }, { status: 400 })
    }
    const from = new Date(`${dateFrom}T00:00:00.000Z`)
    const to = new Date(`${dateTo}T00:00:00.000Z`)
    if (to < from || (to.getTime() - from.getTime()) / 86400000 > 3660) {
      return NextResponse.json({ error: 'Select a valid report period of ten years or less.' }, { status: 400 })
    }

    const { data, error } = await supabaseAdmin.rpc('get_workshop_reports', {
      p_date_from: dateFrom,
      p_date_to: dateTo,
    })
    if (error) {
      if (error.code === 'P0001') {
        return NextResponse.json({ error: error.message }, { status: 400 })
      }
      console.error('Reports database error:', error)
      return NextResponse.json(
        { error: 'Failed to load reports. Apply the workshop reports migration first.' },
        { status: 500 }
      )
    }

    const advances = await supabaseAdmin.rpc('customer_advance_total', { p_from: dateFrom, p_to: dateTo })
    if (advances.error && advances.error.code !== 'PGRST202') {
      return NextResponse.json({ error: 'Unable to load advances.' }, { status: 500 })
    }
    return NextResponse.json({ report: { ...data, customer_advances: advances.data } })
  } catch (error) {
    console.error('Reports GET error:', error)
    return NextResponse.json({ error: 'Unable to load business reports.' }, { status: 500 })
  }
}
