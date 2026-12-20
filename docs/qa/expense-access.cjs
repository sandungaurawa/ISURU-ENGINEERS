// Run against localhost only. No credentials or persistent writes.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const web = path.resolve(__dirname, '../../apps/web')
const webRequire = require('node:module').createRequire(path.join(web, 'package.json'))
const ts = webRequire('typescript')
const { chromium } = require('playwright-core')
const base = 'http://localhost:3000'
const expense = {
  id: 'expense', expense_number: 'CHECK-01', description: 'Local test transport',
  expense_date: '2026-12-17', category: 'TRANSPORT', amount: 500, paid_amount: 200,
  payment_status: 'PARTIAL', expense_payments: [{ id: 'payment', payment_date: '2026-12-17', payment_method: 'CASH', amount: 200 }],
}

// Exercise the real route and session helper with isolated cookie and database adapters.
function load(file, imports) {
  const code = ts.transpile(fs.readFileSync(path.join(web, file), 'utf8'), {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  })
  const exports = {}
  new Function('require', 'exports', code)(name => imports[name] ?? webRequire(name), exports)
  return exports
}

async function checks(browser, role, width) {
  const user = role === 'anonymous' ? null : {
    id: 'local', username: 'Reader', status:'approved', role: role === 'temporary' ? 'admin' : role,
    must_change_password: role === 'temporary', ui_language: 'en',
  }
  const allowed = ['admin', 'manager'].includes(role)
  const status = allowed ? 200 : ['anonymous', 'temporary'].includes(role) ? 401 : 403
  let reads = 0
  const db = {
    from(table) {
      if (table === 'expenses') reads++
      else assert.equal(table, 'app_sessions')
      return this
    },
    select(){return this}, eq(){return this}, is(){return this}, gt(){return this}, order(){return this},
    maybeSingle(){return {data:{app_users:user}}}, limit(){return {data:[expense]}},
  }
  const imports = {
    'server-only': {},
    'next/server': {...webRequire('next/server'), connection: async()=>{}},
    'next/headers': {cookies:async()=>({get:()=>user ? {value:'fixture'} : undefined})},
    '@/lib/supabase/admin': {supabaseAdmin:db},
    './supabase/admin': {supabaseAdmin:db},
  }
  imports['@/lib/auth/session'] = load('lib/auth/session.ts', imports)
  imports['@/lib/expenseAccess'] = load('lib/expenseAccess.ts', imports)
  imports['@/lib/payments'] = load('lib/payments.ts', imports)
  const api = load('app/api/expenses/route.ts', imports)
  const response = await api.GET()
  assert.equal(response.status, status)
  const data = await response.json()
  assert.equal(reads, allowed ? 1 : 0)
  if (allowed) assert.deepEqual(data.expenses, [expense])
  else assert.deepEqual(Object.keys(data), ['error'])
  const post = await api.POST(new (webRequire('next/server').NextRequest)(base+'/api/expenses', {
    method:'POST',body:'{}',headers:{Origin:base},
  }))
  assert.equal(post.status, allowed ? 400 : status)
  const page = await browser.newPage({viewport:{width,height:840}})
  page.setDefaultTimeout(10000)
  const errors = []
  let requests = 0
  page.on('pageerror', error=>errors.push(error.message))
  await page.addInitScript(()=>localStorage.setItem('isuru.nav.v1.local', JSON.stringify({pins:['expenses'],visits:['expenses']})))
  await page.route('**/api/**', route=>{
    const key = new URL(route.request().url()).pathname
    if (key === '/api/expenses') requests++
    const fixtures = {
      '/api/auth/me':{user}, '/api/dashboard':{openJobs:1,activeCustomers:1,activeMaterials:1},
      '/api/expenses':data, '/api/jobs':{jobs:[]}, '/api/suppliers':{suppliers:[]}, '/api/auth/logout':{},
    }
    return route.fulfill({json:fixtures[key] ?? {}})
  })
  await page.goto(base+'/?section=expenses')
  if (allowed) {
    await page.getByText('CHECK-01').waitFor()
    const text = await page.locator('main').innerText()
    for (const amount of ['500.00','200.00','300.00']) assert(text.includes(amount))
    assert(requests > 0)
  } else {
    if (status === 401) await page.locator('input[type=password]').first().waitFor()
    else {
      await page.getByText('Welcome, Reader!').waitFor()
      if (width > 800) await page.getByLabel('Search menu').fill('Expenses')
      assert.equal(await page.getByText('Expenses',{exact:true}).count(),0)
    }
    assert.equal(requests,0)
  }
  if (width > 800 && status !== 401) {
    await page.getByLabel('Logout').click()
    await page.locator('input[type=password]').first().waitFor()
  }
  assert.deepEqual(errors,[])
  await page.close()
  console.log(role,width,'PASS')
}

async function main(){
  const browser = await chromium.launch({channel:'chrome',headless:true})
  try {
    for (const role of ['staff','cashier','manager','admin','temporary','anonymous']) {
      for (const width of [1366,390]) await checks(browser,role,width)
    }
  } finally {
    await browser.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
