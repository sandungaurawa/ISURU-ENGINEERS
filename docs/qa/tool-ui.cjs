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
module.exports = async function (query, id) {
  let user = null
  const db = {
    from(table) {
      return {
        select(fields) {
          this.fields = fields
          return this
        },
        order(key) {
          this.key = key
          return this
        },
        eq(key, value) {
          this.where = key
          this.value = value
          return this
        },
        async maybeSingle() {
          return {
            data: (
              await query(
                'select ' + this.fields + ' from ' + table + ' where ' + this.where + '=$1',
                [this.value],
              )
            )[0],
          }
        },
        async range(start, end) {
          const data = await query(
            'select ' +
              this.fields +
              ' from ' +
              table +
              ' order by ' +
              this.key +
              ' desc limit ' +
              (end - start + 1) +
              ' offset ' +
              start,
          )
          return { data, count: data.length }
        },
      }
    },
    async rpc(name, args) {
      assert.equal(name, 'record_tool_event')
      try {
        return {
          data: (
            await query('select record_tool_event($1,$2) id', [
              args.p_actor,
              JSON.stringify(args.p_data),
            ])
          )[0].id,
        }
      } catch (error) {
        return { error }
      }
    },
  }
  const api = load('app/api/tools/route.ts', {
    '@/lib/tools': load('lib/tools.ts'),
    '@/lib/auth/session': { getCurrentUser: async () => user },
    '@/lib/supabase/admin': { supabaseAdmin: db },
  })
  const { NextRequest } = dep('next/server')
  const base = 'http://localhost:3000'
  for (const role of [null, 'staff']) {
    user = role ? { id, role } : null
    for (const method of ['GET', 'POST'])
      assert.equal(
        (await api[method](new NextRequest(base + '/api/tools', { method }))).status,
        role ? 403 : 401,
      )
  }
  user = {
    id,
    username: 'lead',
    full_name: 'QA Lead',
    role: 'manager',
    ui_language: 'en',
    must_change_password: false,
  }
  const browser = await require('playwright-core').chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ serviceWorkers: 'block' })
  try {
    page.setDefaultTimeout(8000)
    await page.route('**/api/**', async (route) => {
      const r = route.request(),
        p = new URL(r.url()).pathname
      if (p !== '/api/tools') return route.fulfill({ json: p === '/api/auth/me' ? { user } : {} })
      const res = await api[r.method()](
        new NextRequest(r.url(), {
          method: r.method(),
          headers: r.headers(),
          body: r.postData() || undefined,
        }),
      )
      if (res.status === 204) return route.fulfill({ status: 204 })
      if (res.headers.get('content-type') === 'image/jpeg')
        return route.fulfill({
          contentType: 'image/jpeg',
          body: Buffer.from(await res.arrayBuffer()),
        })
      return route.fulfill({ status: res.status, json: await res.json() })
    })
    await page.goto(base + '/?section=tools-register')
    const form = page.locator('main form')
    await form.locator('[name=name]').fill('QA drill')
    await form.locator('[name=category_id]').selectOption({ index: 1 })
    const row = page.locator('main article').filter({ hasText: 'QA drill' })
    await form.locator('button').last().click()
    await row.getByText('Issue tool', { exact: true }).click()
    await form.locator('[name=holder]').fill('Workshop')
    await form.locator('button').last().click()
    await row.getByText('Return tool', { exact: true }).click()
    await form.locator('[name=condition]').fill('Checked')
    await form.locator('[name=repair_cost]').fill('1250.50')
    await form.locator('[name=next_service]').fill('2025-01-01')
    await form
      .locator('[name=image]')
      .setInputFiles({ name: 'damage.png', mimeType: 'image/png', buffer: await page.screenshot() })
    await form.locator('button').last().click()
    await row.getByText('Tool history', { exact: true }).click()
    assert.equal(await page.locator('header h2').innerText(), 'Tool Management')
    assert.equal(
      await page.getByRole('searchbox', { name: 'Search tools' }).inputValue(),
      'TL-DRI-001 · QA drill',
    )
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('main article').nth(2).waitFor()
    await page.getByText('Damage photo', { exact: true }).click()
    await page.locator('img[alt=Damage]').waitFor()
    assert.equal(await page.locator('main article').count(), 3)
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    )
    assert.deepEqual(await query("select status,condition from tools where name='QA drill'"), [
      { status: 'AVAILABLE', condition: 'Checked' },
    ])
    const nav = async (text) =>
      page.locator('main').getByText(text, { exact: true }).first().click()
    await nav('Tool reports')
    await page.getByText(/Total repairs.*1,250.50/).waitFor()
    await page.getByText(/Overdue.*QA drill/).click()
    await row.getByText(/QR sticker/).click()
    await row.locator('svg').first().waitFor()
    const code = 'TL-DRI-001'
    await page.context().addInitScript(() => {
      window.print = () => {
        document.title = 'Print ready'
      }
    })
    const popup = page.waitForEvent('popup')
    await row.getByText('Print sticker').click()
    const sticker = await popup
    await sticker.locator('svg').waitFor({ timeout: 4000 })
    assert.equal(await sticker.locator('strong').innerText(), code)
    await sticker.close()
    await row.getByText('Edit details').click()
    await row.locator('[name=brand]').fill('QA brand')
    await row.getByText('Save details').click()
    await row.getByText(/QA brand/).waitFor()
    assert.ok((await row.innerText()).includes(code))
    const legacy = (await query('select legacy_code from tools where legacy_code is not null'))[0]
      .legacy_code
    await page.getByRole('searchbox', { name: 'Search tools' }).fill(legacy)
    const grinder = page.locator('main article').filter({ hasText: 'TL-AG-001' })
    await grinder.getByText('Tool history', { exact: true }).click()
    await page.getByRole('searchbox', { name: 'Search tools' }).fill(legacy)
    assert.equal(await page.locator('main article').count(), 3)
    assert.equal(
      (
        await query(
          "select count(*)::int n from admin_account_audit where action='tool_edit' and new_values->>'brand'='QA brand'",
        )
      )[0].n,
      1,
    )
    console.log(
      'Chrome tool workflow, permissions, mobile history, photo, repair total, reminder, QR and audited edit passed',
    )
  } catch (e) {
    console.error((await page.locator('body').innerText()).slice(-550))
    throw e
  } finally {
    await browser.close()
  }
}
