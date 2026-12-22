// Run from apps/web with node tests/workshop-access.mjs. No database connection.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import { createRequire } from 'node:module'
const resolveModule = createRequire(import.meta.url)
let role
const preferences = {
  revision: 1,
  staff_requests: true,
  job_progress: true,
  materials: false,
  tools: true,
  scrap: true,
  damage: true,
  admin_alerts: false,
  manager_alerts: true,
}
const queries = []
const db = {
  from(table) {
    const calls = []
    queries.push({ table, calls })
    const q = new Proxy(
      {},
      {
        get(_, name) {
          if (name === 'then') return (resolve) => resolve({ data: [] })
          return (...args) => {
            calls.push([name, ...args])
            if (name !== 'maybeSingle') return q
            if (table === 'app_sessions')
              return { data: { app_users: { id: 'me', role, status: 'approved' } } }
            if (table === 'workshop_preferences') return { data: preferences }
            if (table === 'staff_worker_links') return { data: { worker_id: 'mine' } }
            return { data: null }
          }
        },
      },
    )
    return q
  },
}
function load(path) {
  const { outputText } = ts.transpileModule(fs.readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  const get = (name) => {
    if (name === 'server-only') return {}
    if (name === 'next/headers') return { cookies: async () => ({ get: () => ({ value: 'fixture' }) }) }
    if (name === '@/lib/supabase/admin') return { supabaseAdmin: db }
    if (name === '@/lib/auth/session') return session
    return resolveModule(name)
  }
  new Function('exports', 'require', outputText)(exports, get)
  return exports
}
const session = load('lib/auth/session.ts')
const guide = load('app/api/admin/guide/route.ts')
const access = load('app/api/workshop-access/route.ts')
async function run() {
  for (role of ['admin', 'manager', 'staff', 'cashier']) {
    const getView = (view) => access.GET({ nextUrl: new URL('http://localhost/?view=' + view) })
    const post = (body) =>
      access.POST({ headers: new Headers({ 'content-type': 'application/json' }), json: async () => body })
    assert.equal((await getView('preferences')).status, role === 'admin' ? 200 : 403)
    assert.equal(
      (await post({ action: 'preferences', ...preferences })).status,
      role === 'admin' ? 200 : 403,
    )
    if (role === 'admin') {
      assert.equal((await post({ action: 'preferences', ...preferences, materials: 'false' })).status, 400)
      assert.equal((await (await getView('alerts')).json()).muted, true)
    }
    if (role === 'staff') {
      const kinds = (await (await getView('requests')).json()).kinds
      assert(!kinds.includes('Material use / return') && kinds.includes('Tool damage'))
      preferences.staff_requests = false
      assert.equal((await post({ action: 'request', kind: 'Tool damage', detail: 'test' })).status, 400)
      preferences.staff_requests = true
    }
    const res = await guide.GET()
    assert.equal(res.status, role === 'admin' ? 200 : 403)
    if (role === 'admin') {
      const { topics, flows } = await res.json()
      assert.equal(flows.length, topics.length + 1)
      assert(flows.every((f) => f.length === 2 && f.every((v) => v.includes('|'))))
    } else {
      assert.equal(
        (
          await access.POST({
            headers: new Headers({ 'content-type': 'application/json' }),
            json: async () => ({ action: 'link' }),
          })
        ).status,
        403,
      )
    }
    assert.equal(!!(await session.getCurrentUser()), ['admin', 'manager'].includes(role))
  }
  role = 'staff'
  for (const view of ['records', 'work', 'tools', 'stock', 'requests', 'catalogue']) {
    const r = await access.GET({ nextUrl: new URL('http://localhost/?view=' + view + '&worker_id=other') })
    assert.equal(r.status, 200)
  }
  for (const [table, key, id] of [
    ['staff_worker_links', 'user_id', 'me'],
    ['worker_attendance', 'worker_id', 'mine'],
    ['worker_advances', 'worker_id', 'mine'],
    ['payroll_lines', 'worker_id', 'mine'],
    ['workshop_requests', 'author_id', 'me'],
  ])
    assert(
      queries.find((q) => q.table === table)?.calls.some((c) => c.join() === 'eq,' + key + ',' + id),
      table,
    )
  for (const { table, calls } of queries.filter((q) =>
    ['jobs', 'tools', 'products', 'inventory_items'].includes(q.table),
  )) {
    assert.doesNotMatch(
      calls.find((c) => c[0] === 'select')[1],
      /\*|price|cost|notes|estimated_amount|customer/i,
      table,
    )
  }
  console.log('Workshop access checks passed')
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
