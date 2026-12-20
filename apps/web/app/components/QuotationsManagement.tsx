'use client'

import { BankAccountsButton, PrintOptions, TransferDetails, type Bank } from './BankAccounts'
import PrintLetterhead from './PrintLetterhead'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/language'

type QuotationStatus =
  | 'DRAFT'
  | 'SENT'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CONVERTED'

type QuotationItem = {
  id: string
  description: string
  item_type: string
  quantity: number
  unit: string
  unit_price: number
  line_total: number
}

type Quotation = {
  id: string
  quotation_number: string
  title: string
  customer_id: string
  job_type_id: string
  description: string | null
  status: QuotationStatus
  valid_until: string | null
  subtotal: number
  discount_amount: number
  total_amount: number
  notes: string | null
  job_id: string | null
  jobs: { job_code: string } | null
  created_at: string
  customers: {
    name: string
    customer_code: string | null
    phone: string | null
    email: string | null
    address: string | null
  } | null
  job_types: { name: string } | null
  quotation_items: QuotationItem[]
}

type Lookup = { id: string; name: string; customer_code?: string | null }
type QuoteLine = {
  description: string
  item_type: 'MATERIAL' | 'LABOUR' | 'SERVICE' | 'OTHER'
  quantity: string
  unit: string
  unit_price: string
}

const blankLine: QuoteLine = {
  description: '',
  item_type: 'MATERIAL',
  quantity: '1',
  unit: 'unit',
  unit_price: '0',
}
const statusStyles: Record<QuotationStatus, string> = {
  DRAFT: 'bg-gray-100 text-gray-700',
  SENT: 'bg-blue-50 text-blue-700',
  APPROVED: 'bg-green-50 text-green-700',
  REJECTED: 'bg-red-50 text-red-700',
  EXPIRED: 'bg-amber-50 text-amber-800',
  CONVERTED: 'bg-indigo-50 text-indigo-700',
}
const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-blue-100'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'

function formatLkr(value: number) {
  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    minimumFractionDigits: 2,
  }).format(Number(value) || 0)
}

export default function QuotationsManagement({
  userRole,
  onNavigate,
}: {
  userRole: string
  onNavigate: (section: string) => void
}) {
  const { language, t } = useLanguage()
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [quotations, setQuotations] = useState<Quotation[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [customers, setCustomers] = useState<Lookup[]>([])
  const [jobTypes, setJobTypes] = useState<Lookup[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [options, setOptions] = useState<Quotation | null>(null)
  const [printBank, setPrintBank] = useState<Bank | null>(null)
  const [printQuotation, setPrintQuotation] = useState<Quotation | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [title, setTitle] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [jobTypeId, setJobTypeId] = useState('')
  const [description, setDescription] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [discount, setDiscount] = useState('0')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<QuoteLine[]>([{ ...blankLine }])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [quotesResponse, customersResponse, typesResponse] =
        await Promise.all([
          fetch('/api/quotations'),
          fetch('/api/customers'),
          fetch('/api/job-types'),
        ])
      const [quotesResult, customersResult, typesResult] = await Promise.all([
        quotesResponse.json(),
        customersResponse.json(),
        typesResponse.json(),
      ])
      if (!quotesResponse.ok) throw new Error(quotesResult.error || 'Unable to load quotations.')
      if (!customersResponse.ok) throw new Error(customersResult.error || 'Unable to load customers.')
      if (!typesResponse.ok) throw new Error(typesResult.error || 'Unable to load job types.')
      setQuotations(quotesResult.quotations ?? [])
      setCustomers(customersResult.customers ?? [])
      setJobTypes(typesResult.job_types ?? [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load quotations.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => void loadData(), 0)
    return () => clearTimeout(timer)
  }, [loadData])

  const query = search.trim().toLowerCase()
  const visible = quotations.filter(q =>
    (!statusFilter || q.status === statusFilter) &&
    [q.quotation_number, q.title, q.customers?.name, q.job_types?.name, q.jobs?.job_code]
      .join(' ').toLowerCase().includes(query)
  )

  useEffect(() => {
    if (!printQuotation) return
    const afterPrint = () => {
      setPrintBank(null)
      setPrintQuotation(null)
    }
    window.addEventListener('afterprint', afterPrint)
    return () => {
      window.removeEventListener('afterprint', afterPrint)
    }
  }, [printQuotation])

  function resetForm() {
    setTitle('')
    setCustomerId('')
    setJobTypeId('')
    setDescription('')
    setValidUntil('')
    setDiscount('0')
    setNotes('')
    setLines([{ ...blankLine }])
    setError('')
  }

  async function createQuotation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          customer_id: customerId,
          job_type_id: jobTypeId,
          description,
          valid_until: validUntil || null,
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
      if (!response.ok) throw new Error(result.error || 'Unable to create quotation.')
      setSuccess(t('Quotation created successfully.'))
      setModalOpen(false)
      resetForm()
      await loadData()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to create quotation.')
    } finally {
      setSaving(false)
    }
  }

  async function updateQuotation(id: string, action: string) {
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/quotations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          action === 'convert' ? { id, action } : { id, status: action }
        ),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to update quotation.')
      setSuccess(
        action === 'convert'
          ? t('Quotation converted into a workshop job.')
          : t('Quotation status updated.')
      )
      await loadData()
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update quotation.')
    }
  }

  const subtotal = lines.reduce(
    (sum, line) =>
      sum + Math.round((Number(line.quantity) || 0) * (Number(line.unit_price) || 0) * 100) / 100,
    0
  )
  const total = Math.max(0, subtotal - (Number(discount) || 0))

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('Quotations')}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {t('Prepare workshop estimates and convert approved quotations into jobs.')}
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <BankAccountsButton admin={userRole === 'admin'} />
            <button
              type="button"
              onClick={() => {
                resetForm()
                setModalOpen(true)
              }}
              className="rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
            >
              + {t('New quotation')}
            </button>
          </div>
        )}
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
      {success && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{success}</p>}

      <section className="work-directory overflow-hidden rounded-xl border border-(--brand-line) bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <h2 className="font-semibold text-gray-900">{t('Quotation register')}</h2>
          <span className="text-sm text-gray-500">{visible.length} / {quotations.length} {t('quotation(s)')}</span>
        </div>
        <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row">
          <input type="search" aria-label={t('Search quotations')} value={search}
            className={inputClass + ' min-w-0 flex-1'}
            placeholder={t('Search by customer, quotation or job code')}
            onChange={e=>setSearch(e.target.value)} />
          <select className={inputClass + ' sm:max-w-56'} value={statusFilter}
            aria-label={t('Status')} onChange={e=>setStatusFilter(e.target.value)}>
            <option value="">{t('All statuses')}</option>
            {Object.keys(statusStyles).map(status=><option value={status} key={status}>{t(status)}</option>)}
          </select>
        </div>
        {quotations.length === 200 && <p className="px-4 py-2 text-xs text-gray-600">{t('Search covers the latest 200 quotations.')}</p>}
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">{t('Loading quotations...')}</p>
        ) : quotations.length > 0 && !visible.length ? (
          <p className="p-6 text-center text-sm">{t('No matching quotations.')} <button className="font-medium text-(--brand-brown) underline" onClick={()=>{setSearch('');setStatusFilter('')}}>{t('Clear filters')}</button></p>
        ) : quotations.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">{t('No quotations have been created yet.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3">{t('Quotation')}</th>
                  <th className="px-5 py-3">{t('Customer')}</th>
                  <th className="px-5 py-3">{t('Job type')}</th>
                  <th className="px-5 py-3">{t('Valid until')}</th>
                  <th className="px-5 py-3">{t('Total (LKR)')}</th>
                  <th className="px-5 py-3">{t('Status')}</th>
                  <th className="px-5 py-3 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map((quote) => (
                  <tr key={quote.id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-900">{quote.quotation_number}</p>
                      <p className="mt-1 text-gray-500">{quote.title}</p>
                    </td>
                    <td data-label={t('Customer')} className="px-5 py-4 text-gray-700">{quote.customers?.name ?? '—'}</td>
                    <td data-label={t('Job type')} className="px-5 py-4 text-gray-700">{quote.job_types?.name ?? '—'}</td>
                    <td data-label={t('Valid until')} className="px-5 py-4 text-gray-600">{quote.valid_until ?? '—'}</td>
                    <td data-label={t('Total (LKR)')} className="px-5 py-4 font-medium text-gray-900">{formatLkr(quote.total_amount)}</td>
                    <td data-label={t('Status')} className="px-5 py-4">
                      <span className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyles[quote.status]}`}>
                        {t(quote.status)}
                      </span>
                      {quote.job_id && <p className="mt-1 text-xs text-gray-500">{t('Job created')} {quote.jobs?.job_code}</p>}
                    </td>
                    <td data-actions="" className="px-5 py-4">
                      <div className="flex justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (userRole === 'admin' && !['REJECTED', 'EXPIRED'].includes(quote.status) && quote.total_amount > 0) setOptions(quote)
                            else {
                              setPrintBank(null)
                              setPrintQuotation(quote)
                            }
                          }}
                          className="text-xs font-medium text-slate-700 hover:underline"
                        >
                          {t('Print')}
                        </button>
                        {canManage && (
                          <>
                          {quote.status === 'DRAFT' && (
                            <button onClick={() => void updateQuotation(quote.id, 'SENT')} className="text-xs font-medium text-blue-700 hover:underline">
                              {t('Mark sent')}
                            </button>
                          )}
                          {quote.status === 'SENT' && (
                            <>
                              <button onClick={() => void updateQuotation(quote.id, 'APPROVED')} className="text-xs font-medium text-green-700 hover:underline">
                                {t('Approve')}
                              </button>
                              <button onClick={() => void updateQuotation(quote.id, 'REJECTED')} className="text-xs font-medium text-red-700 hover:underline">
                                {t('Reject')}
                              </button>
                            </>
                          )}
                          {quote.status === 'APPROVED' && !quote.job_id && (
                            <button onClick={() => void updateQuotation(quote.id, 'convert')} className="text-xs font-medium text-indigo-700 hover:underline">
                              {t('Create job')}
                            </button>
                          )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {options && <PrintOptions reference={options.quotation_number} close={() => setOptions(null)}
          print={bank => {
            setPrintBank(bank)
            setPrintQuotation(options)
            setOptions(null)
          }} />}
        {printQuotation && (
          <article id="quotation-print-sheet" className="hidden bg-white text-gray-900 print:block">
            <PrintLetterhead onError={() => {
              setPrintQuotation(null)
              setError('Letterhead could not load. Please retry printing.')
            }} />
            <main className="px-1 py-7">
              <div className="flex items-start justify-between gap-6">
                <div>
                  <h2 className="text-2xl font-bold tracking-wide">{t('Quotation')}</h2>
                  <p className="mt-2 text-sm text-gray-600">{printQuotation.quotation_number}</p>
                </div>
                <div className="text-right text-sm">
                  <p>
                    <strong>{t('Date')}:</strong>{' '}
                    {new Intl.DateTimeFormat(
                      language === 'si' ? 'si-LK' : 'en-LK',
                      { dateStyle: 'long' }
                    ).format(new Date(printQuotation.created_at))}
                  </p>
                  {printQuotation.valid_until && (
                    <p className="mt-1">
                      <strong>{t('Valid until')}:</strong> {printQuotation.valid_until}
                    </p>
                  )}
                </div>
              </div>
              <section className="mt-7 border-l-4 border-[#b99469] bg-gray-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t('Prepared for')}</p>
                <p className="mt-1 font-semibold">{printQuotation.customers?.name ?? '—'}</p>
                {printQuotation.customers?.address && (
                  <p className="mt-1 whitespace-pre-line text-sm text-gray-600">{printQuotation.customers.address}</p>
                )}
                {printQuotation.customers?.phone && (
                  <p className="mt-1 text-sm text-gray-600">{printQuotation.customers.phone}</p>
                )}
                {printQuotation.customers?.email && (
                  <p className="text-sm text-gray-600">{printQuotation.customers.email}</p>
                )}
              </section>
              <h3 className="mt-6 text-lg font-semibold">{printQuotation.title}</h3>
              {printQuotation.description && (
                <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{printQuotation.description}</p>
              )}
              <table className="mt-5 w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-gray-700 text-left">
                    <th className="py-2 pr-2">{t('Description')}</th>
                    <th className="px-2 py-2 text-right">{t('Quantity')}</th>
                    <th className="px-2 py-2 text-right">{t('Unit price')}</th>
                    <th className="py-2 pl-2 text-right">{t('Amount (LKR)')}</th>
                  </tr>
                </thead>
                <tbody>
                  {printQuotation.quotation_items.map((item) => (
                    <tr key={item.id} className="border-b border-gray-200">
                      <td className="py-3 pr-2">
                        <span className="font-medium">{item.description}</span>
                        <span className="ml-2 text-xs text-gray-500">({t(item.item_type)})</span>
                      </td>
                      <td className="px-2 py-3 text-right">{item.quantity} {item.unit}</td>
                      <td className="px-2 py-3 text-right">{formatLkr(Number(item.unit_price))}</td>
                      <td className="py-3 pl-2 text-right">{formatLkr(Number(item.line_total))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="ml-auto mt-5 w-64 space-y-2 text-sm">
                <p className="flex justify-between">
                  <span>{t('Subtotal')}</span><span>{formatLkr(Number(printQuotation.subtotal))}</span>
                </p>
                {Number(printQuotation.discount_amount) > 0 && (
                  <p className="flex justify-between">
                    <span>{t('Discount (LKR)')}</span><span>− {formatLkr(Number(printQuotation.discount_amount))}</span>
                  </p>
                )}
                <p className="flex justify-between border-t-2 border-gray-800 pt-2 text-base font-bold">
                  <span>{t('Total')}</span><span>{formatLkr(Number(printQuotation.total_amount))}</span>
                </p>
              </div>
              {printBank && <TransferDetails bank={printBank} reference={printQuotation.quotation_number} />}
              {printQuotation.notes && (
                <p className="mt-6 whitespace-pre-line text-sm text-gray-600">
                  <strong>{t('Notes')}:</strong> {printQuotation.notes}
                </p>
              )}
              <div className="mt-20 flex justify-between gap-12 text-center text-xs text-gray-600">
                <div className="w-56 border-t border-gray-500 pt-2">{t('Customer acceptance')}</div>
                <div className="w-56 border-t border-gray-500 pt-2">ISURU ENGINEERS</div>
              </div>
            </main>
          </article>
        )}
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-4xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">{t('Create workshop quotation')}</h2>
                <p className="mt-1 text-xs text-gray-500">{t('Prices are recorded in Sri Lankan rupees (LKR).')}</p>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} aria-label={t('Close')} className="text-2xl text-gray-400 hover:text-gray-700">×</button>
            </div>
            <form onSubmit={createQuotation} className="space-y-5 p-6">
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
              {(!customers.length || !jobTypes.length) && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p>{t('To create a quotation, add an active customer and a job type first.')}</p>
                  <div className="mt-3 flex gap-4">
                    {!customers.length && (
                      <button type="button" onClick={() => onNavigate('customers')} className="font-semibold text-blue-700 hover:underline">
                        {t('Go to customers')}
                      </button>
                    )}
                    {!jobTypes.length && (
                      <button type="button" onClick={() => onNavigate('job-types')} className="font-semibold text-blue-700 hover:underline">
                        {t('Go to job types')}
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className={labelClass}>{t('Quotation title *')}</span>
                  <input required minLength={2} maxLength={150} value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} />
                </label>
                <label>
                  <span className={labelClass}>{t('Customer *')}</span>
                  <select required value={customerId} onChange={(event) => setCustomerId(event.target.value)} className={inputClass}>
                    <option value="">{t('Select customer')}</option>
                    {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                  </select>
                </label>
                <label>
                  <span className={labelClass}>{t('Job type *')}</span>
                  <select required value={jobTypeId} onChange={(event) => setJobTypeId(event.target.value)} className={inputClass}>
                    <option value="">{t('Select job type')}</option>
                    {jobTypes.map((jobType) => <option key={jobType.id} value={jobType.id}>{jobType.name}</option>)}
                  </select>
                </label>
                <label>
                  <span className={labelClass}>{t('Valid until')}</span>
                  <input type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} className={inputClass} />
                </label>
                <label>
                  <span className={labelClass}>{t('Description')}</span>
                  <input maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} className={inputClass} />
                </label>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">{t('Quotation lines')}</h3>
                  <button type="button" onClick={() => setLines((current) => [...current, { ...blankLine }])} disabled={lines.length >= 100} className="text-sm font-medium text-blue-700 hover:underline disabled:opacity-50">
                    + {t('Add line')}
                  </button>
                </div>
                {lines.map((line, index) => (
                  <div key={index} className="grid gap-2 rounded-lg border border-gray-200 p-3 sm:grid-cols-12">
                    <label className="min-w-0 sm:col-span-3">
                      <span className={labelClass}>{t('Line description')}</span>
                      <input aria-label={t('Line description')} required maxLength={250} placeholder={t('Description')} value={line.description} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, description: event.target.value } : item))} className={inputClass} />
                    </label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Line type')}</span>
                      <select aria-label={t('Line type')} value={line.item_type} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, item_type: event.target.value as QuoteLine['item_type'] } : item))} className={inputClass}>
                        <option value="MATERIAL">{t('Material')}</option>
                        <option value="LABOUR">{t('Labour')}</option>
                        <option value="SERVICE">{t('Service')}</option>
                        <option value="OTHER">{t('Other')}</option>
                      </select>
                    </label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Quantity')}</span>
                      <input aria-label={t('Quantity')} required type="number" min="0.001" step="0.001" value={line.quantity} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))} className={inputClass} />
                    </label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Unit')}</span>
                      <input aria-label={t('Unit')} required maxLength={30} value={line.unit} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, unit: event.target.value } : item))} className={inputClass} />
                    </label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Unit price LKR')}</span>
                      <input aria-label={t('Unit price LKR')} required type="number" min="0" step="0.01" value={line.unit_price} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, unit_price: event.target.value } : item))} className={inputClass} />
                    </label>
                    <button type="button" aria-label={t('Remove line')} onClick={() => setLines((current) => current.filter((_, i) => i !== index))} disabled={lines.length <= 1} className="rounded-lg px-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-30 sm:col-span-1">×</button>
                  </div>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={labelClass}>{t('Discount (LKR)')}</span>
                  <input type="number" min="0" max={subtotal} step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} className={inputClass} />
                </label>
                <label>
                  <span className={labelClass}>{t('Notes')}</span>
                  <input maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} className={inputClass} />
                </label>
                <div className="sm:col-span-2 flex justify-end gap-8 rounded-lg bg-gray-50 p-4 text-sm">
                  <span>{t('Subtotal')}: <strong>{formatLkr(subtotal)}</strong></span>
                  <span>{t('Total')}: <strong className="text-lg text-gray-900">{formatLkr(total)}</strong></span>
                </div>
              </div>
              <div className="flex justify-end gap-3 border-t pt-4">
                <button type="button" onClick={() => setModalOpen(false)} disabled={saving} className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700">{t('Cancel')}</button>
                <button type="submit" disabled={saving || !customers.length || !jobTypes.length} className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50">
                  {saving ? t('Saving...') : t('Save quotation')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
