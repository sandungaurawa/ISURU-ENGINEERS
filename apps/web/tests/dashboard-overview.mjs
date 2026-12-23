// Run with node tests/dashboard-overview.mjs from apps/web
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const mod = {}
const source = fs.readFileSync(new URL('../lib/workshopOverview.ts', import.meta.url), 'utf8')
new Function(
  'exports',
  'require',
  ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }),
)(mod, () => ({ priority: () => 1 }))
const today = '2026-12-23'
const input = {
  customers: 2,
  jobs: ['2026-12-22', today, '2026-12-27', '2026-12-28', null].map((due_date, i) => ({
    id: String(i),
    title: 'Gate',
    due_date,
    status: 'PLANNED',
  })),
  quotes: [
    { status: 'SENT', valid_until: today, quotation_number: 'Q1' },
    { status: 'APPROVED', quotation_number: 'Q2' },
  ],
  bills: [
    { invoice_number: 'I1', total_amount: 125000, paid_amount: 25000, due_date: '2026-12-22' },
    { invoice_number: 'I2', total_amount: 500, paid_amount: 0, due_date: today },
  ],
  workers: [{ id: 'w' }],
  attendance: [{ worker_id: 'w' }, { worker_id: 'w' }],
  tools: [],
  events: [],
  materials: [
    { id: 'bar', tracking_method: 'INDIVIDUAL', cost_price: 1000, reorder_level: 1 },
    { id: 'disk', tracking_method: 'BULK', cost_price: 50, reorder_level: 2 },
  ],
  balances: [
    { product_id: 'bar', quantity: 1 },
    { product_id: 'disk', quantity: 3 },
  ],
  pieces: [{ product_id: 'bar', unit_cost: 500 }],
}
const data = mod.summarize(input, true, today)
assert.deepEqual([data.jobs.today, data.jobs.late, data.jobs.week], [1, 1, 2])
assert.equal(data.finance.total, 100500)
assert.equal(data.finance.late, 100000)
assert.equal(data.quotes.rows[0].quotation_number, 'Q2')
assert.equal(data.team.recorded, 1)
assert.equal(data.stock.valuation.value, 650)
assert.equal(mod.summarize({ ...input, pieces: null }, true, today).stock.valuation.unpriced, 1)
const manager = mod.summarize(input, false, today)
assert.equal(manager.finance, null)
assert.equal(manager.stock.valuation, null)
assert.equal(manager.team.recorded, 1)
assert(!JSON.stringify(manager).includes('cost_price'))
console.log('Dashboard overview checks passed')
