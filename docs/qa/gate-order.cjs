// Run with localhost:3000 open, Chrome, playwright-core and @electric-sql/pglite.
// All API requests are intercepted. Only in-memory PostgreSQL receives writes.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright-core')
const { PGlite } = require('@electric-sql/pglite')

async function test(db, browser) {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table app_users(id uuid primary key);
    create table customers(id uuid primary key, is_active boolean default true);
    create table job_types(id uuid primary key, is_active boolean default true);
    create table products(id uuid primary key);
    create table workshop_bank_accounts(id uuid primary key, is_active boolean);
    insert into workshop_bank_accounts values(gen_random_uuid(),true);
    insert into customers(id) values(gen_random_uuid());
    insert into job_types(id) values(gen_random_uuid());
    insert into app_users values(gen_random_uuid());
  `)
  for (const file of ['20261213003000_workshop_jobs', '20261213011000_workshop_quotations', '20261213013000_workshop_invoices', '20261215000300_customer_advances']) {
    await db.exec(fs.readFileSync(path.join(__dirname, '../../supabase/migrations', file + '.sql'), 'utf8'))
  }
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows
  const one = async (sql, args) => (await rows(sql, args))[0]
  const customer = { ...await one('select * from customers'), name: 'QA Customer' }
  const type = { ...await one('select * from job_types'), name: 'Steel gate' }
  const user = { ...await one('select * from app_users'), username: 'qa', role: 'manager', ui_language: 'en' }
  const p = await browser.newPage({ viewport: { width: 1366, height: 820 } })
  p.setDefaultTimeout(6000)
  const errors = []
  p.on('pageerror', err => errors.push(err.message))

  async function api(request) {
    const url = new URL(request.url())
    const body = request.postDataJSON()
    switch (url.pathname) {
      case '/api/auth/me': return { user }
      case '/api/dashboard': return {}
      case '/api/customer-advances': {
        if (body) {
          const args = [body.request_id,body.job_id,body.customer_id,body.amount,body.payment_date,
            body.payment_method,body.bank_account_id || null,body.reference_number,body.notes,user.id]
          const sql = 'select record_customer_advance($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) id'
          const result = await one(sql,args)
          assert.equal((await one(sql,args)).id,result.id)
          return result
        }
        const job = await one('select * from jobs where id=$1', [url.searchParams.get('job_id')])
        return { job:{ ...job, customers:customer }, issued:false,
          advances:(await rows('select * from customer_advances')).map(a=>({...a,customers:customer})) }
      }
      case '/api/customers': return { customers: [customer] }
      case '/api/job-types': return { job_types: [type] }
      case '/api/quotations':
        if (url.searchParams.has('job_id')) return { quotation: await one(`select q.*,
          (select json_agg(i) from quotation_items i where i.quotation_id=q.id) quotation_items
          from quotations q where q.job_id=$1 and q.status='CONVERTED'`, [url.searchParams.get('job_id')]) }
        if (!body) return { quotations: await rows(`select q.*, row_to_json(j) jobs,
          (select json_agg(i) from quotation_items i where i.quotation_id=q.id) quotation_items
          from quotations q left join jobs j on j.id=q.job_id`) }
        if (body.action === 'convert') return one('select convert_quotation_to_job($1,$2) job_id', [body.id,user.id])
        if (body.status) {
          await rows('update quotations set status=$1 where id=$2', [body.status,body.id])
          return {}
        }
        return one('select create_workshop_quotation($1,$2,$3,$4,$5,$6,$7,$8,$9) id',
          [body.title,body.customer_id,body.job_type_id,body.description,body.valid_until,
            body.discount_amount,body.notes,JSON.stringify(body.items),user.id])
      case '/api/jobs': {
        const page = Number(url.searchParams.get('page'))
        const jobs = page === 1 ? Array.from({ length: 50 }, (_, i) =>
          ({ id: String(i), job_code: 'OTHER-' + i, title: 'Other job', status: 'PLANNED' }))
          : await rows('select * from jobs')
        return { jobs, page_size: 50, total: 51 }
      }
      case '/api/invoices':
        if (!body) return { invoices: await rows(`select i.*, i.invoice_date::text as invoice_date,
          (select json_agg(e) from invoice_events e where e.invoice_id=i.id) invoice_events,
          i.due_date::text as due_date, coalesce((select json_agg(p)
          from invoice_payments p where p.invoice_id=i.id),'[]') invoice_payments,
          (select json_agg(l) from invoice_items l where l.invoice_id=i.id) invoice_items
          from invoices i order by created_at desc`) }
        if (body.action === 'issue') return one('select issue_workshop_invoice($1,$2)', [body.id,user.id])
        if (body.action === 'void') return one('select void_workshop_invoice($1,$2)', [body.id,user.id])
        if (body.action === 'record_payment') return one('select record_workshop_invoice_payment($1,$2,$3,$4,$5,$6,$7)',
          [body.invoice_id,body.amount,body.payment_date,body.payment_method,body.reference_number,body.notes,user.id])
        return one('select create_workshop_invoice($1,$2,$3,$4,$5,$6,$7) id',
          [body.job_id,body.invoice_date,body.due_date,body.discount_amount,body.notes,JSON.stringify(body.items),user.id])
      default: throw Error(url.pathname)
    }
  }

  await p.route('**/api/**', async route => {
    try { await route.fulfill({ json: await api(route.request()) }) }
    catch (err) {
      console.error(err.message)
      errors.push(err.message)
      await route.fulfill({ status: 400, json: { error: err.message } })
    }
  })
  const click = name => p.getByRole('button', { name, exact: true }).first().click()
  const label = name => p.getByLabel(name, { exact: true })
  async function lines() {
    await label('Line description').first().fill('Gate panels')
    await label('Quantity').first().fill('2')
    await label('Unit price LKR').first().fill('50000')
    await click('+ Add line')
    await label('Line description').last().fill('Fabrication labour')
    await label('Unit price LKR').last().fill('25000')
    await label('Discount (LKR)').fill('5000')
    await p.locator('form').getByText(/^Total:.*120,000.00/).waitFor()
  }
  async function totals(billed, due) {
    for (const [title, value] of [['Invoiced amount', billed], ['Outstanding invoices', due]]) {
      const card = p.getByText(title, { exact: true }).locator('..')
      assert.equal((await card.innerText()).match(/[\d,.]+$/)?.[0], value)
    }
  }
  await p.goto('http://localhost:3000/')
  await click('Quotations')
  await p.getByText('No quotations have been created yet.').waitFor()
  await click('+ New quotation')
  await label('Quotation title *').fill('QA double gate')
  await p.getByRole('combobox', { name: 'Customer *' }).selectOption(customer.id)
  await p.getByRole('combobox', { name: 'Job type *' }).selectOption(type.id)
  await lines()
  await label('Line type').last().selectOption('LABOUR')
  await click('Save quotation')
  await click('Mark sent')
  await click('Approve')
  await click('Create job')
  await p.getByText(/Job created JOB-/).waitFor()
  const job = await one('select * from jobs')
  assert.equal(Number(job.estimated_amount), 120000)
  assert.equal(job.customer_id, customer.id)
  assert.equal(job.status, 'PLANNED')
  const quote = await one('select * from quotations')
  assert.equal(quote.status, 'CONVERTED')
  assert.equal(quote.job_id, job.id)
  const retry = await one('select convert_quotation_to_job($1,$2) id', [quote.id,user.id])
  assert.equal(retry.id, job.id)
  assert.equal((await rows('select id from jobs')).length, 1)
  console.log('PASS quotation, approval and job conversion')
  await click('Invoices & Payments')
  const advance = process.argv.includes('--advance')
  if (advance) {
    await click('+ Record advance')
    await p.locator('dialog select').first().selectOption(job.id)
    await label('Payment amount (LKR) *').fill('50000')
    await click('Save advance')
    await p.getByText('Advance saved.').waitFor()
    await p.evaluate(() => { window.print = () => { window.ready = true } })
    await click('Print receipt')
    await p.waitForFunction(() => window.ready)
    await p.emulateMedia({media:'print'})
    assert.match(await p.locator('body').innerText(),/ADV-1/)
    assert.ok((await p.pdf({preferCSSPageSize:true})).length > 10000)
    await p.emulateMedia({media:'screen'})
    await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
    await click('Close')
    await rows("select record_customer_advance(gen_random_uuid(),$1,$2,20000,current_date,'BANK_TRANSFER',id,null,null,$3) from workshop_bank_accounts",[job.id,customer.id,user.id])
    await assert.rejects(rows("select record_customer_advance(gen_random_uuid(),$1,$2,50001,current_date,'CASH',null,null,null,$3)",[job.id,customer.id,user.id]),/exceed/)
  }
  for (const action of ['Void', 'Issue']) {
    await click('+ Create invoice')
    await click('Load older jobs')
    await p.getByRole('combobox', { name: 'Workshop job *' }).selectOption(job.id)
    if (action === 'Void') await lines()
    else {
      await click('Use quotation')
      assert.equal(Number(await label('Discount (LKR)').inputValue()), 5000)
      assert.equal(await label('Line description').count(), 2)
      await p.locator('form').getByText(/^Total:.*120,000.00/).waitFor()
    }
    await click('Save draft invoice')
    await p.getByRole('button', { name: 'Issue', exact: true }).waitFor()
    await totals('0.00', '0.00')
    await click(action)
    await p.getByText(action === 'Void' ? 'VOID' : advance ? 'PARTIAL' : 'ISSUED', { exact: true }).waitFor()
  }
  if (advance) {
    await totals('120,000.00','50,000.00')
    await p.getByText(/ADV-1/).waitFor()
    assert.equal((await rows('select * from invoice_payments')).length,0)
    assert.equal(Number((await one("select customer_advance_total('2000-01-01','2100-01-01') total")).total),70000)
    await click('Record payment')
    await p.locator('form').getByRole('button',{name:'Record payment'}).click()
    await p.getByText('PAID',{exact:true}).waitFor()
    await totals('120,000.00','0.00')
    assert.deepEqual(errors,[])
    console.log('PASS advance receipt, retry, cap, bank advance, allocation and settlement')
    return
  }
  await totals('120,000.00','120,000.00')
  const invoice = await one("select id from invoices where status='ISSUED'")
  await assert.rejects(
    rows("select record_workshop_invoice_payment($1,120001,current_date,'CASH',null,null,$2)", [invoice.id,user.id]),
    /exceeds the outstanding/
  )
  console.log('PASS older job, draft, void, issue and totals')
  for (const [amount, status, due] of [['50000','PARTIAL','70,000.00'],['70000','PAID','0.00']]) {
    await click('Record payment')
    const input = label('Payment amount (LKR) *')
    await input.fill('120001')
    assert.ok(await input.evaluate(el => el.validity.rangeOverflow))
    await input.fill(amount)
    await p.locator('form').getByRole('button', { name: 'Record payment' }).click()
    await p.getByText(status, { exact: true }).waitFor()
    await totals('120,000.00',due)
  }
  assert.equal((await rows('select * from invoice_payments')).length, 2)
  assert.deepEqual(errors, [])
  console.log('PASS overpayment check, partial payment and settlement')
}

async function run() {
  const db = new PGlite()
  const browser = await chromium.launch({ channel: 'chrome' })
  try { await test(db, browser) }
  finally { await browser.close(); await db.close() }
}
run().catch(err => { console.error(err.stack); process.exitCode = 1 })
