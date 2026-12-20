// Browser check with local API fixtures. No customer data or shared database required.
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')

async function run(browser) {
  const page = await browser.newPage()
  page.setDefaultTimeout(6000)
  const base = 'http://localhost:3000'
  const endpoint = base + '/api/admin/users?view=audit'
  for (const method of ['GET','PATCH','DELETE']) {
    const response = await page.request.fetch(endpoint, {method})
    assert.ok([403,405].includes(response.status()), method + ' returned ' + response.status())
  }
  let role = 'admin'
  const entry = {
    id:2, actor_username:'manager1', occurred_at:'2026-12-15T10:15:00Z',
    target_label:'G1 · Steel panel', action:'material_updated',
    old_values:{cost_price:1200},new_values:{cost_price:1300},
  }
  await page.route('**/api/**',route=>{
    const url = new URL(route.request().url())
    let json = {}
    if (url.pathname === '/api/auth/me') json = {user:{id:role,username:'QA',role,ui_language:'en'}}
    if (url.searchParams.get('view') === 'audit') {
      assert.equal(role, 'admin')
      assert.equal(route.request().method(),'GET')
      const older = url.searchParams.get('before') === '2'
      json = older ? {entries:[{id:1, actor_username:'staff1', target_username:'staff1',
        occurred_at:entry.occurred_at, action:'login'}],more:false}
        : {entries:[entry],more: !url.searchParams.get('action')}
    }
    return route.fulfill({json})
  })
  await page.goto(base+'/?section=audit-log')
  await page.getByText('View details').click()
  await page.getByText('1200',{exact:true}).waitFor()
  await page.getByText('1300',{exact:true}).waitFor()
  await page.getByText('Load older entries').click()
  await page.locator('tbody').first().getByText('User login').waitFor()
  await page.getByLabel('Action',{exact:true}).selectOption('material_updated')
  await page.getByText('View details').waitFor()
  assert.equal(await page.locator('main tbody').getByText('User login').count(),0)
  assert.equal(await page.locator('main').getByRole('button',{name:/edit|delete/i}).count(),0)
  for (role of ['staff','cashier','manager']) {
    await page.reload()
    await page.locator('aside input').fill('audit')
    await page.getByText('No matching pages').waitFor()
    assert.equal(await page.locator('main table').count(),0)
  }
  console.log('PASS unauthenticated GET/PATCH/DELETE, audit navigation, details, paging and filter')
}

async function main() {
  const browser = await chromium.launch({channel:'chrome'})
  try { await run(browser) } finally { await browser.close() }
}
main().catch(err=>{console.error(err.message);process.exitCode=1})
