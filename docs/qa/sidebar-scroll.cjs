const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

async function run() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 680 } })
      const user = { id: 'qa', username: 'qa', full_name: 'QA', role: 'admin', ui_language: 'en' }
      await page.route('**/api/**', (route) =>
        route.fulfill({
          json: route.request().url().endsWith('/api/auth/me')
            ? { user }
            : { products: [], suppliers: [], receipts: [], categories: [], tools: [], history: [] },
        }),
      )
      page.setDefaultTimeout(6000)
      await page.goto('http://localhost:3000/?section=tools')
      const tools = page.locator('#tool-links')
      await tools.waitFor()
      assert.equal(await tools.locator('button svg').count(), 8)
      if (width < 1024) await page.getByRole('button', { name: 'All tool pages' }).click()
      await tools.getByRole('button', { name: 'Tool reports' }).click()
      assert.equal(await tools.locator('[aria-current=page]').innerText(), 'Tool reports')
      assert.ok(await tools.evaluate(el => {
        const selected = el.querySelector('[aria-current]').getBoundingClientRect()
        const bounds = el.getBoundingClientRect()
        return selected.left >= bounds.left && selected.right <= bounds.right && document.documentElement.scrollWidth <= innerWidth
      }))
      const open = async () => {
        if (width < 1024) await page.getByRole('button', { name: 'Open sidebar' }).click()
      }
      await open()
      const nav = page.locator('#navigation nav')
      const group = nav.getByRole('button', { name: 'Materials & inventory', exact: true })
      await group.click()
      const offset = () => nav.evaluate((el) => el.scrollTop)
      for (const title of ['Material Catalogue', 'Add Stock', 'Material Catalogue']) {
        const item = nav.getByRole('button', { name: title, exact: true }).last()
        await item.evaluate((el) => el.scrollIntoView({ block: 'center' }))
        const before = (await item.boundingBox()).y
        assert.ok((await offset()) > 0)
        await item.click()
        await page.locator('header h2').filter({ hasText: title }).waitFor()
        await open()
        assert.equal(await group.getAttribute('aria-expanded'), 'true')
        const after = (await item.boundingBox()).y
        assert.equal(after, before)
        assert.equal(await item.getAttribute('aria-current'), 'page')
        console.log(width, title, before, after)
      }
      if (width < 1024) await page.locator('#close-menu').click()
      const links = page.locator('#material-links')
      assert.equal(await links.locator('button').count(), 5)
      if (width < 1024) {
        await page.getByRole('button', { name: 'All material pages' }).click()
        assert.ok(await links.evaluate((el) => el.scrollWidth <= el.clientWidth))
      }
      await links.getByRole('button', { name: 'Add Stock' }).click()
      await page.locator('header h2').filter({ hasText: 'Add Stock' }).waitFor()
      assert.equal(await links.locator('[aria-current=page]').innerText(), 'Add Stock')
      assert.ok(
        await links.evaluate((el) => {
          const a = el.querySelector('[aria-current]').getBoundingClientRect(),
            b = el.getBoundingClientRect()
          return (
            a.left >= b.left &&
            a.right <= b.right &&
            document.documentElement.scrollWidth <= innerWidth
          )
        }),
      )
      console.log(width, 'Material tabs passed')
      await page.close()
    }
  } finally {
    await browser.close()
  }
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
