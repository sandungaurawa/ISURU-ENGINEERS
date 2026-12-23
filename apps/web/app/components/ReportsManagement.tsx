'use client'

import RegisterTable, { RegisterTr } from './RegisterTable'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  CalendarDays,
  ChartColumn,
  Receipt,
  Wallet,
  HardHat,
  Layers,
  Recycle,
  Banknote,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react'
import { workshopDate } from '@/lib/tools'
import { useLanguage } from '../i18n/language'

type ReportData = {
  period: { from: string; to: string }
  invoices: { count: number; invoiced: number; outstanding: number; collections: number }
  customer_advances?: number | null
  expenses: {
    count: number
    incurred: number
    outstanding: number
    payments: number
    by_category: Array<{ category: string; amount: number; count: number }>
  }
  payroll: { earned: number; payments: number; advances: number }
  materials: {
    consumed_cost: number
    consumed_quantity: number
    top_consumed: Array<{ product_id: string; name: string; quantity: number; cost: number }>
  }
  scrap_sales: { revenue: number; weight_kg: number }
  jobs_by_status: Array<{ status: string; count: number; estimated_amount: number }>
  monthly_activity: Array<{
    month: string
    invoiced: number
    expenses: number
    material_cost: number
    labour_earned: number
  }>
}

const today = workshopDate
function quickPeriods(si: boolean) {
  const end = today()
  const [year, month] = end.split('-').map(Number)
  const day = (offset: number, date = 1) =>
    new Date(Date.UTC(year, month - 1 + offset, date)).toISOString().slice(0, 10)
  return [
    { label: si ? 'අද' : 'Today', from: end, to: end },
    { label: si ? 'මේ මාසය' : 'This month', from: day(0), to: end },
    { label: si ? 'පසුගිය මාසය' : 'Last month', from: day(-1), to: day(0, 0) },
    { label: si ? 'මේ වසර' : 'Year to date', from: year + '-01-01', to: end },
  ]
}
const firstOfMonth = () => `${today().slice(0, 7)}-01`
const inputClass =
  'min-w-0 w-full rounded-lg border border-(--brand-line) bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-(--brand-sand)'

function formatLkr(value: number) {
  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    minimumFractionDigits: 2,
  }).format(Number(value) || 0)
}

function formatNumber(value: number, digits = 2) {
  return new Intl.NumberFormat('en-LK', { maximumFractionDigits: digits }).format(
    Number(value) || 0,
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isReportData(value: unknown): value is ReportData {
  if (!isRecord(value) || !isRecord(value.period)) return false
  if (typeof value.period.from !== 'string' || typeof value.period.to !== 'string') return false
  if (!isRecord(value.invoices) || !isRecord(value.expenses) || !isRecord(value.payroll))
    return false
  if (!isRecord(value.materials) || !isRecord(value.scrap_sales)) return false
  if (
    !isNumber(value.invoices.count) ||
    !isNumber(value.invoices.invoiced) ||
    !isNumber(value.invoices.outstanding) ||
    !isNumber(value.invoices.collections) ||
    !isNumber(value.expenses.count) ||
    !isNumber(value.expenses.incurred) ||
    !isNumber(value.expenses.outstanding) ||
    !isNumber(value.expenses.payments) ||
    !isNumber(value.payroll.earned) ||
    !isNumber(value.payroll.payments) ||
    !isNumber(value.payroll.advances) ||
    !isNumber(value.materials.consumed_cost) ||
    !isNumber(value.materials.consumed_quantity) ||
    !isNumber(value.scrap_sales.revenue) ||
    !isNumber(value.scrap_sales.weight_kg) ||
    !Array.isArray(value.expenses.by_category) ||
    !Array.isArray(value.materials.top_consumed) ||
    !Array.isArray(value.jobs_by_status) ||
    !Array.isArray(value.monthly_activity)
  ) {
    return false
  }
  return (
    value.expenses.by_category.every(
      (item) =>
        isRecord(item) &&
        typeof item.category === 'string' &&
        isNumber(item.amount) &&
        isNumber(item.count),
    ) &&
    value.materials.top_consumed.every(
      (item) =>
        isRecord(item) &&
        typeof item.product_id === 'string' &&
        typeof item.name === 'string' &&
        isNumber(item.quantity) &&
        isNumber(item.cost),
    ) &&
    value.jobs_by_status.every(
      (item) =>
        isRecord(item) &&
        typeof item.status === 'string' &&
        isNumber(item.count) &&
        isNumber(item.estimated_amount),
    ) &&
    value.monthly_activity.every(
      (item) =>
        isRecord(item) &&
        typeof item.month === 'string' &&
        isNumber(item.invoiced) &&
        isNumber(item.expenses) &&
        isNumber(item.material_cost) &&
        isNumber(item.labour_earned),
    )
  )
}

export default function ReportsManagement({ userRole }: { userRole: string }) {
  const { language, t } = useLanguage()
  const canView = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [dateFrom, setDateFrom] = useState(firstOfMonth())
  const [dateTo, setDateTo] = useState(today())
  const [appliedPeriod, setAppliedPeriod] = useState({ from: firstOfMonth(), to: today() })
  const [report, setReport] = useState<ReportData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadReport = useCallback(async (from: string, to: string) => {
    setLoading(true)
    setReport(null)
    setError('')
    try {
      const query = new URLSearchParams({ from, to })
      const response = await fetch(`/api/reports?${query.toString()}`)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to load business reports.')
      if (!isReportData(result.report)) throw new Error('Report data is invalid.')
      setReport(result.report)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load business reports.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!canView) return
    const timer = setTimeout(() => void loadReport(appliedPeriod.from, appliedPeriod.to), 0)
    return () => clearTimeout(timer)
  }, [appliedPeriod, canView, loadReport])

  function applyPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAppliedPeriod({ from: dateFrom, to: dateTo })
  }

  if (!canView) {
    return (
      <div className="rounded-xl border border-(--brand-line) bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-gray-900">{t('Access Restricted')}</h1>
        <p className="mt-2 text-sm text-gray-600">
          {t('You do not have permission to view business reports.')}
        </p>
      </div>
    )
  }

  const si = language === 'si'
  const locale = language === 'si' ? 'si-LK' : 'en-LK'

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">{t('Reports')}</h1>
        <p className="mt-1 text-sm text-gray-500">
          {t('Live financial and workshop activity for the selected period.')}
        </p>
      </header>

      <form
        onSubmit={applyPeriod}
        className="rounded-2xl border border-(--brand-line) bg-white p-4 shadow-sm"
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="mr-2 flex items-center gap-2 text-sm font-semibold">
            <CalendarDays size={18} className="text-(--brand-brown)" />
            {t('Report period')}
          </span>
          {quickPeriods(si).map(({ label, from, to }) => (
            <button
              type="button"
              key={label}
              disabled={loading}
              aria-pressed={
                dateFrom === from &&
                dateTo === to &&
                appliedPeriod.from === from &&
                appliedPeriod.to === to
              }
              onClick={() => {
                setDateFrom(from)
                setDateTo(to)
                setAppliedPeriod({ from, to })
              }}
              className="min-h-10 rounded-lg border border-(--brand-line) px-3 text-sm font-medium hover:border-(--brand-brown) aria-pressed:bg-(--brand-brown) aria-pressed:text-white"
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-0 flex-auto gap-1.5 text-sm font-medium text-gray-700">
            {t('From')}
            <input
              required
              type="date"
              value={dateFrom}
              max={dateTo}
              onChange={(event) => setDateFrom(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="grid min-w-0 flex-auto gap-1.5 text-sm font-medium text-gray-700">
            {t('To')}
            <input
              required
              type="date"
              value={dateTo}
              min={dateFrom}
              onChange={(event) => setDateTo(event.target.value)}
              className={inputClass}
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-(--brand-brown) hover:bg-(--brand-brown-dark) px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {loading ? t('Loading reports...') : t('Run report')}
          </button>
          {report && (
            <p className="text-sm text-gray-500">
              {t('Report period')}:{' '}
              {new Intl.DateTimeFormat(locale).format(new Date(`${report.period.from}T00:00:00`))} –{' '}
              {new Intl.DateTimeFormat(locale).format(new Date(`${report.period.to}T00:00:00`))}
            </p>
          )}
        </div>
      </form>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {t(error)}
        </p>
      )}

      {loading && !report ? (
        <p className="rounded-xl border border-(--brand-line) bg-white p-8 text-center text-sm text-gray-500">
          {t('Loading reports...')}
        </p>
      ) : (
        report && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Metric
                label="Invoiced"
                value={formatLkr(report.invoices.invoiced)}
                detail={`${report.invoices.count} ${t('invoice(s)')}`}
              />
              <Metric
                label="Invoice collections"
                value={formatLkr(report.invoices.collections)}
                detail={`${t('Outstanding')}: ${formatLkr(report.invoices.outstanding)}`}
              />
              <Metric
                label="Expenses incurred"
                value={formatLkr(report.expenses.incurred)}
                detail={`${report.expenses.count} ${t('expense(s)')} · ${t('Outstanding')}: ${formatLkr(report.expenses.outstanding)}`}
              />
              <Metric
                label="Payroll earned"
                value={formatLkr(report.payroll.earned)}
                detail={`${t('Payments')}: ${formatLkr(report.payroll.payments)}`}
              />
              <Metric
                label="Material consumed"
                value={formatLkr(report.materials.consumed_cost)}
                detail={`${formatNumber(report.materials.consumed_quantity, 3)} ${t('units consumed')} · ${t('Material Usage entries only. Cuts and scrap are excluded.')}`}
              />
              <Metric
                label="Scrap sales"
                value={formatLkr(report.scrap_sales.revenue)}
                detail={`${formatNumber(report.scrap_sales.weight_kg, 3)} ${t('kg sold')}`}
              />
            </div>

            <section className="overflow-hidden rounded-2xl border border-(--brand-line) bg-white shadow-sm">
              <div className="border-b border-(--brand-line) px-5 py-4">
                <h2 className="flex items-center gap-2 font-semibold text-gray-900">
                  <ChartColumn size={19} className="text-(--brand-brown)" />
                  {t('Monthly activity')}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  {t(
                    'Amounts are shown by invoice, expense, material-use and attendance dates; they are not a profit calculation.',
                  )}
                </p>
              </div>
              {!report.monthly_activity.length ? (
                <p className="p-8 text-center text-sm text-gray-500">
                  {t('No activity in this period.')}
                </p>
              ) : (
                <>
                  <ActivityChart rows={report.monthly_activity} />
                  <details>
                    <summary className="cursor-pointer border-t border-(--brand-line) px-5 py-4 text-sm font-semibold text-(--brand-brown)">
                      {si ? 'මාසික විස්තර' : 'Monthly figures'}
                    </summary>
                    <div className="overflow-x-auto">
                      <RegisterTable name="months" className="w-full min-w-[850px] text-left text-sm">
                        <thead className="bg-(--brand-sand) text-xs uppercase text-stone-700">
                          <RegisterTr>
                            <th className="px-5 py-3">{t('Month')}</th>
                            <th className="px-5 py-3">{t('Invoiced')}</th>
                            <th className="px-5 py-3">{t('Expenses incurred')}</th>
                            <th className="px-5 py-3">{t('Material consumed')}</th>
                            <th className="px-5 py-3">{t('Payroll earned')}</th>
                          </RegisterTr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {report.monthly_activity.map((month) => (
                            <RegisterTr key={month.month}>
                              <td className="px-5 py-4 font-medium text-gray-900">
                                {new Intl.DateTimeFormat(locale, {
                                  month: 'long',
                                  year: 'numeric',
                                }).format(new Date(`${month.month}T00:00:00`))}
                              </td>
                              <td className="px-5 py-4">{formatLkr(month.invoiced)}</td>
                              <td className="px-5 py-4">{formatLkr(month.expenses)}</td>
                              <td className="px-5 py-4">{formatLkr(month.material_cost)}</td>
                              <td className="px-5 py-4">{formatLkr(month.labour_earned)}</td>
                            </RegisterTr>
                          ))}
                        </tbody>
                      </RegisterTable>
                    </div>
                  </details>
                </>
              )}
            </section>

            <div className="grid gap-5 xl:grid-cols-2">
              <ReportTable
                title="Expenses by category"
                empty="No expenses in this period."
                headers={['Category', 'Transactions', 'Amount (LKR)']}
              >
                {report.expenses.by_category.map((entry) => (
                  <RegisterTr key={entry.category}>
                    <td className="px-5 py-3">{t(entry.category)}</td>
                    <td className="px-5 py-3">{entry.count}</td>
                    <td className="px-5 py-3 font-medium">{formatLkr(entry.amount)}</td>
                  </RegisterTr>
                ))}
              </ReportTable>

              <ReportTable
                title="Current jobs by status"
                empty="No workshop jobs have been recorded."
                headers={['Status', 'Jobs', 'Estimated value (LKR)']}
              >
                {report.jobs_by_status.map((entry) => (
                  <RegisterTr key={entry.status}>
                    <td className="px-5 py-3">{t(entry.status)}</td>
                    <td className="px-5 py-3">{entry.count}</td>
                    <td className="px-5 py-3 font-medium">{formatLkr(entry.estimated_amount)}</td>
                  </RegisterTr>
                ))}
              </ReportTable>

              <ReportTable
                title="Top material consumption"
                empty="No material usage in this period."
                headers={['Material', 'Quantity', 'Cost (LKR)']}
              >
                {report.materials.top_consumed.map((entry) => (
                  <RegisterTr key={entry.product_id}>
                    <td className="px-5 py-3">{entry.name}</td>
                    <td className="px-5 py-3">{formatNumber(entry.quantity, 3)}</td>
                    <td className="px-5 py-3 font-medium">{formatLkr(entry.cost)}</td>
                  </RegisterTr>
                ))}
              </ReportTable>

              <section className="overflow-hidden rounded-2xl border border-(--brand-line) bg-white shadow-sm">
                <div className="border-b border-(--brand-line) px-5 py-4">
                  <h2 className="font-semibold text-gray-900">{t('Cash transactions')}</h2>
                </div>
                <div className="divide-y divide-gray-100 text-sm">
                  <CashRow
                    label="Invoice collections"
                    value={report.invoices.collections}
                    positive
                  />
                  {report.customer_advances != null && (
                    <CashRow label="Customer advances" value={report.customer_advances} positive />
                  )}
                  <CashRow label="Scrap sales" value={report.scrap_sales.revenue} positive />
                  <CashRow label="Expense payments" value={report.expenses.payments} />
                  <CashRow label="Payroll payments" value={report.payroll.payments} />
                  <CashRow label="Worker advances" value={report.payroll.advances} />
                </div>
              </section>
            </div>
          </>
        )
      )}
    </div>
  )
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  const { t } = useLanguage()
  const Icon =
    (
      {
        Invoiced: Receipt,
        'Invoice collections': Banknote,
        'Expenses incurred': Wallet,
        'Payroll earned': HardHat,
        'Material consumed': Layers,
        'Scrap sales': Recycle,
      } as Record<string, typeof Receipt>
    )[label] ?? Receipt
  return (
    <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm tabular-nums [overflow-wrap:anywhere]">
      <p className="flex items-center gap-3 text-sm font-semibold text-stone-700">
        <span className="rounded-lg bg-(--brand-sand) p-2 text-(--brand-brown)">
          <Icon size={18} />
        </span>
        {t(label)}
      </p>
      <p className="mt-2 text-2xl font-bold text-gray-900">{value}</p>
      <p className="mt-1 text-xs text-gray-500">{detail}</p>
    </div>
  )
}

function ReportTable({
  title,
  empty,
  headers,
  children,
}: {
  title: string
  empty: string
  headers: string[]
  children: ReactNode[]
}) {
  const { t } = useLanguage()
  const hasRows = children.length > 0
  return (
    <section className="overflow-hidden rounded-2xl border border-(--brand-line) bg-white shadow-sm">
      <div className="border-b border-(--brand-line) px-5 py-4">
        <h2 className="font-semibold text-gray-900">{t(title)}</h2>
      </div>
      {!hasRows ? (
        <p className="p-8 text-center text-sm text-gray-500">{t(empty)}</p>
      ) : (
        <div className="overflow-x-auto">
          <RegisterTable name={title} className="w-full text-left text-sm">
            <thead className="bg-(--brand-sand) text-xs uppercase text-stone-700">
              <RegisterTr>
                {headers.map((header) => (
                  <th key={header} className="px-5 py-3">
                    {t(header)}
                  </th>
                ))}
              </RegisterTr>
            </thead>
            <tbody className="divide-y divide-gray-100">{children}</tbody>
          </RegisterTable>
        </div>
      )}
    </section>
  )
}

function CashRow({
  label,
  value,
  positive = false,
}: {
  label: string
  value: number
  positive?: boolean
}) {
  const { t } = useLanguage()
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
      <span className="flex items-center gap-2 text-gray-600">
        {positive ? (
          <ArrowDownLeft size={17} className="shrink-0 text-green-700" />
        ) : (
          <ArrowUpRight size={17} className="shrink-0 text-(--brand-brown)" />
        )}
        {t(label)}
      </span>
      <span className={`font-medium ${positive ? 'text-green-700' : 'text-gray-900'}`}>
        {formatLkr(value)}
      </span>
    </div>
  )
}

const series = [
  ['invoiced', 'Invoiced', 'bg-(--brand-brown)'],
  ['expenses', 'Expenses incurred', 'bg-amber-700'],
  ['material_cost', 'Material consumed', 'bg-stone-600'],
  ['labour_earned', 'Payroll earned', 'bg-teal-700'],
] as const

function ActivityChart({ rows }: { rows: ReportData['monthly_activity'] }) {
  const { language, t } = useLanguage()
  const [selected, select] = useState(0)
  const [key, label, color] = series[selected]
  const maximum = Math.max(1, ...rows.map((row) => Math.abs(row[key])))
  const month = new Intl.DateTimeFormat(language === 'si' ? 'si-LK' : 'en-LK', {
    month: 'short',
    year: 'numeric',
  })
  return (
    <div className="p-5">
      <div className="mb-5 flex flex-wrap gap-2">
        {series.map(([field, title], index) => (
          <button
            type="button"
            key={field}
            aria-pressed={selected === index}
            onClick={() => select(index)}
            className="rounded-lg border border-(--brand-line) px-3 py-2 text-sm font-medium hover:border-(--brand-brown) aria-pressed:bg-(--brand-charcoal) aria-pressed:text-white"
          >
            {t(title)}
          </button>
        ))}
      </div>
      <ul
        aria-label={t(label)}
        className="max-h-80 space-y-4 overflow-y-auto pr-2 text-sm tabular-nums"
      >
        {rows.map((row) => (
          <li
            key={row.month}
            className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 sm:grid-cols-[7rem_1fr_minmax(10rem,auto)]"
          >
            <span>{month.format(new Date(row.month + 'T00:00:00'))}</span>
            <div
              aria-hidden="true"
              className="col-span-2 row-start-2 h-3 overflow-hidden rounded-full bg-(--brand-sand) sm:col-span-1 sm:row-auto"
            >
              <div
                className={'h-full rounded-full motion-safe:transition-[width] ' + color}
                style={{ width: (Math.abs(row[key]) / maximum) * 100 + '%' }}
              />
            </div>
            <span className="text-right font-semibold">{formatLkr(row[key])}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
