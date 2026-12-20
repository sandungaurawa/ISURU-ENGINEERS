const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const web = path.resolve(__dirname, '../../apps/web')
const dep = require('node:module').createRequire(path.join(web, 'package.json'))
const ts = dep('typescript')
function load(file, imports = {}) {
  const exports = {}
  new Function(
    'require',
    'exports',
    ts.transpile(fs.readFileSync(path.join(web, file), 'utf8'), {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    }),
  )((key) => imports[key] ?? dep(key), exports)
  return exports
}

module.exports = async function (query, actor, product, job) {
  const user = { id: actor, username: 'qa', role: 'manager', full_name: 'QA', ui_language: 'en' }
  const { NextRequest } = dep('next/server')
  const api = load('app/api/workshop-stock/route.ts', {
    '@/lib/auth/session': { getCurrentUser: async () => user },
    '@/lib/length': load('lib/length.ts'),
    '@/lib/supabase/admin': {
      supabaseAdmin: {
        rpc(name, args) {
          assert.equal(name, 'use_workshop_stock')
          return {
            async setHeader() {
              return {
                data: (
                  await query('select use_workshop_stock($1,$2,$3) id', [
                    args.p_actor,
                    args.p_request,
                    JSON.stringify(args.p_data),
                  ])
                )[0].id,
              }
            },
          }
        },
      },
    },
  })
  const base = 'http://localhost:3000'
  const browser = await require('playwright-core').chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ serviceWorkers: 'block' })
  page.setDefaultTimeout(6000)
  const m = {
    id: product,
    sku: 'BOX',
    name: 'MS Box Bar',
    category: 'Steel & Metal Sections',
    unit: 'Piece',
    tracking_method: 'INDIVIDUAL',
    current_stock: 16,
    reorder_level: 1,
  }
  try {
    await page.route('**/api/**', async (route) => {
      const r = route.request(),
        url = new URL(r.url()).pathname
      if (url === '/api/workshop-stock') {
        const result = await api.POST(
          new NextRequest(r.url(), { method: 'POST', headers: r.headers(), body: r.postData() }),
        )
        return route.fulfill({ status: result.status, json: await result.json() })
      }
      if (url === '/api/inventory/items') {
        const items = await query(
          "select i.*,s.source from inventory_items i left join lateral stock_sources(array[i.id]) s on true where status='AVAILABLE'",
        )
        return route.fulfill({
          json: {
            items: items.map((i) => ({
              ...i,
              item_type: i.opening_piece ? 'OFFCUT' : i.item_type,
            })),
          },
        })
      }
      return route.fulfill({
        json: {
          user,
          materials: [m],
          products: [m],
          receipts: [],
          suppliers: [],
          jobs: [{ id: job, job_code: 'GATE', title: 'Steel gate', status: 'IN_PROGRESS' }],
        },
      })
    })
    await page.goto(base + '/?section=inventory')
    const row = page.locator('main article').first()
    await row.getByText('MS Box Bar').click()
    await page.getByText(/230 ft 6 in/).waitFor()
    assert.equal(await page.getByText('Stock register').count(),0)
    await row.getByText('View full details').click()
    await row.getByText(/16.*All piece records|All piece records.*16/).waitFor()
    await row.getByText(/ABC Hardware/).first().waitFor()
    await page.setViewportSize({width:390,height:844})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await row.getByText('Hide details').click()
    await page.setViewportSize({width:1280,height:800})
    await row.getByText('Add Stock').click()
    await page
      .locator('#receipt-product-0 option[value="' + product + '"]')
      .waitFor({ state: 'attached' })
    assert.equal(await page.locator('#receipt-product-0').inputValue(), product)
    assert.equal(await page.getByPlaceholder('e.g. Rack C').inputValue(), '')
    await page.getByLabel('Stock source').selectOption('cut')
    assert.equal(await page.locator('#receipt-cost-0').inputValue(), '')
    assert.equal(await page.getByLabel('Feet', { exact: true }).first().inputValue(), '')
    await page.locator('#material-links').getByText('My Stock').click()
    await row.getByText('Use Materials').click()
    await page.getByLabel(/Workshop job/).selectOption(job)
    const form = page.locator('main form')
    await form.getByText(/Select the bars/).waitFor()
    assert.equal(await form.locator('input:checked').count(), 0)
    assert.equal(await form.getByText(/blade width|suggested plan|cut pieces first/i).count(), 0)
    const stock = await query(
      "select id from inventory_items where status='AVAILABLE' order by current_length",
    )
    for (const [index, feet] of [
      [6, 5],
      [0, 3],
      [1, 3],
      [3, 5],
      [4, 7],
      [5, 7],
    ]) {
      const id = stock[index].id
      await form.locator('input[value="' + id + '"]').check()
      const source = form.locator('[data-piece="' + id + '"]')
      const input = source.getByLabel('Feet', { exact: true })
      if (index === 6) {
        await input.fill('21')
        await source.getByRole('alert').waitFor()
        assert.equal(await form.getByText('Confirm & update stock').isEnabled(), false)
      }
      await input.fill(String(feet))
      if (index === 6) await source.getByText('Left · 15 ft 0 in').waitFor()
    }
    await page.setViewportSize({ width: 390, height: 844 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    page.on('dialog', (d) => d.accept())
    await form.getByText('Confirm & update stock').click()
    await page.getByText(/Stock updated for Steel gate/).waitFor()
    console.log('Mobile Chrome to API to SQL passed, 1 full bar and 5 existing cut pieces')
  } catch (e) {
    console.error((await page.locator('body').innerText()).slice(-650))
    throw e
  } finally {
    await browser.close()
  }
}
