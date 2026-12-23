import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin as db } from '@/lib/supabase/admin'

const send = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const denied = () => send({ error: 'Access denied' }, 403)
const invalid = () => send({ error: 'Check the selected record and permissions.' }, 400)
const categories = {
  job_progress: 'Job progress',
  materials: 'Material use / return',
  scrap: 'Scrap',
  tools: 'Tool issue / return',
  damage: 'Tool damage',
}
const staffKinds = Object.values(categories)
const switches = ['staff_requests', ...Object.keys(categories), 'admin_alerts', 'manager_alerts']
const fields = ['revision', ...switches].join(',')
async function preferences() {
  const { data, error } = await db.from('workshop_preferences').select(fields).eq('id', 1).maybeSingle()
  if (error || !data) return null
  return data as unknown as Record<string, boolean | number>
}
async function enabledKinds() {
  const settings = await preferences()
  if (!settings?.staff_requests) return []
  return Object.entries(categories)
    .filter(([key]) => settings[key])
    .map(([, kind]) => kind)
}
const adminKinds = [
  'Stock correction',
  'Tool retirement',
  'Wage change',
  'Payroll payment',
  'Void invoice',
  'Customer status',
]

export async function GET(req: NextRequest) {
  const user = await getCurrentUser({ allowStaff: true })
  if (!user) return denied()
  const admin = user.role === 'admin'
  const office = admin || user.role === 'manager'
  const view = req.nextUrl.searchParams.get('view')
  if (view === 'preferences') {
    if (!admin) return denied()
    const settings = await preferences()
    return settings
      ? send(settings)
      : send({ error: 'Workshop preferences unavailable. Check the database migration.' }, 503)
  }
  if (view === 'alerts' || view === 'attention') {
    if (!office) return denied()
    const kinds = admin
      ? [...adminKinds, 'Tool damage']
      : ['Material use / return', 'Tool issue / return', 'Tool damage']
    const countOnly = view === 'alerts'
    if (countOnly) {
      const settings = await preferences()
      if (settings && !settings[admin ? 'admin_alerts' : 'manager_alerts'])
        return send({ count: 0, muted: true })
    }
    const result = await db
      .from('workshop_requests')
      .select('id,author_name,kind,detail,created_at,decision', { count: 'exact', head: countOnly })
      .is('decision', null)
      .neq('author_id', user.id)
      .in('kind', kinds)
      .order('created_at', { ascending: true })
      .limit(100)
    if (result.error) return send({ error: 'Cannot load alerts.' }, 503)
    return send(
      countOnly ? { count: result.count } : { requests: result.data, kinds: [], count: result.count },
    )
  }
  if (view === 'requests') {
    let query = db
      .from('workshop_requests')
      .select('id,author_name,kind,detail,created_at,decision')
      .order('created_at', { ascending: false })
    if (!office) query = query.eq('author_id', user.id)
    else if (!admin)
      query = query.or(
        'author_id.eq.' + user.id + ',kind.in.(' + staffKinds.map((k) => '"' + k + '"').join(',') + ')',
      )
    const requests = await query.limit(100)
    if (requests.error)
      return send({ error: 'Workshop access setup unavailable. Check the SQL migration.' }, 503)
    if (!admin) return send({ requests: requests.data, kinds: office ? adminKinds : await enabledKinds() })
    const [users, workers, links] = await Promise.all([
      db.from('app_users').select('id,username').eq('role', 'staff').eq('status', 'approved'),
      db.from('workshop_workers').select('id,worker_code,full_name').eq('is_active', true),
      db.from('staff_worker_links').select('user_id,worker_id'),
    ])
    if (users.error || workers.error || links.error) return invalid()
    return send({
      requests: requests.data,
      kinds: [],
      users: users.data,
      workers: workers.data,
      links: links.data,
    })
  }
  if (office) return denied()
  if (view === 'records') {
    if (user.role !== 'staff') return denied()
    const link = await db
      .from('staff_worker_links')
      .select('worker_id,workshop_workers!inner(is_active)')
      .eq('user_id', user.id)
      .eq('workshop_workers.is_active', true)
      .maybeSingle()
    if (link.error) return send({ error: 'Worker link unavailable. Contact Admin.' }, 503)
    if (!link.data) return send({ error: 'Ask Admin to link your active worker record.' }, 403)
    const id = link.data.worker_id
    const [days, advances, pay] = await Promise.all([
      db
        .from('worker_attendance')
        .select('work_date,paid_days,daily_rate')
        .eq('worker_id', id)
        .order('work_date', { ascending: false }),
      db
        .from('worker_advances')
        .select('advance_date,amount')
        .eq('worker_id', id)
        .order('advance_date', { ascending: false }),
      db
        .from('payroll_lines')
        .select('net_amount,paid_amount,payroll_runs(period_start,period_end)')
        .eq('worker_id', id),
    ])
    if (days.error || advances.error || pay.error) return invalid()
    return send({ days: days.data, advances: advances.data, pay: pay.data })
  }
  if (view === 'catalogue') {
    const [types, sizes] = await Promise.all([
      db.from('job_types').select('name').eq('is_active', true).order('name'),
      db
        .from('standard_material_sizes')
        .select('size_name,suggested_sku,subcategories(name,categories(name))')
        .eq('is_active', true)
        .order('size_name'),
    ])
    if (types.error || sizes.error) return invalid()
    return send({ types: types.data, sizes: sizes.data })
  }
  if (view === 'stock') {
    const [products, pieces, balances] = await Promise.all([
      db
        .from('products')
        .select('id,name,sku,unit,tracking_method,stock_rack')
        .eq('is_active', true)
        .order('name'),
      db
        .from('inventory_items')
        .select('product_id,inventory_code,current_length,length_unit,location,item_type')
        .eq('status', 'AVAILABLE'),
      db.from('inventory_balances').select('product_id,quantity'),
    ])
    if (products.error || pieces.error || balances.error) return invalid()
    return send({ products: products.data, pieces: pieces.data, balances: balances.data })
  }
  if (view === 'tools') {
    const tools = await db
      .from('tools')
      .select('id,name,code,condition,status,location,next_service,version')
      .neq('status', 'RETIRED')
    const issues = await db
      .from('tool_transactions')
      .select('tool_id,version,expected_return,event_date,action')
      .eq('holder', '@' + user.username)
      .order('event_date', { ascending: false })
    if (tools.error || issues.error) return invalid()
    return send({
      history: issues.data,
      tools: tools.data.map((tool) => ({
        ...tool,
        mine: issues.data.find(
          (issue) =>
            issue.action === 'issue' && issue.tool_id === tool.id && issue.version === tool.version,
        ),
      })),
    })
  }
  if (view === 'photo') {
    const tool = await db
      .from('tools')
      .select('image')
      .eq('id', req.nextUrl.searchParams.get('tool'))
      .neq('status', 'RETIRED')
      .maybeSingle()
    return tool.data?.image ? send(tool.data) : send({ error: 'No photo attached.' }, 404)
  }
  if(view==='dashboard'&&!office){
    const link=await db.from('staff_worker_links').select('worker_id,workshop_workers!inner(is_active)').eq('user_id',user.id).eq('workshop_workers.is_active',true).maybeSingle()
    if(link.error)return invalid()
    let assigned=db.from('job_team_members').select('job_id')
    assigned=link.data?assigned.or('user_id.eq.'+user.id+',worker_id.eq.'+link.data.worker_id):assigned.eq('user_id',user.id)
    const ids=await assigned
    if(ids.error)return invalid()
    if(!ids.data?.length)return send({jobs:[],kinds:await enabledKinds()})
    const tasks=await db.from('jobs').select('id,title,job_code,status,description,start_date,due_date,job_types(name)').in('id',(ids.data??[]).map(row=>row.job_id)).in('status',['PLANNED','IN_PROGRESS','ON_HOLD']).order('due_date',{nullsFirst:false})
    if(tasks.error)return invalid()
    return send({jobs:tasks.data,today:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Colombo'}).format(new Date()),kinds:await enabledKinds()})
  }
  const jobs = await db
    .from('jobs')
    .select('id,title,job_code,status,description,start_date,due_date,job_types(name)')
    .in('status', ['PLANNED', 'IN_PROGRESS', 'ON_HOLD'])
    .order('due_date', { nullsFirst: false })
  return jobs.error ? invalid() : send({ jobs: jobs.data })
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser({ allowStaff: true })
  if (!user || !req.headers.get('content-type')?.startsWith('application/json')) return denied()
  if (req.headers.get('sec-fetch-site') === 'cross-site') return denied()
  const body = await req.json().catch(() => null)
  if (!body) return invalid()
  const admin = user.role === 'admin'
  if (body.action === 'preferences') {
    if (!admin) return denied()
    if (!Number.isSafeInteger(body.revision) || switches.some((key) => typeof body[key] !== 'boolean'))
      return invalid()
    const values = Object.fromEntries(switches.map((key) => [key, body[key]]))
    const result = await db
      .from('workshop_preferences')
      .update({ ...values, updated_by: user.id })
      .eq('id', 1)
      .eq('revision', body.revision)
      .select(fields)
      .maybeSingle()
    if (result.error) return send({ error: 'Could not save preferences.' }, 503)
    return result.data ? send(result.data) : send({ error: 'Settings changed. Reload before saving.' }, 409)
  }
  if (body.action === 'link' || body.action === 'unlink') {
    if (!admin) return denied()
    if (body.action === 'unlink') {
      const result = await db
        .from('staff_worker_links')
        .delete()
        .eq('user_id', body.user)
        .eq('worker_id', body.worker)
        .select('user_id')
        .single()
        .setHeader('x-workshop-actor', user.id)
      return result.error ? invalid() : send({ ok: true })
    }
    const account = await db
      .from('app_users')
      .select('id')
      .eq('id', body.user)
      .eq('role', 'staff')
      .eq('status', 'approved')
      .maybeSingle()
    const worker = await db
      .from('workshop_workers')
      .select('id')
      .eq('id', body.worker)
      .eq('is_active', true)
      .maybeSingle()
    if (!account.data || !worker.data) return invalid()
    const result = await db
      .from('staff_worker_links')
      .insert({ user_id: account.data.id, worker_id: worker.data.id, linked_by: user.id })
    return result.error ? invalid() : send({ ok: true })
  }
  if (body.action === 'review') {
    if (!admin && user.role !== 'manager') return denied()
    if (!['DONE', 'DECLINED'].includes(body.decision)) return invalid()
    let q = db
      .from('workshop_requests')
      .update({ decision: body.decision, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
      .eq('id', body.id)
      .is('decision', null)
      .neq('author_id', user.id)
    if (!admin) q = q.in('kind', staffKinds)
    const result = await q.select('id').single()
    return result.error ? invalid() : send({ ok: true })
  }
  const kinds = user.role === 'manager' ? adminKinds : await enabledKinds()
  if (
    admin ||
    body.action !== 'request' ||
    !kinds.includes(body.kind) ||
    typeof body.detail !== 'string' ||
    !body.detail.trim() ||
    body.detail.length > 600
  )
    return invalid()
  const result = await db
    .from('workshop_requests')
    .insert({ author_id: user.id, author_name: user.username, kind: body.kind, detail: body.detail.trim() })
  return result.error ? invalid() : send({ ok: true })
}
