// SQL regression test. Uses no credentials or external records.
const { PGlite } = require('@electric-sql/pglite')
const { readFileSync } = require('node:fs')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')

async function run(db) {
  const actor = randomUUID()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table app_users(id uuid primary key, status text, role text);
    insert into app_users values ('${actor}','approved','manager');
    alter table app_users add column must_change_password boolean default false;
    create table suppliers(id uuid primary key,name text, is_active boolean);
    create table inventory_transactions(id uuid primary key default gen_random_uuid(),transaction_code text,
      transaction_type text,transaction_date timestamptz,reference_number text,status text,notes text,created_by uuid);
    create table products(id uuid primary key, tracking_method text, unit text, cost_price numeric,
      length numeric, length_unit text, dimension_unit text, is_active boolean default true);
    create table inventory_balances(product_id uuid primary key,quantity numeric,updated_at timestamptz);
    create table stock_movements(product_id uuid,movement_type text,quantity numeric,
      previous_quantity numeric,new_quantity numeric,notes text,created_by uuid);
    create table inventory_transaction_items(id uuid primary key default gen_random_uuid(),inventory_item_id uuid,length numeric,length_unit text,transaction_id uuid,product_id uuid,movement_type text,
      quantity numeric,unit_cost numeric,notes text);
    create table jobs(id uuid primary key,job_code text,status text);
    create table inventory_items(id uuid primary key default gen_random_uuid(),inventory_code text,product_id uuid,
    parent_item_id uuid,item_type text,original_length numeric,current_length numeric,length_unit text,quantity numeric,
    status text,unit_cost numeric,received_at timestamptz,location text);
    create table material_scrap(id uuid primary key default gen_random_uuid(),scrap_code text,product_id uuid,inventory_item_id uuid,transaction_id uuid,weight_kg numeric,status text,cost_per_kg numeric,selling_price_per_kg numeric,total_selling_value numeric,notes text,created_by uuid);
  `)
  for (const name of [
    '20261212210500_material_receipts',
    '20261213001000_material_receipt_corrections',
    '20261213004000_material_issues',
    '20261213005000_material_returns',
    '20261213006000_material_cutting',
    '20261213007000_material_usage',
    '20261213008000_scrap_management',
    '20261213009000_inventory_reservations',
    '20261216000200_purchase_units',
    '20261219000100_workshop_stock',
  ]) {
    await db.exec(readFileSync(__dirname + '/../../supabase/migrations/' + name + '.sql', 'utf8'))
  }
  const job = randomUUID(),
    product = randomUUID(),
    bulk = randomUUID(),
    supplier = randomUUID()
  const q = async (sql, args = []) => (await db.query(sql, args)).rows
  await q("insert into jobs values($1,'GATE','IN_PROGRESS')", [job])
  await q("insert into suppliers values ($1,'ABC Hardware',true)", [supplier])
  await q(
    "insert into products(id,tracking_method,unit,cost_price) values ($1,'INDIVIDUAL','Piece',4000),($2,'BULK','Piece',10)",
    [product, bulk],
  )
  async function receipt(product_id, quantity, length, cut = false) {
    await q('select receive_workshop_stock($1,null,null,$2,$3,$4,$5,$5)', [
      cut ? null : supplier,
      actor,
      JSON.stringify([
        { product_id, quantity, unit_cost: 100, ...(length ? { length, length_unit: 'ft' } : {}) },
      ]),
      cut ? 'Rack C' : null,
      cut,
    ])
  }
  await receipt(product, 10, 20)
  await receipt(product, 2, 8, true)
  await receipt(product, 1, 5.5, true)
  await receipt(product, 3, 3, true)
  await receipt(bulk, 400)
  const pieces = await q(
    'select id,current_length,opening_piece from inventory_items order by current_length',
  )
  const post = (payload, id = randomUUID()) =>
    q('select use_workshop_stock($1,$2,$3) id', [actor, id, JSON.stringify({ job, ...payload })])
  const payload = {
    product,
    pieces: [0, 1, 3, 4, 5, 6].map((i, j) => ({
      id: pieces[i].id,
      length: Number(pieces[i].current_length),
      unit: 'ft',
      cuts: [[3], [3], [5], [7], [7], [5]][j],
    })),
  }
  const bad = structuredClone(payload)
  bad.pieces[5].cuts = [30]
  await assert.rejects(post(bad), /exceed/)
  assert.equal((await q("select * from inventory_items where status='AVAILABLE'")).length, 16)
  const key = randomUUID()
  if (process.argv.includes('--ui')) await require('./workshop-ui.cjs')(q, actor, product, job)
  else assert.deepEqual(await post(payload, key), await post(payload, key))
  const stock = await q("select * from inventory_items where status='AVAILABLE'")
  assert.equal(
    stock.reduce((sum, x) => sum + Number(x.current_length), 0),
    200.5,
  )
  assert.equal(stock.filter((x) => x.location === 'Rack C').length, 4)
  const bar = stock.find((x) => Number(x.current_length) === 15)
  assert.equal(bar.location,null)
  assert.match((await q('select * from stock_sources($1)', [[bar.id]]))[0].source, /ABC Hardware/)
  await post({ product: bulk, quantity: 35 })
  assert.equal(
    Number(
      (await q('select quantity from inventory_balances where product_id=$1', [bulk]))[0].quantity,
    ),
    365,
  )
  await post({
    product,
    pieces: [{ id: bar.id, length: 15, unit: 'ft', cuts: [14], scrapKg: 0.2 }],
  })
  assert.equal((await q('select * from material_scrap')).length, 1)
  await post({ product, pieces: [{ id: pieces[2].id }] })
  console.log(
    'Workshop SQL passed: 230.5 ft to 200.5 ft, rollback, retry, sources, rack, usage, scrap',
  )
}
const db = new PGlite()
run(db)
  .catch((e) => {
    console.error(e.message, e.where)
    process.exitCode = 1
  })
  .finally(() => db.close())
