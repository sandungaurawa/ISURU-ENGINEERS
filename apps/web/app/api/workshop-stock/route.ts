import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin as db } from '@/lib/supabase/admin'
import { scale, convertLength, cutPlan } from '@/lib/length'

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })
const uuid = (id: unknown) =>
  typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)
const positive = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 1e7
export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !['admin', 'manager'].includes(user.role))
    return fail('Access denied', user ? 403 : 401)
  if (
    request.headers.get('origin') !== request.nextUrl.origin ||
    request.headers.get('sec-fetch-site') === 'cross-site'
  )
    return fail('Invalid origin', 403)
  const raw = await request.json().catch(() => null)
  if (!uuid(raw?.job) || !uuid(raw.product) || !uuid(raw.request))
    return fail('Select a job and material.')
  const payload: Record<string, unknown> = { job: raw.job, product: raw.product }
  if (raw.pieces === undefined) {
    if (!positive(raw.quantity)) return fail('Enter a positive quantity.')
    payload.quantity = raw.quantity
  } else {
    if (!Array.isArray(raw.pieces) || !raw.pieces.length || raw.pieces.length > 100)
      return fail('Select up to 100 pieces.')
    const seen = new Set<string>()
    const pieces = []
    for (const row of raw.pieces) {
      if (!uuid(row?.id) || seen.has(row.id)) return fail('Invalid or repeated stock item.')
      seen.add(row.id)
      if (row.cuts === undefined) {
        pieces.push({ id: row.id })
        continue
      }
      if (
        !Array.isArray(row.cuts) ||
        !row.cuts.length ||
        row.cuts.length > 100 ||
        !row.cuts.every(positive) ||
        !positive(row.length) ||
        typeof row.unit !== 'string' ||
        !scale(row.unit)
      )
        return fail('Check piece lengths.')
      let left = convertLength(row.length, row.unit, 'mm')
      const actual = []
      for (const mm of row.cuts) {
        left -= mm
        if (left < -1e-7) return fail('Cuts exceed the selected bar.')
        actual.push(String(convertLength(mm, 'mm', row.unit)))
      }
      const plan = cutPlan(actual, row.length)
      if (Math.abs(left) < 1e-7) plan.lengths[plan.lengths.length - 1] += row.length - plan.total
      if (row.scrapKg !== undefined && (!positive(row.scrapKg) || left < 1e-7))
        return fail('Weigh the remainder before scrapping it.')
      pieces.push({
        id: row.id,
        length: row.length,
        unit: row.unit,
        cuts: plan.lengths,
        note: 'Cut lengths (mm) ' + row.cuts.join(', '),
        scrapKg: row.scrapKg,
      })
    }
    payload.pieces = pieces
  }
  const { data, error } = await db
    .rpc('use_workshop_stock', { p_actor: user.id, p_request: raw.request, p_data: payload })
    .setHeader('x-workshop-actor', user.id)
  if (error) {
    if (error.code === 'PGRST202')
      return fail('Apply the workshop stock migration to enable one-step use.', 503)
    if (error.code === '22023') return fail(error.message)
    return fail('Stock could not be posted. Refresh and check the job and available pieces.', 409)
  }
  return NextResponse.json({ id: data })
}
