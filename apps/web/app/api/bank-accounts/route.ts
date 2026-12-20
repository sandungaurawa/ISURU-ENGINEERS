import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status })
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !['admin', 'manager'].includes(user.role)) return fail('Unauthorized', 403)
  const admin = user.role === 'admin' && request.nextUrl.searchParams.get('manage') === '1'
  const columns = 'id,bank_name,branch,account_holder,last_four,is_active'
  let query = supabaseAdmin.from('workshop_bank_accounts')
    .select(admin ? columns + ',account_number' : columns).order('bank_name')
  if (!admin) query = query.eq('is_active', true)
  const { data, error } = await query
  if (error) return fail(error.code === 'PGRST205' ? 'Apply the bank accounts migration first.' : 'Cannot load bank accounts.', 500)
  return NextResponse.json({ accounts: data }, { headers: { 'Cache-Control': 'no-store' } })
}

async function save(request: NextRequest) {
  const user = await getCurrentUser()
  const origin = request.headers.get('origin')
  if (user?.role !== 'admin' || (origin && origin !== request.nextUrl.origin) ||
      request.headers.get('sec-fetch-site') === 'cross-site') return fail('Unauthorized', 403)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return fail('Invalid account details.')
  const table = supabaseAdmin.from('workshop_bank_accounts')
  if (request.method === 'PATCH') {
    if (typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id) ||
        typeof body.is_active !== 'boolean') return fail('Invalid account details.')
    const { data, error } = await table.update({ is_active: body.is_active })
      .eq('id', body.id).select('id').maybeSingle()
    if (error || !data) return fail('Cannot update bank account.', 409)
    return NextResponse.json({ success: true })
  }
  const clean = (value: unknown) => typeof value === 'string' ? value.trim() : ''
  const bank_name = clean(body.bank_name).replace(/\s+/g, ' ')
  const branch = clean(body.branch)
  const account_holder = clean(body.account_holder)
  const account_number = clean(body.account_number).replace(/[ -]/g, '')
  if (!bank_name || bank_name.length > 100 || !branch || branch.length > 100 ||
      !account_holder || account_holder.length > 150 || !/^\d{4,34}$/.test(account_number)) {
    return fail('Invalid account details.')
  }
  const { error } = await table.insert({ bank_name, branch, account_holder, account_number, created_by: user.id })
  if (error?.code === '23505') return fail('This bank account already exists.', 409)
  if (error) return fail('Cannot save bank account.', 500)
  return NextResponse.json({ success: true }, { status: 201 })
}

export { save as POST, save as PATCH }
