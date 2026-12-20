const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

async function run() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 800 } })
      page.setDefaultTimeout(6000)
      const customer = {
        id: 'a',
        name: 'Workshop Demo',
        customer_type: 'business',
        is_active: true,
        email: 'workshop@example.com',
      }
      const type = { id: 'b', name: 'Gate fabrication', is_active: true }
      const data = {
        user: { id: 'qa', role: 'admin', username: 'qa', ui_language: 'en' },
        customers: [customer],
        job_types: [type],
        total: 1,
        jobs: [
          {
            id: 'c',
            title: 'Front gate',
            job_code: 'J-01',
            customer_name: customer.name,
            status: 'IN_PROGRESS',
            estimated_amount: 10000,
          },
        ],
        quotations: [
          {
            id: 'd',
            quotation_number: 'Q-01',
            title: 'Front gate',
            customers: customer,
            job_types: type,
            status: 'SENT',
            total_amount: 10000,
          },
        ],
      }
      await page.route('**/api/**', (r) => r.fulfill({ json: data }))
      await page.goto('http://localhost:3000/?section=customers')
      const nav = page.locator('#customer-links')
      await nav.waitFor()
      assert.equal(await nav.locator('button svg').count(), 4)
      for (const title of ['Customers', 'Quotations', 'Jobs / Projects', 'Job Types']) {
        if (width < 768)
          await page.getByRole('button', { name: 'All customer and job pages' }).click()
        await nav.getByRole('button', { name: title, exact: true }).click()
        await page.locator('main h1').filter({ hasText: title }).waitFor()
        const row = page.locator('.work-directory tbody tr').first()
        await row.waitFor()
        assert.equal(
          await row.evaluate((el) => getComputedStyle(el).display),
          width < 768 ? 'flex' : 'table-row',
        )
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        assert.equal(await nav.locator('[aria-current=page]').innerText(), title)
        if (title === 'Quotations') {
          const search = page.getByRole('searchbox', { name: 'Search quotations' })
          await search.fill('Unknown')
          await page.getByText('Clear filters').click()
          await search.fill('Workshop')
          await page.locator('.work-directory select').selectOption('SENT')
          await row.waitFor()
        }
        console.log(width, title, 'passed')
      }
      await page.close()
    }
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
