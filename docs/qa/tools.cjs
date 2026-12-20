// Run with NODE_PATH pointing at the local PGlite and playwright-core dependencies.
const { PGlite } = require('@electric-sql/pglite')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const admin = randomUUID(),
  manager = randomUUID(),
  staff = randomUUID()
const db = new PGlite()
const query = async (sql, args = []) => (await db.query(sql, args)).rows
const post = async (body, id = manager) =>
  (await query('select record_tool_event($1,$2) as id', [id, JSON.stringify(body)]))[0].id
async function run() {
  await db.exec(`
    create role service_role; create role authenticated; create role anon;
    create table app_users(id uuid primary key, username text, role text, status text default 'approved', must_change_password boolean default false);
    insert into app_users(id,username,role) values ('${admin}','owner','admin'),('${manager}','lead','manager'),('${staff}','staff','staff');
    create table admin_account_audit(id bigint generated always as identity, actor_id uuid,actor_username text,
      target_id uuid,target_label text,action text constraint workshop_audit_action_check check (action in ('login')),
      old_values jsonb,new_values jsonb);
  `)
  await db.exec(
    fs.readFileSync(
      __dirname + '/../../supabase/migrations/20261217000100_tool_management.sql',
      'utf8',
    ),
  )
  const category = { action: 'category', name: 'QA equipment' }
  await assert.rejects(post(category), /Access denied/)
  const category_id = await post(category, admin)
  const register = {
    action: 'register',
    name: 'QA Angle Grinder',
    category_id,
    registration_id: randomUUID(),
  }
  await assert.rejects(post(register, staff), /Access denied/)
  const tool_id = await post(register)
  await assert.rejects(post(register), /duplicate key/)
  const issue = {
    action: 'issue',
    tool_id,
    version: 1,
    condition: 'Good',
    status: 'AT_WORKSITE',
    event_date: '2026-01-01',
  }
  const result = await Promise.allSettled([post(issue), post(issue)])
  assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1)
  await assert.rejects(post({ ...issue, version: 2 }), /Invalid tool movement/)
  await db.exec(
    fs.readFileSync(
      __dirname + '/../../supabase/migrations/20261217000200_tool_service.sql',
      'utf8',
    ),
  )
  assert.equal((await query('select status from tools'))[0].status, 'AT_WORKSITE')
  const back = {
    ...issue,
    action: 'return',
    version: 2,
    condition: 'Cable damaged',
    status: 'DAMAGED',
    event_date: '2026-01-02',
  }
  await assert.rejects(post({ ...back, event_date: '2025-12-31' }), /movement date/)
  await post(back)
  await assert.rejects(post({ ...back, version: 3 }), /Invalid tool movement/)
  await assert.rejects(
    post({ ...issue, version: 3, event_date: back.event_date }),
    /Invalid tool movement/,
  )
  const [tool] = await query('select * from tools')
  assert.equal(tool.status, 'DAMAGED')
  assert.equal(tool.condition, 'Cable damaged')
  assert.match(tool.code, /^TL-[A-F0-9]{8}$/)
  await db.exec(
    fs.readFileSync(__dirname + '/../../supabase/migrations/20261217000300_tool_codes.sql', 'utf8'),
  )
  assert.deepEqual(await query('select code,legacy_code from tools'), [
    { code: 'TL-AG-001', legacy_code: tool.code },
  ])
  assert.deepEqual(
    (await query('select action from tool_transactions order by version')).map((x) => x.action),
    ['register', 'issue', 'return'],
  )
  assert.deepEqual(
    (await query('select action from admin_account_audit order by id')).map((x) => x.action),
    ['tool_category', 'tool_register', 'tool_issue', 'tool_return'],
  )
  console.log('Tool SQL checks passed without jobs, workers or material tables')
  if (process.argv.includes('--ui')) await require('./tool-ui.cjs')(query, manager)
  for (const suffix of ['02', '03']) {
    const id = await post({ ...register, name: 'Angle Grinder', registration_id: randomUUID() })
    assert.equal(
      (await query('select code from tools where id=$1', [id]))[0].code,
      'TL-AG-0' + suffix,
    )
  }
  await query('delete from app_users where id=$1', [manager])
  assert.equal(
    (await query('select actor_name from tool_transactions where actor_id=$1', [manager]))[0]
      .actor_name,
    'lead',
  )
}
run()
  .catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
  .finally(() => db.close())
