import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin as db } from '@/lib/supabase/admin'

const fail = (status = 500) => Response.json({ error: 'Drawing unavailable' }, { status })
const fields = 'revision,image,measurements,specifications,instructions,approved_at'
export async function GET(req: Request) {
  const user = await getCurrentUser({ allowStaff: true })
  if (!user) return fail(401)
  const manage = user.role === 'admin' || user.role === 'manager'
  const params = new URL(req.url).searchParams
  const id = params.get('job')
  const requested = params.get('revision')
  if (!id || (!manage && requested !== null)) return fail(403)
  const job = await db.from('jobs').select('status').eq('id', id).maybeSingle()
  if (!job.data || (!manage && !['PLANNED', 'IN_PROGRESS', 'ON_HOLD'].includes(job.data.status)))
    return fail(404)
  let query = db
    .from('job_drawings')
    .select('revision,approved_at')
    .eq('job_id', id)
    .order('revision', { ascending: false })
  if (!manage) query = query.not('approved_at', 'is', null).limit(1)
  const [history, quote] = await Promise.all([
    query,
    db
      .from('quotations')
      .select('id,quotation_number,description')
      .eq('job_id', id)
      .eq('status', 'CONVERTED')
      .maybeSingle(),
  ])
  const setup = ['42P01', 'PGRST205'].includes(history.error?.code ?? '')
  if ((history.error && !setup) || quote.error) return fail()
  const versions = history.data ?? []
  const current = versions.find((v) => v.approved_at)?.revision ?? 0
  const revision = requested === null ? current : Number(requested)
  const meta = { manage, setup, versions, current, quote: quote.data?.quotation_number }
  if (revision !== 0) {
    if (!versions.some((v) => v.revision === revision)) return fail(404)
    const row = await db
      .from('job_drawings')
      .select(fields)
      .eq('job_id', id)
      .eq('revision', revision)
      .single()
    if (!row.data) return fail()
    return Response.json({ ...meta, ...row.data })
  }
  const sketch = quote.data
    ? await db.from('quotation_sketches').select('image').eq('quotation_id', quote.data.id).maybeSingle()
    : null
  if (sketch?.error) return fail()
  const measurements =
    quote.data?.description
      ?.split(/\r?\n/)
      .filter((line: string) =>
        /^(?:Width|Height|Depth) \d+ ft \d+(?:\.\d+)? in(?: · (?:Width|Height|Depth) \d+ ft \d+(?:\.\d+)? in)*$/.test(
          line,
        ),
      )
      .join('\n') ?? ''
  return Response.json({
    ...meta,
    revision: 0,
    image: sketch?.data?.image ?? '',
    measurements,
    specifications: '',
    instructions: '',
  })
}

export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user || !['admin', 'manager'].includes(user.role)) return fail(403)
  const body = await req.json().catch(() => null)
  if (!body?.job || !Number.isInteger(body.revision)) return fail(400)
  const last = await db
    .from('job_drawings')
    .select('revision')
    .eq('job_id', body.job)
    .order('revision', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (last.error) return fail()
  if (body.revision !== (last.data?.revision ?? 0)) return fail(409)
  if (body.approve === true) {
    const result = await db
      .from('job_drawings')
      .update({ approved_at: new Date().toISOString(), approved_by: user.id })
      .eq('job_id', body.job)
      .eq('revision', body.revision)
      .is('approved_at', null)
      .select('revision')
      .maybeSingle()
    return result.data ? Response.json(result.data) : fail(409)
  }
  const { image, measurements, specifications, instructions } = body
  if (
    typeof image !== 'string' ||
    image.length > 2000000 ||
    !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(image) ||
    [measurements, specifications, instructions].some(
      (s, i) => typeof s !== 'string' || s.length > (i ? 1500 : 500),
    )
  )
    return fail(400)
  const result = await db
    .from('job_drawings')
    .insert({
      job_id: body.job,
      revision: body.revision + 1,
      image,
      measurements,
      specifications,
      instructions,
      created_by: user.id,
    })
    .select('revision')
    .single()
  return result.data ? Response.json(result.data) : fail(result.error?.code === '23505' ? 409 : 500)
}
