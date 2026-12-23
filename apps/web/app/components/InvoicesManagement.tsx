'use client'
import RegisterTable, { RegisterTr } from './RegisterTable'
import { isBarUnit } from '@/lib/barBilling'

import CustomerAdvances, { AdvancePreview } from './CustomerAdvances'

import { PaymentFields, type PaymentDetails, type BankSummary } from './BankAccounts'

import { BankAccountsButton, PrintOptions, TransferDetails, type Bank } from './BankAccounts'
import PrintLetterhead from './PrintLetterhead'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import RegisterFilter from './RegisterFilter'
import { useLanguage } from '../i18n/language'

type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIAL' | 'PAID' | 'VOID'
type InvoiceItem = {
  id: string
  description: string
  quantity: number
  unit: string
  unit_price: number
  line_total: number
}
type Invoice = {
  id: string
  invoice_number: string
  job_id: string
  invoice_date: string
  due_date: string | null
  status: InvoiceStatus
  subtotal: number
  discount_amount: number
  total_amount: number
  paid_amount: number
  notes: string | null
  jobs: {
    job_code: string
    title: string
    customers: {
      business_name?:string|null
      billing_address?:string|null
      name: string
      phone: string | null
      email: string | null
      address: string | null
    } | null
  } | null
  invoice_items: InvoiceItem[]
  invoice_events?: Array<{ event_type: string; details: { advance_paid?: number; receipts?: { receipt_no: number; amount: number }[] } }>
  invoice_payments: Array<{
    id: string
    amount: number
    payment_date: string
    payment_method: string
    bank?: BankSummary | null
    notes: string | null
    reference_number: string | null
  }>
}
type Job = { id: string; job_code: string; title: string; status: string }
function appliedCredit(invoice: Invoice) {
  return invoice.invoice_events?.find(event => event.event_type === 'ISSUED')?.details
}

function billable(invoice: Invoice) {
  return ['ISSUED', 'PARTIAL', 'PAID'].includes(invoice.status)
}

function balance(invoice: Invoice) {
  return billable(invoice)
    ? Math.round((Number(invoice.total_amount) - Number(invoice.paid_amount)) * 100) / 100
    : 0
}

async function jobPage(page: number, code='') {
  const response = await fetch('/api/jobs?for=invoice&page=' + page + '&search=' + encodeURIComponent(code))
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Unable to load workshop jobs.')
  return {
    rows: (data.jobs ?? []) as Job[],
    next: page * data.page_size < data.total ? page + 1 : null,
  }
}
type InvoiceLine = { description: string; quantity: string; unit: string; unit_price: string }
type PaymentForm = PaymentDetails & {
  amount: string
  payment_date: string
  reference_number: string
  notes: string
}

const blankLine: InvoiceLine = {
  description: '',
  quantity: '1',
  unit: 'unit',
  unit_price: '0',
}
const statusStyles: Record<InvoiceStatus, string> = {
  DRAFT: 'bg-gray-100 text-gray-700',
  ISSUED: 'bg-blue-50 text-(--brand-brown)',
  PARTIAL: 'bg-amber-50 text-amber-800',
  PAID: 'bg-green-50 text-green-700',
  VOID: 'bg-red-50 text-red-700',
}
const inputClass =
  'w-full rounded-lg border border-(--brand-line) bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-(--brand-sand)'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'
const today = () => new Date().toLocaleDateString('en-CA')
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

type JobQuote = {
  quotation_number: string
  total_amount: number
  discount_amount: number
  quotation_items: Array<Pick<InvoiceItem, 'description' | 'quantity' | 'unit' | 'unit_price'>>
}

function QuotationImport({ jobId, apply }: { jobId: string; apply: (quote: JobQuote) => void }) {
  const { t } = useLanguage()
  const [quote, setQuote] = useState<JobQuote | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/quotations?job_id=' + encodeURIComponent(jobId), { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error()
        setQuote((await response.json()).quotation)
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [jobId])

  if (failed) return <p role="alert" className="sm:col-span-3">{t('Unable to load quotation.')}</p>
  if (!quote?.quotation_items.length) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-(--brand-sand) p-3 text-sm sm:col-span-3">
      <span>{quote.quotation_number} · <strong>{formatLkr(quote.total_amount)}</strong></span>
      <button type="button" onClick={() => apply(quote)} className="rounded-lg bg-(--brand-brown) px-4 py-2 font-semibold text-white">
        {t('Use quotation')}
      </button>
    </div>
  )
}

export default function InvoicesManagement({
  shortcut,
  initialSearch = '',
  userRole,
  onNavigate,
}: {
  shortcut?: string
  initialSearch?: string
  userRole: string
  onNavigate: (section: string) => void
}) {
  const { language, t } = useLanguage()
  const [advanceJob, setAdvanceJob] = useState<string | null>(null)
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [query, setQuery] = useState(shortcut==='bill'?'':initialSearch)
  const [dueOnly, setDueOnly] = useState(shortcut==='payment'||shortcut==='overdue')
  const [lateOnly,setLateOnly]=useState(shortcut==='overdue')
  const localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Colombo'}).format(new Date())
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [nextPage, setNextPage] = useState<number | null>(null)
  const [loadingJobs, setLoadingJobs] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formOpen, setFormOpen] = useState(shortcut==='new'||shortcut==='bill')
  const [paymentInvoice, setPaymentInvoice] = useState<Invoice | null>(null)
  const [options, setOptions] = useState<Invoice | null>(null)
  const [printBank, setPrintBank] = useState<Bank | null>(null)
  const [printInvoice, setPrintInvoice] = useState<Invoice | null>(null)
  const [jobId, setJobId] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(today())
  const [dueDate, setDueDate] = useState('')
  const [discount, setDiscount] = useState('0')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<InvoiceLine[]>([{ ...blankLine }])
  const [payment, setPayment] = useState<PaymentForm>(emptyPayment)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const invoiceResponse = await fetch('/api/invoices')
      const invoiceData = await invoiceResponse.json()
      if (!invoiceResponse.ok) throw new Error(invoiceData.error || 'Unable to load invoices.')
      setInvoices(invoiceData.invoices ?? [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load invoices.')
    } finally {
      setLoading(false)
    }
  }, [])

  async function loadJobs(page: number,code='') {
    setLoadingJobs(true)
    setError('')
    try {
      const { rows, next } = await jobPage(page,code)
      if(code){
        const selected=rows.find(job=>job.job_code===code&&job.status==='COMPLETED')
        if(!selected)throw Error('Completed job unavailable. Refresh the dashboard.')
        setJobId(selected.id)
      }
      setJobs(previous => page === 1 ? rows : [
        ...previous, ...rows.filter(job => !previous.some(old => old.id === job.id)),
      ])
      setNextPage(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workshop jobs.')
      setNextPage(page)
    } finally {
      setLoadingJobs(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {void loadData();if(shortcut==='new'||shortcut==='bill')void loadJobs(1,shortcut==='bill'?initialSearch:'')}, 0)
    return () => clearTimeout(timer)
  }, [loadData,shortcut,initialSearch])

  useEffect(() => {
    if (!printInvoice) return
    const afterPrint = () => {
      setPrintBank(null)
      setPrintInvoice(null)
    }
    window.addEventListener('afterprint', afterPrint)
    return () => {
      window.removeEventListener('afterprint', afterPrint)
    }
  }, [printInvoice])

  async function createInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_id: jobId,
          invoice_date: invoiceDate,
          due_date: dueDate || null,
          discount_amount: Number(discount),
          notes,
          items: lines.map((line) => ({
            ...line,
            quantity: Number(line.quantity),
            unit_price: Number(line.unit_price),
          })),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to save invoice.')
      setFormOpen(false)
      setSuccess(t('Invoice created successfully.'))
      await loadData()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save invoice.')
    } finally {
      setSaving(false)
    }
  }

  async function invoiceAction(invoice: Invoice, action: string) {
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id: invoice.id }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to update invoice.')
      setSuccess(t(action === 'issue' ? 'Invoice issued successfully.' : 'Invoice voided successfully.'))
      await loadData()
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to update invoice.')
    } finally {
      setSaving(false)
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!paymentInvoice) return
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'record_payment',
          invoice_id: paymentInvoice.id,
          ...payment,
          amount: Number(payment.amount),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to record invoice payment.')
      setPaymentInvoice(null)
      setSuccess(t('Invoice payment recorded successfully.'))
      await loadData()
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : 'Unable to record invoice payment.')
    } finally {
      setSaving(false)
    }
  }

  const subtotal = lines.reduce(
    (sum, line) =>
      sum + Math.round((Number(line.quantity) || 0) * (Number(line.unit_price) || 0) * 100) / 100,
    0
  )
  const total = Math.max(0, subtotal - (Number(discount) || 0))
  const visibleRows = invoices.filter(item =>
    (!lateOnly || (item.due_date && item.due_date<localDay)) &&
    (!dueOnly || (['ISSUED','PARTIAL'].includes(item.status)&&balance(item) > 0)) &&
    [item.invoice_number, item.jobs?.customers?.name,item.jobs?.customers?.business_name, item.jobs?.title, item.jobs?.job_code]
      .some(value => value?.toLowerCase().includes(query.trim().toLowerCase())))
  const issued = invoices.filter(billable)
  const hasInvoiceDetails = Number(discount) !== 0 || lines.length > 1 ||
    (Object.keys(blankLine) as Array<keyof InvoiceLine>).some(key => lines[0][key] !== blankLine[key])

  return (
    <div className="space-y-6">
      {advanceJob !== null && <CustomerAdvances initialJob={advanceJob} close={() => setAdvanceJob(null)} />}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('Invoices & Payments')}</h1>
          <p className="mt-1 text-sm text-gray-500">{t('Issue job invoices and track full or partial LKR payments.')}</p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <BankAccountsButton admin={userRole === 'admin'} />
            <button type="button" onClick={() => setAdvanceJob('')}
              className="rounded-lg border border-(--brand-line) bg-white px-4 py-2.5 text-sm font-semibold text-(--brand-brown) hover:bg-(--brand-sand)">
              + {t('Record advance')}
            </button>
            <button type="button" disabled={loadingJobs} onClick={() => {
              setError('')
              setJobId('')
              setJobs([])
              setNextPage(null)
              void loadJobs(1)
              setInvoiceDate(today())
              setDueDate('')
              setDiscount('0')
              setNotes('')
              setLines([{ ...blankLine }])
              setFormOpen(true)
            }} className="rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)">
              + {t('Create invoice')}
            </button>
          </div>
        )}
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
      {success && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{success}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">{t('Invoices')}</p>
          <p className="mt-2 text-xl xl:text-2xl font-bold text-gray-900">{invoices.length}</p>
        </div>
        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">{t('Invoiced amount')}</p>
          <p className="mt-2 text-xl xl:text-2xl font-bold text-gray-900">{formatLkr(issued.reduce((sum, invoice) => sum + Number(invoice.total_amount), 0))}</p>
        </div>
        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">{t('Outstanding invoices')}</p>
          <p className="mt-2 text-xl xl:text-2xl font-bold text-amber-700">{formatLkr(issued.reduce((sum, invoice) => sum + balance(invoice), 0))}</p>
        </div>
      </div>

      <p className="text-sm text-gray-600">{t('Amounts exclude draft and void invoices.')}
        {invoices.length >= 500 && ' ' + t('Totals cover the latest 500 invoices only.')}
      </p>
      <section className="overflow-hidden rounded-xl border border-(--brand-line) bg-white">
        <div className="flex items-center justify-between border-b border-(--brand-line) px-5 py-4">
          <h2 className="font-semibold text-gray-900">{t('Invoice register')}</h2>
          <span className="text-sm text-gray-500">{visibleRows.length} / {invoices.length} {t('invoice(s)')}</span>
        </div>
        {lateOnly&&<button type="button" className="m-3 rounded-lg bg-red-50 p-2 text-sm text-red-800" onClick={()=>setLateOnly(false)}>{language==='si'?'ප්‍රමාද වූ ගෙවීම් පමණි':'Overdue only'} ×</button>}
        {Boolean(invoices.length || query || dueOnly) && (
          <RegisterFilter invoices={true} query={query} search={setQuery} dueOnly={dueOnly} toggle={value=>{setLateOnly(false);setDueOnly(value)}} />
        )}
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">{t('Loading invoices...')}</p>
        ) : !visibleRows.length && (query || dueOnly) ? (
          <p className="p-8 text-center text-sm text-stone-600" role="status">{t('No matching records')}</p>
        ) : invoices.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">{t('No invoices have been created yet.')}</p>
        ) : (
          <div className="work-directory finance-register overflow-x-auto">
            <RegisterTable name="invoices" className="w-full min-w-[1100px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <RegisterTr>
                  <th className="px-5 py-3">{t('Invoice')}</th>
                  <th className="px-5 py-3">{t('Customer / Job')}</th>
                  <th className="px-5 py-3">{t('Date / Due')}</th>
                  <th className="px-5 py-3">{t('Total (LKR)')}</th>
                  <th className="px-5 py-3">{t('Paid')}</th>
                  <th className="px-5 py-3">{t('Status')}</th>
                  <th className="px-5 py-3 text-right">{t('Actions')}</th>
                </RegisterTr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleRows.map((invoice) => {
                  const outstanding = balance(invoice)
                  return (
                    <RegisterTr key={invoice.id}>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">{invoice.invoice_number}</p>
                        <p className="mt-1 text-gray-500">{invoice.jobs?.job_code ?? '—'}</p>
                      </td>
                      <td data-label={t('Customer / Job')} className="px-5 py-4">
                        <p className="text-gray-900">{invoice.jobs?.customers?.business_name||invoice.jobs?.customers?.name || '—'}</p>
                        <p className="mt-1 text-xs text-gray-500">{invoice.jobs?.title ?? '—'}</p>
                      </td>
                      <td data-label={t('Date / Due')} className="px-5 py-4 text-gray-600">
                        <p>{invoice.invoice_date}</p>
                        {invoice.due_date && <p className="mt-1 text-xs">{t('Due')}: {invoice.due_date}</p>}
                      </td>
                      <td data-label={t('Total (LKR)')} className="px-5 py-4 font-medium text-gray-900">{formatLkr(Number(invoice.total_amount))}</td>
                      <td data-label={t('Paid')} className="px-5 py-4">
                        <p>{formatLkr(Number(invoice.paid_amount))}</p>
                        {appliedCredit(invoice)?.receipts?.map(item => (
                          <p key={item.receipt_no} className="text-xs text-gray-600">ADV-{item.receipt_no} - {formatLkr(item.amount)}</p>
                        ))}
                        {outstanding > 0 && <p className="mt-1 text-xs text-amber-700">{t('Due')}: {formatLkr(outstanding)}</p>}
                      </td>
                      <td data-label={t('Status')} className="px-5 py-4">
                        <span className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyles[invoice.status]}`}>{t(invoice.status)}</span>
                        {invoice.invoice_payments.length > 0 && (
                          <details className="mt-2 text-xs text-gray-500">
                            <summary className="cursor-pointer">{t('Payment history')} ({invoice.invoice_payments.length})</summary>
                            <ul className="mt-2 space-y-1">
                              {invoice.invoice_payments.map(entry => (
                                <li key={entry.id} className="max-w-xs break-words py-1">
                                  {entry.payment_date} · {t(entry.payment_method)}{entry.bank && ` - ${entry.bank.bank_name} ****${entry.bank.last_four}`} · {formatLkr(Number(entry.amount))}
                                  {entry.reference_number && <p>{t('Reference number')} · {entry.reference_number}</p>}
                                  {entry.notes && <p className="mt-1 whitespace-pre-wrap">{entry.notes}</p>}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </td>
                      <td data-actions className="px-5 py-4">
                        <div className="flex justify-end gap-3">
                          <button type="button" onClick={() => {
                            if (userRole === 'admin' && ['ISSUED', 'PARTIAL'].includes(invoice.status) && balance(invoice) > 0) setOptions(invoice)
                            else {
                              setPrintBank(null)
                              setPrintInvoice(invoice)
                            }
                          }} className="text-xs font-medium text-slate-700 hover:underline">{t('Print')}</button>
                          {canManage && invoice.status === 'DRAFT' && (
                            <>
                              <button type="button" disabled={saving} onClick={() => setAdvanceJob(invoice.job_id)}
                                className="text-xs font-medium text-(--brand-brown) hover:underline">{t('Record advance')}</button>
                              <button type="button" disabled={saving} onClick={() => void invoiceAction(invoice, 'issue')} className="text-xs font-medium text-(--brand-brown) hover:underline disabled:opacity-50">{t('Issue')}</button>
                              {userRole === 'admin' && <button type="button" disabled={saving} onClick={() => void invoiceAction(invoice, 'void')} className="text-xs font-medium text-red-700 hover:underline disabled:opacity-50">{t('Void')}</button>}
                            </>
                          )}
                          {canManage && invoice.status === 'ISSUED' && (
                            <>
                              <button type="button" onClick={() => {
                                setPayment({ ...emptyPayment, amount: outstanding.toFixed(2), payment_date: today() })
                                setPaymentInvoice(invoice)
                              }} className="text-xs font-medium text-green-700 hover:underline">{t('Record payment')}</button>
                              {userRole === 'admin' && <button type="button" disabled={saving} onClick={() => void invoiceAction(invoice, 'void')} className="text-xs font-medium text-red-700 hover:underline disabled:opacity-50">{t('Void')}</button>}
                            </>
                          )}
                          {canManage && invoice.status === 'PARTIAL' && (
                            <button type="button" onClick={() => {
                              setPayment({ ...emptyPayment, amount: outstanding.toFixed(2), payment_date: today() })
                              setPaymentInvoice(invoice)
                            }} className="text-xs font-medium text-green-700 hover:underline">{t('Record payment')}</button>
                          )}
                        </div>
                      </td>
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
          <div className="my-8 w-full max-w-4xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">{t('Create workshop invoice')}</h2>
                <p className="mt-1 text-xs text-gray-500">{t('Create an invoice from a workshop job. All amounts are in LKR.')}</p>
              </div>
              <button type="button" onClick={() => setFormOpen(false)} aria-label={t('Close')} className="text-2xl text-gray-400">×</button>
            </div>
            <form onSubmit={createInvoice} className="space-y-5 p-6">
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
              {loadingJobs && <p role="status">{t('Loading jobs...')}</p>}
              {!loadingJobs && nextPage && (
                <button type="button" onClick={() => void loadJobs(nextPage)} className="text-sm font-semibold underline">
                  {t(nextPage === 1 ? 'Retry' : 'Load older jobs')}
                </button>
              )}
              {!loadingJobs && !nextPage && !jobs.length && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p>{t('Create a non-cancelled workshop job before invoicing.')}</p>
                  <button type="button" onClick={() => onNavigate('jobs')} className="mt-2 font-semibold text-(--brand-brown) hover:underline">{t('Go to jobs')}</button>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="sm:col-span-3">
                  <span className={labelClass}>{t('Workshop job *')}</span>
                  <select required value={jobId} onChange={(event) => {
                    if (jobId && hasInvoiceDetails) {
                      if (!window.confirm(t('Clear invoice lines and discount to change jobs?'))) return
                      setLines([{ ...blankLine }])
                      setDiscount('0')
                    }
                    setJobId(event.target.value)
                  }} className={inputClass}>
                    <option value="">{t('Select job')}</option>
                    {jobs.filter((job) => job.status !== 'CANCELLED').map((job) => <option key={job.id} value={job.id}>{job.job_code} — {job.title}</option>)}
                  </select>
                </label>
                {jobId && <QuotationImport key={jobId} jobId={jobId} apply={quote => {
                  if (hasInvoiceDetails && !window.confirm(t('Replace invoice lines and discount with the quotation?'))) return
                  setLines(quote.quotation_items.map(item => ({
                    description: item.description, unit: item.unit,
                    quantity: String(item.quantity), unit_price: String(item.unit_price),
                  })))
                  setDiscount(String(quote.discount_amount))
                }} />}
                <label>
                  <span className={labelClass}>{t('Invoice date *')}</span>
                  <input type="date" required value={invoiceDate} onChange={(event) => setInvoiceDate(event.target.value)} className={inputClass} />
                </label>
                <label>
                  <span className={labelClass}>{t('Due date')}</span>
                  <input type="date" min={invoiceDate} value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={inputClass} />
                </label>
                <label>
                  <span className={labelClass}>{t('Discount (LKR)')}</span>
                  <input type="number" min="0" max={Math.max(0, subtotal - 0.01)} step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} className={inputClass} />
                </label>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">{t('Invoice lines')}</h3>
                  <button type="button" onClick={() => setLines((current) => [...current, { ...blankLine }])} disabled={lines.length >= 100} className="text-sm font-medium text-(--brand-brown) hover:underline disabled:opacity-50">+ {t('Add line')}</button>
                </div>
                {lines.map((line, index) => (
                  <div key={index} className="grid gap-2 rounded-lg border border-(--brand-line) p-3 sm:grid-cols-12">
                    <label className="min-w-0 sm:col-span-5">
                      <span className={labelClass}>{t('Line description')}</span>
                      <input aria-label={t('Line description')} required maxLength={250} placeholder={t('Description')} value={line.description} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, description: event.target.value } : item))} className={inputClass} />
                    </label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Quantity')}</span>
                      <input aria-label={t('Quantity')} required type="number" min={isBarUnit(line.unit)?1:0.001} step={isBarUnit(line.unit)?1:0.001} value={line.quantity} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))} className={inputClass} />
                    {isBarUnit(line.unit)&&<span className="block text-xs text-(--brand-brown)">Full bars only · offcuts stay in stock</span>}</label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Unit')}</span>
                      <input aria-label={t('Unit')} required maxLength={30} value={line.unit} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, unit: event.target.value } : item))} className={inputClass} />
                    </label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Unit price LKR')}</span>
                      <input aria-label={t('Unit price LKR')} required type="number" min="0" step="0.01" value={line.unit_price} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, unit_price: event.target.value } : item))} className={inputClass} />
                    </label>
                    <button type="button" aria-label={t('Remove line')} onClick={() => setLines((current) => current.filter((_, i) => i !== index))} disabled={lines.length <= 1} className="rounded-lg px-2 text-sm text-red-700 disabled:opacity-30 sm:col-span-1">×</button>
                  </div>
                ))}
              </div>
              <label className="block">
                <span className={labelClass}>{t('Notes')}</span>
                <input maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} className={inputClass} />
              </label>
              {jobId && <AdvancePreview key={jobId} jobId={jobId} total={total} />}
              <div className="flex justify-end gap-8 rounded-lg bg-gray-50 p-4 text-sm">
                <span>{t('Subtotal')}: <strong>{formatLkr(subtotal)}</strong></span>
                <span>{t('Total')}: <strong className="text-lg">{formatLkr(total)}</strong></span>
              </div>
              <div className="flex justify-end gap-3 border-t pt-4">
                <button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="rounded-lg border border-(--brand-line) px-4 py-2.5 text-sm">{t('Cancel')}</button>
                <button type="submit" disabled={saving || !jobs.length} className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? t('Saving...') : t('Save draft invoice')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {paymentInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="font-bold text-gray-900">{t('Record invoice payment')}</h2>
                <p className="mt-1 text-xs text-gray-500">{paymentInvoice.invoice_number} · {t('Outstanding')}: {formatLkr(balance(paymentInvoice))}</p>
              </div>
              <button type="button" onClick={() => setPaymentInvoice(null)} aria-label={t('Close')} className="text-2xl text-gray-400">×</button>
            </div>
            <form onSubmit={recordPayment} className="space-y-4 p-6">
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
              <label className="block">
                <span className={labelClass}>{t('Payment amount (LKR) *')}</span>
                <input type="number" required min="0.01" max={balance(paymentInvoice)} step="0.01" value={payment.amount} onChange={(event) => setPayment({ ...payment, amount: event.target.value })} className={inputClass} />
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
                <button type="button" onClick={() => setPaymentInvoice(null)} disabled={saving} className="rounded-lg border border-(--brand-line) px-4 py-2.5 text-sm">{t('Cancel')}</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? t('Saving...') : t('Record payment')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {options && <PrintOptions reference={options.invoice_number} close={() => setOptions(null)}
        print={bank => {
          setPrintBank(bank)
          setPrintInvoice(options)
          setOptions(null)
        }} />}
      {printInvoice && (
        <article id="invoice-print-sheet" className="hidden bg-white text-gray-900 print:block">
          <PrintLetterhead onError={() => {
            setPrintInvoice(null)
            setError('Letterhead could not load. Please retry printing.')
          }} />
          <main className="px-1 py-5">
            <div className="flex justify-between gap-6">
              <div>
                <h2 className="text-2xl font-bold">{t('Invoice')} · {t(printInvoice.status)}</h2>
                <p className="mt-1 text-sm text-gray-600">{printInvoice.invoice_number}</p>
                <p className="mt-1 text-sm text-gray-600">{t('Job')}: {printInvoice.jobs?.job_code ?? '—'}</p>
              </div>
              <div className="text-right text-sm">
                <p>
                  <strong>{t('Invoice date')}:</strong>{' '}
                  {new Intl.DateTimeFormat(
                    language === 'si' ? 'si-LK' : 'en-LK',
                    { dateStyle: 'long' }
                  ).format(new Date(`${printInvoice.invoice_date}T00:00:00`))}
                </p>
                {printInvoice.due_date && (
                  <p className="mt-1">
                    <strong>{t('Due date')}:</strong>{' '}
                    {new Intl.DateTimeFormat(
                      language === 'si' ? 'si-LK' : 'en-LK',
                      { dateStyle: 'long' }
                    ).format(new Date(`${printInvoice.due_date}T00:00:00`))}
                  </p>
                )}
              </div>
            </div>
            <section className="mt-6 border-l-4 border-[#b99469] bg-gray-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase text-gray-500">{t('Bill to')}</p>
              <p className="mt-1 font-semibold">{printInvoice.jobs?.customers?.business_name||printInvoice.jobs?.customers?.name || '—'}</p>
              {(printInvoice.jobs?.customers?.billing_address||printInvoice.jobs?.customers?.address) && <p className="mt-1 whitespace-pre-line text-sm text-gray-600">{printInvoice.jobs?.customers?.billing_address||printInvoice.jobs?.customers?.address}</p>}
              {printInvoice.jobs?.customers?.phone && <p className="mt-1 text-sm text-gray-600">{printInvoice.jobs.customers.phone}</p>}
              {printInvoice.jobs?.customers?.email && <p className="text-sm text-gray-600">{printInvoice.jobs.customers.email}</p>}
            </section>
            <h3 className="mt-6 font-semibold">{printInvoice.jobs?.title}</h3>
            <table className="mt-5 w-full border-collapse text-sm">
              <thead><tr className="border-b-2 border-gray-700 text-left">
                <th className="py-2">{t('Description')}</th>
                <th className="py-2 text-right">{t('Quantity')}</th>
                <th className="py-2 text-right">{t('Unit price')}</th>
                <th className="py-2 text-right">{t('Amount (LKR)')}</th>
              </tr></thead>
              <tbody>{printInvoice.invoice_items.map((item) => (
                <tr key={item.id} className="border-b border-(--brand-line)">
                  <td className="py-3">{item.description}</td>
                  <td className="py-3 text-right">{item.quantity} {item.unit}</td>
                  <td className="py-3 text-right">{formatLkr(Number(item.unit_price))}</td>
                  <td className="py-3 text-right">{formatLkr(Number(item.line_total))}</td>
                </tr>
              ))}</tbody>
            </table>
            <div className="ml-auto mt-5 w-64 space-y-2 text-sm">
              <p className="flex justify-between"><span>{t('Subtotal')}</span><span>{formatLkr(Number(printInvoice.subtotal))}</span></p>
              {Number(printInvoice.discount_amount) > 0 && <p className="flex justify-between"><span>{t('Discount (LKR)')}</span><span>− {formatLkr(Number(printInvoice.discount_amount))}</span></p>}
              <p className="flex justify-between border-t-2 border-gray-800 pt-2 text-base font-bold"><span>{t('Total')}</span><span>{formatLkr(Number(printInvoice.total_amount))}</span></p>
              {Number(appliedCredit(printInvoice)?.advance_paid) > 0 && (
                <p className="flex justify-between"><span>{t('Advance paid')}</span><span>{formatLkr(Number(appliedCredit(printInvoice)?.advance_paid))}</span></p>
              )}
              <p className="flex justify-between"><span>{t(appliedCredit(printInvoice)?.advance_paid ? 'Other payments' : 'Paid')}</span><span>{formatLkr(Number(printInvoice.paid_amount) - Number(appliedCredit(printInvoice)?.advance_paid ?? 0))}</span></p>
              {billable(printInvoice) && <p className="flex justify-between font-semibold"><span>{t('Balance due')}</span><span>{formatLkr(balance(printInvoice))}</span></p>}
            </div>
            {printBank && <TransferDetails bank={printBank} reference={printInvoice.invoice_number} />}
            {printInvoice.notes && <p className="mt-6 whitespace-pre-line text-sm text-gray-600"><strong>{t('Notes')}:</strong> {printInvoice.notes}</p>}
            <div className="mt-20 flex justify-between gap-12 text-center text-xs text-gray-600">
              <div className="w-56 border-t border-gray-500 pt-2">{t('Customer acceptance')}</div>
              <div className="w-56 border-t border-gray-500 pt-2">ISURU ENGINEERS</div>
            </div>
          </main>
        </article>
      )}
    </div>
  )
}
