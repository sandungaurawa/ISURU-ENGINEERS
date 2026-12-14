'use client'

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useLanguage } from '../i18n/language'

type ReportData = {
  period: { from: string; to: string }
  invoices: { count: number; invoiced: number; outstanding: number; collections: number }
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

const today = () => new Date().toLocaleDateString('en-CA')
const firstOfMonth = () => `${today().slice(0, 7)}-01`
const inputClass =
  'rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

function formatLkr(value: number) {
  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    minimumFractionDigits: 2,
  }).format(Number(value) || 0)
}

function formatNumber(value: number, digits = 2) {
  return new Intl.NumberFormat('en-LK', { maximumFractionDigits: digits }).format(Number(value) || 0)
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
  if (!isRecord(value.invoices) || !isRecord(value.expenses) || !isRecord(value.payroll)) return false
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
    value.expenses.by_category.every((item) =>
      isRecord(item) && typeof item.category === 'string' && isNumber(item.amount) && isNumber(item.count)
    ) &&
    value.materials.top_consumed.every((item) =>
      isRecord(item) &&
      typeof item.product_id === 'string' &&
      typeof item.name === 'string' &&
      isNumber(item.quantity) &&
      isNumber(item.cost)
    ) &&
    value.jobs_by_status.every((item) =>
      isRecord(item) &&
      typeof item.status === 'string' &&
      isNumber(item.count) &&
      isNumber(item.estimated_amount)
    ) &&
    value.monthly_activity.every((item) =>
      isRecord(item) &&
      typeof item.month === 'string' &&
      isNumber(item.invoiced) &&
      isNumber(item.expenses) &&
      isNumber(item.material_cost) &&
      isNumber(item.labour_earned)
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
      <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-gray-900">{t('Access Restricted')}</h1>
        <p className="mt-2 text-sm text-gray-600">{t('You do not have permission to view business reports.')}</p>
      </div>
    )
  }

  const locale = language === 'si' ? 'si-LK' : 'en-LK'

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">{t('Reports')}</h1>
        <p className="mt-1 text-sm text-gray-500">{t('Live financial and workshop activity for the selected period.')}</p>
      </header>

      <form onSubmit={applyPeriod} className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <label className="grid gap-1.5 text-sm font-medium text-gray-700">
          {t('From')}
          <input required type="date" value={dateFrom} max={dateTo} onChange={(event) => setDateFrom(event.target.value)} className={inputClass} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-gray-700">
          {t('To')}
          <input required type="date" value={dateTo} min={dateFrom} onChange={(event) => setDateTo(event.target.value)} className={inputClass} />
        </label>
        <button type="submit" disabled={loading} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {loading ? t('Loading reports...') : t('Run report')}
        </button>
        {report && <p className="text-sm text-gray-500">{t('Report period')}: {new Intl.DateTimeFormat(locale).format(new Date(`${report.period.from}T00:00:00`))} – {new Intl.DateTimeFormat(locale).format(new Date(`${report.period.to}T00:00:00`))}</p>}
      </form>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}

      {loading && !report ? (
        <p className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">{t('Loading reports...')}</p>
      ) : report && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Metric label="Invoiced" value={formatLkr(report.invoices.invoiced)} detail={`${report.invoices.count} ${t('invoice(s)')}`} />
            <Metric label="Invoice collections" value={formatLkr(report.invoices.collections)} detail={`${t('Outstanding')}: ${formatLkr(report.invoices.outstanding)}`} />
            <Metric label="Expenses incurred" value={formatLkr(report.expenses.incurred)} detail={`${report.expenses.count} ${t('expense(s)')}`} />
            <Metric label="Payroll earned" value={formatLkr(report.payroll.earned)} detail={`${t('Payments')}: ${formatLkr(report.payroll.payments)}`} />
            <Metric label="Material consumed" value={formatLkr(report.materials.consumed_cost)} detail={`${formatNumber(report.materials.consumed_quantity, 3)} ${t('units consumed')}`} />
            <Metric label="Scrap sales" value={formatLkr(report.scrap_sales.revenue)} detail={`${formatNumber(report.scrap_sales.weight_kg, 3)} ${t('kg sold')}`} />
          </div>

          <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <div className="border-b border-gray-200 px-5 py-4">
              <h2 className="font-semibold text-gray-900">{t('Monthly activity')}</h2>
              <p className="mt-1 text-xs text-gray-500">{t('Amounts are shown by invoice, expense, material-use and attendance dates; they are not a profit calculation.')}</p>
            </div>
            {!report.monthly_activity.length ? <p className="p-8 text-center text-sm text-gray-500">{t('No activity in this period.')}</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr>
                    <th className="px-5 py-3">{t('Month')}</th><th className="px-5 py-3">{t('Invoiced')}</th><th className="px-5 py-3">{t('Expenses incurred')}</th><th className="px-5 py-3">{t('Material consumed')}</th><th className="px-5 py-3">{t('Payroll earned')}</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-100">{report.monthly_activity.map((month) => (
                    <tr key={month.month}><td className="px-5 py-4 font-medium text-gray-900">{new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(`${month.month}T00:00:00`))}</td><td className="px-5 py-4">{formatLkr(month.invoiced)}</td><td className="px-5 py-4">{formatLkr(month.expenses)}</td><td className="px-5 py-4">{formatLkr(month.material_cost)}</td><td className="px-5 py-4">{formatLkr(month.labour_earned)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>

          <div className="grid gap-6 xl:grid-cols-2">
            <ReportTable
              title="Expenses by category"
              empty="No expenses in this period."
              headers={['Category', 'Transactions', 'Amount (LKR)']}
            >
              {report.expenses.by_category.map((entry) => (
                <tr key={entry.category}><td className="px-5 py-3">{t(entry.category)}</td><td className="px-5 py-3">{entry.count}</td><td className="px-5 py-3 font-medium">{formatLkr(entry.amount)}</td></tr>
              ))}
            </ReportTable>

            <ReportTable
              title="Current jobs by status"
              empty="No workshop jobs have been recorded."
              headers={['Status', 'Jobs', 'Estimated value (LKR)']}
            >
              {report.jobs_by_status.map((entry) => (
                <tr key={entry.status}><td className="px-5 py-3">{t(entry.status)}</td><td className="px-5 py-3">{entry.count}</td><td className="px-5 py-3 font-medium">{formatLkr(entry.estimated_amount)}</td></tr>
              ))}
            </ReportTable>

            <ReportTable
              title="Top material consumption"
              empty="No material usage in this period."
              headers={['Material', 'Quantity', 'Cost (LKR)']}
            >
              {report.materials.top_consumed.map((entry) => (
                <tr key={entry.product_id}><td className="px-5 py-3">{entry.name}</td><td className="px-5 py-3">{formatNumber(entry.quantity, 3)}</td><td className="px-5 py-3 font-medium">{formatLkr(entry.cost)}</td></tr>
              ))}
            </ReportTable>

            <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div className="border-b border-gray-200 px-5 py-4"><h2 className="font-semibold text-gray-900">{t('Cash transactions')}</h2></div>
              <div className="divide-y divide-gray-100 text-sm">
                <CashRow label="Invoice collections" value={report.invoices.collections} positive />
                <CashRow label="Scrap sales" value={report.scrap_sales.revenue} positive />
                <CashRow label="Expense payments" value={report.expenses.payments} />
                <CashRow label="Payroll payments" value={report.payroll.payments} />
                <CashRow label="Worker advances" value={report.payroll.advances} />
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  )
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  const { t } = useLanguage()
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <p className="text-sm text-gray-500">{t(label)}</p>
      <p className="mt-2 text-2xl font-bold text-gray-900">{value}</p>
      <p className="mt-1 text-xs text-gray-500">{detail}</p>
    </div>
  )
}

function ReportTable({ title, empty, headers, children }: { title: string; empty: string; headers: string[]; children: ReactNode[] }) {
  const { t } = useLanguage()
  const hasRows = children.length > 0
  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="border-b border-gray-200 px-5 py-4"><h2 className="font-semibold text-gray-900">{t(title)}</h2></div>
      {!hasRows ? <p className="p-8 text-center text-sm text-gray-500">{t(empty)}</p> : (
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr>{headers.map((header) => <th key={header} className="px-5 py-3">{t(header)}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-100">{children}</tbody>
        </table></div>
      )}
    </section>
  )
}

function CashRow({ label, value, positive = false }: { label: string; value: number; positive?: boolean }) {
  const { t } = useLanguage()
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3">
      <span className="text-gray-600">{t(label)}</span>
      <span className={`font-medium ${positive ? 'text-green-700' : 'text-gray-900'}`}>{formatLkr(value)}</span>
    </div>
  )
}
