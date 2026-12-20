// SQL regression test. Uses no credentials or external records.
const { PGlite } = require('@electric-sql/pglite')
const { readFileSync } = require('node:fs')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')

async function run(db) {
  const actor = randomUUID()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table app_users(id uuid, status text, role text);
    insert into app_users values ('${actor}','approved','manager');
    create table suppliers(id uuid primary key, is_active boolean);
    create table inventory_transactions(id uuid default gen_random_uuid(),transaction_code text,
      transaction_type text,transaction_date timestamptz,reference_number text,status text,notes text,created_by uuid);
    create table products(id uuid primary key, tracking_method text, unit text, cost_price numeric,
      length numeric, length_unit text, dimension_unit text, is_active boolean default true);
    create table inventory_balances(product_id uuid primary key,quantity numeric,updated_at timestamptz);
    create table stock_movements(product_id uuid,movement_type text,quantity numeric,
      previous_quantity numeric,new_quantity numeric,notes text,created_by uuid);
    create table inventory_transaction_items(transaction_id uuid,product_id uuid,movement_type text,
      quantity numeric,unit_cost numeric,notes text);
    create table material_usage_items(product_id uuid,quantity numeric);
    create table inventory_reservation_items(product_id uuid,remaining_quantity numeric);
  `)
  for (const name of ['20261212210500_material_receipts','20261216000200_purchase_units']) {
    await db.exec(readFileSync(__dirname+'/../../supabase/migrations/'+name+'.sql','utf8'))
  }
  for (const [pack,unit,factor,price] of [
    ['Packet','Piece',100,3000],['Box','Piece',25,2500],['Packet','Kg',5,3000],
    ['Bag','Kg',50,2000],['Bottle','Litre',0.5,200],['Tin','Litre',4,8000]
  ]) {
    const id = randomUUID()
    await db.query("insert into products(id,tracking_method,unit,cost_price,purchase_unit,units_per_purchase,purchase_price) values ($1,'BULK',$2,0,$3,$4,0)",[id,unit,pack,factor])
    const line = {product_id:id,purchase_unit:pack,stock_unit:unit,units_per_purchase:factor,quantity:4,unit_cost:price}
    const post = data => db.query('select post_pack_receipt(null,null,null,$1,$2)',[actor,JSON.stringify([data])])
    await post(line)
    await assert.rejects(post({...line,quantity:0.5}),/package quantity/)
    await assert.rejects(post({...line,units_per_purchase:factor+1}),/package quantity/)
    if (unit==='Piece') await assert.rejects(db.query('insert into material_usage_items values ($1,0.5)',[id]),/whole number/)
    const {rows:[row]}=await db.query('select quantity,cost_price from inventory_balances b join products p on p.id=b.product_id where p.id=$1',[id])
    assert.equal(Number(row.quantity),4*factor)
    assert.equal(Number(row.cost_price),price/factor)
  }
  const loose = randomUUID()
  await db.query("insert into products(id,tracking_method,unit,cost_price) values ($1,'BULK','Piece',100)",[loose])
  await db.query('select post_material_receipt(null,null,null,$1,$2)',[actor,JSON.stringify([{product_id:loose,quantity:25,unit_cost:100}])])
  const balance = await db.query('select quantity from inventory_balances where product_id=$1',[loose])
  assert.equal(Number(balance.rows[0].quantity),25)
  console.log('Six package conversions, direct pieces, stale settings and whole-piece checks passed')
}

const db = new PGlite()
run(db).catch(e=>{ console.error(e.message); process.exitCode=1 }).finally(()=>db.close())
