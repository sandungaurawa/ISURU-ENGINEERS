'use client'

import RegisterTable, { RegisterTr } from './RegisterTable'
import { canAccessExpenses } from '@/lib/expenseAccess'

import { PaymentFields, type PaymentDetails, type BankSummary } from './BankAccounts'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import RegisterFilter from './RegisterFilter'
import { useLanguage } from '../i18n/language'

type ExpenseCategory =
  | 'MATERIALS'
  | 'TRANSPORT'
  | 'UTILITIES'
  | 'WAGES'
  | 'RENT'
  | 'MAINTENANCE'
  | 'OTHER'
type Expense = {
  id: string
  expense_number: string
  description: string
  category: ExpenseCategory
  expense_date: string
  amount: number
  paid_amount: number
  payment_status: 'UNPAID' | 'PARTIAL' | 'PAID'
  reference_number: string | null
  suppliers: { name: string } | null
  jobs: { job_code: string; title: string } | null
  expense_payments: Array<{
    id: string
    amount: number
    payment_date: string
    payment_method: string
    bank?: BankSummary | null
  }>
}
type Lookup = { id: string; name: string; job_code?: string }
type JobLookup = { id: string; job_code: string; title: string }
type ExpenseForm = {
  description: string
  category: ExpenseCategory
  expense_date: string
  amount: string
  supplier_id: string
  job_id: string
  reference_number: string
  notes: string
}
type PaymentForm = PaymentDetails & {
  amount: string
  payment_date: string
  reference_number: string
  notes: string
}

const categories: ExpenseCategory[] = [
  'MATERIALS',
  'TRANSPORT',
  'UTILITIES',
  'WAGES',
  'RENT',
  'MAINTENANCE',
  'OTHER',
]
const inputClass =
  'w-full rounded-lg border border-(--brand-line) bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-(--brand-sand)'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'
const today = () => new Date().toLocaleDateString('en-CA')
const emptyExpense: ExpenseForm = {
  description: '',
  category: 'OTHER',
  expense_date: today(),
  amount: '',
  supplier_id: '',
  job_id: '',
  reference_number: '',
  notes: '',
}
const emptyPayment: PaymentForm = {
  amount: '',
  payment_date: today(),
  payment_method: 'CASH',
  reference_number: '',
  notes: '',
}

function formatLkr(value: number) {
  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    minimumFractionDigits: 2,
  }).format(Number(value) || 0)
}

export default function ExpensesManagement({ userRole }: { userRole: string }) {
  const { t } = useLanguage()
  const canManage = canAccessExpenses(userRole)
  const [query, setQuery] = useState('')
  const [dueOnly, setDueOnly] = useState(false)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [suppliers, setSuppliers] = useState<Lookup[]>([])
  const [jobs, setJobs] = useState<JobLookup[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [paymentExpense, setPaymentExpense] = useState<Expense | null>(null)
  const [form, setForm] = useState<ExpenseForm>(emptyExpense)
  const [payment, setPayment] = useState<PaymentForm>(emptyPayment)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [expenseResponse, supplierResponse, jobsResponse] = await Promise.all([
        fetch('/api/expenses'),
        fetch('/api/suppliers'),
        fetch('/api/jobs?page=1'),
      ])
      const [expenseData, supplierData, jobsData] = await Promise.all([
        expenseResponse.json(),
        supplierResponse.json(),
        jobsResponse.json(),
      ])
      if (!expenseResponse.ok) throw new Error(expenseData.error || 'Unable to load expenses.')
      if (!supplierResponse.ok) throw new Error(supplierData.error || 'Unable to load suppliers.')
      if (!jobsResponse.ok) throw new Error(jobsData.error || 'Unable to load workshop jobs.')
      setExpenses(expenseData.expenses ?? [])
      setSuppliers(supplierData.suppliers ?? [])
      setJobs(jobsData.jobs ?? [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load expenses.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!canManage) return
    const timer = setTimeout(() => void loadData(), 0)
    return () => clearTimeout(timer)
  }, [loadData, canManage])

  async function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, amount: Number(form.amount) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to save expense.')
      setFormOpen(false)
      setForm({ ...emptyExpense, expense_date: today() })
      setSuccess(t('Expense recorded successfully.'))
      await loadData()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save expense.')
    } finally {
      setSaving(false)
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!paymentExpense) return
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'record_payment',
          expense_id: paymentExpense.id,
          ...payment,
          amount: Number(payment.amount),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to record payment.')
      setPaymentExpense(null)
      setPayment({ ...emptyPayment, payment_date: today() })
      setSuccess(t('Payment recorded successfully.'))
      await loadData()
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : 'Unable to record payment.')
    } finally {
      setSaving(false)
    }
  }

  if (!canManage) return null
  const visibleRows = expenses.filter(item =>
    (!dueOnly || Number(item.amount) > Number(item.paid_amount)) &&
    [item.expense_number, item.description, item.jobs?.job_code, item.suppliers?.name, t(item.category)]
      .some(value => value?.toLowerCase().includes(query.trim().toLowerCase())))
  const totalAmount = expenses.reduce((sum, item) => sum + Number(item.amount), 0)
  const totalOutstanding = expenses.reduce(
    (sum, item) => sum + Number(item.amount) - Number(item.paid_amount),
    0
  )

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('Expenses')}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {t('Record workshop costs, link them to jobs or suppliers, and track payments.')}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setError('')
              setForm({ ...emptyExpense, expense_date: today() })
              setFormOpen(true)
            }}
            className="rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
          >
            + {t('Record expense')}
          </button>
        )}
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
      {success && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{success}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">{t('Recorded expenses')}</p>
          <p className="mt-2 text-xl xl:text-2xl font-bold text-gray-900">{formatLkr(totalAmount)}</p>
        </div>
        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">{t('Outstanding amount')}</p>
          <p className="mt-2 text-xl xl:text-2xl font-bold text-amber-700">{formatLkr(totalOutstanding)}</p>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-(--brand-line) bg-white">
        <div className="flex items-center justify-between border-b border-(--brand-line) px-5 py-4">
          <h2 className="font-semibold text-gray-900">{t('Expense register')}</h2>
          <span className="text-sm text-gray-500">{visibleRows.length} / {expenses.length} {t('expense(s)')}</span>
        </div>
        {Boolean(expenses.length || query || dueOnly) && (
          <RegisterFilter invoices={false} query={query} search={setQuery} dueOnly={dueOnly} toggle={setDueOnly} />
        )}
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">{t('Loading expenses...')}</p>
        ) : !visibleRows.length && (query || dueOnly) ? (
          <p className="p-8 text-center text-sm text-stone-600" role="status">{t('No matching records')}</p>
        ) : expenses.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">{t('No expenses have been recorded yet.')}</p>
        ) : (
          <div className="work-directory finance-register overflow-x-auto">
            <RegisterTable name="expenses" className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <RegisterTr>
                  <th className="px-5 py-3">{t('Expense')}</th>
                  <th className="px-5 py-3">{t('Category')}</th>
                  <th className="px-5 py-3">{t('Date')}</th>
                  <th className="px-5 py-3">{t('Job / Supplier')}</th>
                  <th className="px-5 py-3">{t('Amount (LKR)')}</th>
                  <th className="px-5 py-3">{t('Payment status')}</th>
                  {canManage && <th className="px-5 py-3 text-right">{t('Actions')}</th>}
                </RegisterTr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleRows.map((expense) => {
                  const outstanding = Number(expense.amount) - Number(expense.paid_amount)
                  return (
                    <RegisterTr key={expense.id}>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">{expense.expense_number}</p>
                        <p className="mt-1 text-gray-500">{expense.description}</p>
                      </td>
                      <td data-label={t('Category')} className="px-5 py-4 text-gray-700">{t(expense.category)}</td>
                      <td data-label={t('Date')} className="px-5 py-4 text-gray-600">{expense.expense_date}</td>
                      <td data-label={t('Job / Supplier')} className="px-5 py-4 text-gray-600">
                        {expense.jobs?.job_code ?? '—'}
                        {expense.suppliers?.name ? ` · ${expense.suppliers.name}` : ''}
                      </td>
                      <td data-label={t('Amount (LKR)')} className="px-5 py-4">
                        <p className="font-medium text-gray-900">{formatLkr(Number(expense.amount))}</p>
                        <p className="mt-1 text-xs text-gray-500">{t('Paid')}: {formatLkr(Number(expense.paid_amount))}</p>
                      </td>
                      <td data-label={t('Payment status')} className="px-5 py-4">
                        <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                          expense.payment_status === 'PAID'
                            ? 'bg-green-50 text-green-700'
                            : expense.payment_status === 'PARTIAL'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-red-50 text-red-700'
                        }`}>
                          {t(expense.payment_status)}
                        </span>
                        {expense.expense_payments.length > 0 && (
                          <details className="mt-2 text-xs text-gray-500">
                            <summary className="cursor-pointer">{t('Payment history')} ({expense.expense_payments.length})</summary>
                            <ul className="mt-2 space-y-1">
                              {expense.expense_payments.map((entry) => (
                                <li key={entry.id}>{entry.payment_date} · {t(entry.payment_method)}{entry.bank && ` - ${entry.bank.bank_name} ****${entry.bank.last_four}`} · {formatLkr(Number(entry.amount))}</li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </td>
                      {canManage && (
                        <td data-actions className="px-5 py-4 text-right">
                          {outstanding > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setError('')
                                setPayment({ ...emptyPayment, amount: outstanding.toFixed(2), payment_date: today() })
                                setPaymentExpense(expense)
                              }}
                              className="font-medium text-(--brand-brown) hover:underline"
                            >
                              {t('Record payment')}
                            </button>
                          )}
                        </td>
                      )}
                    </RegisterTr>
                  )
                })}
              </tbody>
            </RegisterTable>
          </div>
        )}
      </section>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="text-lg font-bold text-gray-900">{t('Record workshop expense')}</h2>
              <button type="button" onClick={() => setFormOpen(false)} aria-label={t('Close')} className="text-2xl text-gray-400">×</button>
            </div>
            <form onSubmit={saveExpense} className="space-y-4 p-6">
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
              <label className="block">
                <span className={labelClass}>{t('Description *')}</span>
                <input required minLength={2} maxLength={500} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className={inputClass} />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={labelClass}>{t('Category *')}</span>
                  <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value as ExpenseCategory })} className={inputClass}>
                    {categories.map((category) => <option key={category} value={category}>{t(category)}</option>)}
                  </select>
                </label>
                <label>
                  <span className={labelClass}>{t('Expense date *')}</span>
                  <input type="date" required value={form.expense_date} onChange={(event) => setForm({ ...form, expense_date: event.target.value })} className={inputClass} />
                </label>
                <label>
                  <span className={labelClass}>{t('Amount (LKR) *')}</span>
                  <input type="number" required min="0.01" max="999999999999.99" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} className={inputClass} />
                </label>
                <label>
                  <span className={labelClass}>{t('Supplier')}</span>
                  <select value={form.supplier_id} onChange={(event) => setForm({ ...form, supplier_id: event.target.value })} className={inputClass}>
                    <option value="">{t('No supplier')}</option>
                    {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                  </select>
                </label>
                <label>
                  <span className={labelClass}>{t('Workshop job')}</span>
                  <select value={form.job_id} onChange={(event) => setForm({ ...form, job_id: event.target.value })} className={inputClass}>
                    <option value="">{t('No job')}</option>
                    {jobs.map((job) => <option key={job.id} value={job.id}>{job.job_code} — {job.title}</option>)}
                  </select>
                </label>
                <label>
                  <span className={labelClass}>{t('Reference number')}</span>
                  <input maxLength={100} value={form.reference_number} onChange={(event) => setForm({ ...form, reference_number: event.target.value })} className={inputClass} />
                </label>
                <label className="sm:col-span-2">
                  <span className={labelClass}>{t('Notes')}</span>
                  <textarea rows={2} maxLength={2000} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} className={inputClass} />
                </label>
              </div>
              <div className="flex justify-end gap-3 border-t pt-4">
                <button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="rounded-lg border border-(--brand-line) px-4 py-2.5 text-sm">{t('Cancel')}</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? t('Saving...') : t('Save expense')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {paymentExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="font-bold text-gray-900">{t('Record expense payment')}</h2>
                <p className="mt-1 text-xs text-gray-500">{paymentExpense.expense_number} · {t('Outstanding')}: {formatLkr(Number(paymentExpense.amount) - Number(paymentExpense.paid_amount))}</p>
              </div>
              <button type="button" onClick={() => setPaymentExpense(null)} aria-label={t('Close')} className="text-2xl text-gray-400">×</button>
            </div>
            <form onSubmit={recordPayment} className="space-y-4 p-6">
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
              <label className="block">
                <span className={labelClass}>{t('Payment amount (LKR) *')}</span>
                <input type="number" required min="0.01" max={Number(paymentExpense.amount) - Number(paymentExpense.paid_amount)} step="0.01" value={payment.amount} onChange={(event) => setPayment({ ...payment, amount: event.target.value })} className={inputClass} />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={labelClass}>{t('Payment date *')}</span>
                  <input type="date" required value={payment.payment_date} onChange={(event) => setPayment({ ...payment, payment_date: event.target.value })} className={inputClass} />
                </label>
                <PaymentFields value={payment} change={details => setPayment({ ...payment, ...details })} />
                <label className="sm:col-span-2">
                  <span className={labelClass}>{t('Reference number')}</span>
                  <input maxLength={100} value={payment.reference_number} onChange={(event) => setPayment({ ...payment, reference_number: event.target.value })} className={inputClass} />
                </label>
                <label className="sm:col-span-2">
                  <span className={labelClass}>{t('Notes')}</span>
                  <textarea rows={2} maxLength={1000} value={payment.notes} onChange={(event) => setPayment({ ...payment, notes: event.target.value })} className={inputClass} />
                </label>
              </div>
              <div className="flex justify-end gap-3 border-t pt-4">
                <button type="button" onClick={() => setPaymentExpense(null)} disabled={saving} className="rounded-lg border border-(--brand-line) px-4 py-2.5 text-sm">{t('Cancel')}</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? t('Saving...') : t('Record payment')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
