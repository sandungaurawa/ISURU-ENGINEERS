import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin as db } from '@/lib/supabase/admin'

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const duties = ['fabrication', 'design', 'management', 'installation', 'support']
const fail = (status: number, error: string) => NextResponse.json({ error }, { status })

async function handle(request: NextRequest) {
  const actor = await getCurrentUser()
  if (!actor || !['admin', 'manager'].includes(actor.role)) {
    return fail(actor ? 403 : 401, 'Access denied')
  }
  const id = request.nextUrl.searchParams.get('id') ?? ''
  if (!uuid.test(id)) return fail(400, 'Invalid job')
  if (request.method !== 'GET' && (request.headers.get('origin') !== request.nextUrl.origin ||
    request.headers.get('sec-fetch-site') === 'cross-site')) return fail(403, 'Invalid origin')

  const job = await db.from('jobs').select('id').eq('id', id).maybeSingle()
  if (job.error) return fail(500, 'Unable to load job')
  if (!job.data) return fail(404, 'Job not found')

  if (request.method === 'DELETE') {
    const member = request.nextUrl.searchParams.get('member') ?? ''
    if (!uuid.test(member)) return fail(400, 'Invalid member')
    const result = await db.from('job_team_members').delete().eq('job_id', id).eq('id', member)
    return result.error ? fail(500, 'Unable to remove member') : NextResponse.json({ saved: true })
  }

  const [workers, users, members] = await Promise.all([
    db.from('workshop_workers').select('id,full_name,worker_code').eq('is_active', true).order('full_name'),
    db.from('app_users').select('id,full_name,role').eq('status', 'approved').in('role', ['admin','manager']).order('full_name'),
    db.from('job_team_members').select('id,worker_id,user_id,duty').eq('job_id', id).order('assigned_at')
  ])
  if (workers.error || users.error) return fail(500, 'Unable to load people')
  const people = [
    ...workers.data.map(w => ({ key:'worker/'+w.id, name:w.full_name, role:w.worker_code })),
    ...users.data.map(u => ({ key:'user/'+u.id, name:u.full_name, role:u.role }))
  ]
  const pending = members.error?.code === 'PGRST205'
  if (members.error && !pending) return fail(500, 'Unable to load team')
  if (request.method === 'GET') {
    return NextResponse.json({ people, pending, members: (members.data ?? []).map(m => ({
      id:m.id, key:m.worker_id ? 'worker/'+m.worker_id : 'user/'+m.user_id, duty:m.duty
    })) }, { headers:{ 'Cache-Control':'private, no-store' } })
  }
  if (pending) return fail(503, 'Job team migration required')
  const body = await request.json().catch(() => null)
  if (!Array.isArray(body) || !body.length || body.length > people.length ||
      body.some(m => !duties.includes(m?.duty) || !people.some(p => p.key === m.key)) ||
      new Set(body.map(m => m.key)).size !== body.length) return fail(400, 'Invalid selection')
  const rows = body.map(m => {
    const [type, person] = m.key.split('/')
    return {
      job_id:id, assigned_by:actor.id, duty:m.duty,
      worker_id:type === 'worker' ? person : null,
      user_id:type === 'user' ? person : null
    }
  })
  const result = await db.from('job_team_members').insert(rows)
  if (result.error?.code === '23505') return fail(409, 'Already assigned')
  return result.error ? fail(500, 'Unable to assign team') : NextResponse.json({ saved:true })
}

export { handle as GET, handle as POST, handle as DELETE }
