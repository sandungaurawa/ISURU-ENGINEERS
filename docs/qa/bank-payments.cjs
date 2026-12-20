// Uses the same temporary PGlite dependency as gate-order.cjs.
const { PGlite } = require('@electric-sql/pglite')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

async function test(db) {
  const migrate = file => db.exec(fs.readFileSync(path.join(__dirname, '../../supabase/migrations', file + '.sql'), 'utf8'))
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create table app_users(id uuid primary key);
    create table suppliers(id uuid primary key);
    create table customers(id uuid primary key);
    create table jobs(id uuid primary key, customer_id uuid, status text);
    insert into customers values(gen_random_uuid());
    insert into jobs select gen_random_uuid(),id,'PLANNED' from customers;
  `)
  await migrate('20261213012000_workshop_expenses')
  await migrate('20261213013000_workshop_invoices')
  await migrate('20261213014000_workshop_labour_payroll')
  await db.exec(`
    insert into workshop_workers(worker_code,full_name,daily_rate) values('W01','QA Worker',500);
    insert into payroll_runs(period_start,period_end,gross_total,net_total) values('2020-01-01','2020-01-31',500,500);
    insert into payroll_lines(payroll_run_id,worker_id,paid_days,gross_amount,net_amount)
      select r.id,w.id,1,500,500 from payroll_runs r, workshop_workers w;
    insert into invoices(invoice_number,job_id,customer_id,status,subtotal,total_amount)
      select 'INV1',id,customer_id,'ISSUED',500,500 from jobs;
    insert into expenses(expense_number,description,category,amount) values('E1','QA expense','OTHER',500);
    select record_workshop_invoice_payment(id,10,current_date,'OTHER',null,null,null) from invoices;
  `)
  await migrate('20261215000200_workshop_bank_accounts')
  const scalar = async sql => Object.values((await db.query(sql)).rows[0])[0]
  await db.exec('set role authenticated')
  await assert.rejects(scalar('select * from workshop_bank_accounts'), /permission denied/)
  await db.exec('set role service_role')
  const insert = "insert into workshop_bank_accounts(bank_name,branch,account_holder,account_number) values('Bank','Main','Workshop','00123456')"
  const bank = await scalar(insert + ' returning id')
  await assert.rejects(scalar(insert), /duplicate key/)
  assert.equal(await scalar('select last_four from workshop_bank_accounts'), '3456')
  await db.exec('reset role')
  const transfer = (kind, table) => scalar(`select record_workshop_bank_transfer('${kind}',id,'${bank}',50,current_date,null,null,null) from ${table}`)
  for (const [kind, table, items] of [
    ['invoice','invoices','invoice_payments'], ['expense','expenses','expense_payments'],
    ['advance','workshop_workers','worker_advances'], ['payroll','payroll_lines','payroll_payments'],
  ]) {
    const id = await transfer(kind, table)
    assert.equal(await scalar(`select bank_account_id from ${items} where id='${id}'`),bank)
  }
  const invoice = method => scalar(`select record_workshop_invoice_payment(id,10,current_date,'${method}',null,null,null) from invoices`)
  await invoice('CASH')
  for (const method of ['OTHER','CARD','CHEQUE','BANK_TRANSFER']) {
    await assert.rejects(invoice(method), /Select/)
  }
  await db.exec('update workshop_bank_accounts set is_active=false')
  await assert.rejects(transfer('invoice','invoices'), /active bank account/)
  assert.equal(Number(await scalar('select paid_amount from invoices')),70)
  assert.equal(await scalar("select count(*) from invoice_payments where payment_method='OTHER'"),1)
  console.log('PASS account permissions, duplicates, four transfer flows, cash, legacy data and rollback')
}

const db = new PGlite()
test(db).catch(err => { console.error(err.message); process.exitCode = 1 }).finally(() => db.close())
