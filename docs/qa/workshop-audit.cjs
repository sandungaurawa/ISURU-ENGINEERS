// Run with the temporary PGlite dependency documented in README.md.
const { PGlite } = require('@electric-sql/pglite')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

async function test(db) {
  const migrate = name => db.exec(fs.readFileSync(path.join(__dirname, '../../supabase/migrations', name + '.sql'), 'utf8'))
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows
  const scalar = async (sql, args) => Object.values((await rows(sql, args))[0])[0]
  const audit = 'public.admin_account_audit'
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create table app_users(id uuid primary key default gen_random_uuid(), username text, role text,
      status text default 'approved', must_change_password boolean default false, password_hash text, updated_at timestamptz);
    create table app_sessions(user_id uuid,token_hash text,revoked_at timestamptz);
    create table customers(id uuid primary key default gen_random_uuid());
    create table job_types(id uuid primary key default gen_random_uuid());
    create table products(id uuid primary key default gen_random_uuid(), sku text,name text,description text,
      cost_price numeric,is_active boolean default true, updated_at timestamptz, private_data text);
    create table inventory_transactions(id uuid default gen_random_uuid(),transaction_code text,
      transaction_type text, status text, created_by uuid, reference_number text, notes text);
    create table stock_movements(product_id uuid,previous_quantity numeric,new_quantity numeric,
      quantity numeric,movement_type text,created_by uuid,notes text);
    insert into app_users(username,role) values('owner','admin'),('operator','manager'),('worker','staff');
    insert into customers default values; insert into job_types default values;
    grant select,insert,update,delete on products to service_role;
  `)
  await migrate('20261213003000_workshop_jobs')
  await migrate('20261215000100_admin_account_audit')
  const actor = await scalar("select id from app_users where username='operator'")
  const owner = await scalar("select id from app_users where username='owner'")
  const worker = await scalar("select id from app_users where username='worker'")
  const adminAction = (action, user = owner) => scalar('select admin_account_action($1,$2,$3,$4)',[user,worker,action,'x'.repeat(60)])
  assert.equal(await adminAction('reset_password'),'ok')
  await migrate('20261215000400_workshop_audit_log')
  await rows("insert into app_sessions(user_id,token_hash) values ($1,'secret-session-token')",[worker])
  await rows("update app_users set password_hash='secret-password-hash',must_change_password=false where id=$1",[worker])
  assert.equal(await adminAction('reset_password'),'ok')
  assert.equal(await adminAction('delete_account',actor),'forbidden')
  assert.equal(await adminAction('delete_account'),'ok')
  assert.equal(await adminAction('delete_account'),'missing')
  await db.exec('set role service_role')
  await scalar("select set_config('request.headers',$1,false)",[JSON.stringify({'x-workshop-actor':actor})])
  const product = await scalar("insert into products(sku,name,cost_price,private_data) values('G1','Gate panel',100,'secret-extra') returning id")
  await db.exec(`
    update products set cost_price=150,description='Steel',updated_at=now();
    update products set updated_at=now();
    update products set is_active=false;
    update products set is_active=true;
    delete from products;
    reset role;
  `)
  await rows("insert into jobs(job_code,title,customer_id,job_type_id,created_by) select 'JOB1','Gate',c.id,j.id,$1 from customers c,job_types j",[actor])
  await rows("insert into inventory_transactions(transaction_code,transaction_type,status,created_by) values('REV-1','ADJUSTMENT','POSTED',$1),('R-1','RECEIPT','POSTED',$1)",[actor])
  await rows("insert into stock_movements values($1,10,8,2,'OUT',$2,'REV-1')",[product,actor])
  const events = await rows('select * from '+audit+' order by id')
  assert.deepEqual(events.map(e=>e.action),[
    'reset_password','login','change_password','reset_password','delete_account',
    'material_created','material_updated','material_deactivated','material_reactivated','material_deleted',
    'job_created','stock_adjustment','stock_movement',
  ])
  assert.deepEqual(events[6].old_values,{cost_price:100,description:null})
  assert.deepEqual(events[6].new_values,{cost_price:150,description:'Steel'})
  assert.equal(events[9].old_values.name,'Gate panel')
  assert.equal(events[12].old_values.quantity,10)
  assert.equal(events[12].new_values.quantity,8)
  for (const e of events.slice(5)) assert.equal(e.actor_username,'operator')
  for (const e of events.slice(1,3)) assert.equal(e.actor_id,worker)
  assert.equal(events[4].actor_id,owner)
  assert.equal(events[4].target_username,'worker')
  assert.doesNotMatch(JSON.stringify(events),/secret-|xxxxxxxxxx|password_hash|token_hash/)
  console.log('PASS event order, old/new values, actors, snapshots, no-op suppression, secret exclusion')
  for (const role of ['anon','authenticated','service_role']) {
    await db.exec('set role '+role)
    if (role !== 'service_role') {
      await assert.rejects(rows('select * from '+audit),/permission denied/)
      await assert.rejects(adminAction('reset_password'),/permission denied/)
    } else assert.equal((await rows('select * from '+audit)).length,events.length)
    for (const query of ['delete from '+audit, 'truncate '+audit,
      "update "+audit+" set actor_username='fake'", 'insert into '+audit+' default values']) {
      await assert.rejects(rows(query),/permission denied/)
    }
    await db.exec('reset role')
  }
  console.log('PASS ordinary roles denied access and service_role cannot rewrite history')
  await db.exec('alter table '+audit+' add constraint simulate_failure check(false) not valid')
  await assert.rejects(rows("insert into products(sku,name) values ('G2','Failed')"),/simulate_failure/)
  assert.equal(await scalar('select count(*) from products'),0)
  console.log('PASS audit failure rolls back material creation')
}

const db = new PGlite()
test(db).catch(error => { console.error(error.stack); process.exitCode=1 }).finally(()=>db.close())
