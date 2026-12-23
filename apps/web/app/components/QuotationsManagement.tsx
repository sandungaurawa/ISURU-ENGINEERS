'use client'
import RegisterHeader from './RegisterHeader'
import { Printer, FileDown, MessageCircle, FilePenLine } from 'lucide-react'
import { isBarUnit } from '@/lib/barBilling'

import { BankAccountsButton, PrintOptions, TransferDetails, type Bank } from './BankAccounts'
import { makePdf, download, ShareQuotation } from './QuotationPdf'
import QuotationCustomer, {
  emptyChoice,
  type CustomerChoice,
  type CustomerOption,
} from './QuotationCustomer'
import PrintLetterhead from './PrintLetterhead'
import QuotationSketch, { Drawing, prepareSketch, type Sketch } from './QuotationSketch'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/language'

type Costs = { materials: number; labour: number; other: number }
const costTotal = (c: Costs) => c.materials + c.labour + c.other
type QuotationStatus =
  'SUPERSEDED' | 'DRAFT' | 'SENT' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CONVERTED'

type QuotationItem = {
  product_id?: string | null
  id: string
  description: string
  item_type: QuoteLine['item_type']
  quantity: number
  unit: string
  unit_price: number
  line_total: number
}

type Quotation = {
  estimate?: { costs: Costs | null; previous_number: string | null }
  has_sketch?: boolean
  id: string
  quotation_number: string
  title: string
  customer_id: string | null
  walk_in_name?: string | null
  walk_in_phone?: string | null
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
    business_name?: string | null
    billing_address?: string | null
    name: string
    customer_code: string | null
    phone: string | null
    email: string | null
    address: string | null
  } | null
  job_types: { name: string } | null
  quotation_items: QuotationItem[]
}

type Lookup = {
  business_name?: string | null
  id: string
  name: string
  customer_code?: string | null
}
type QuoteLine = {
  product_id?: string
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
type Size = {
  id: string
  size_name: string
  subcategory_id: string
  suggested_sku?: string
  group: string
}
type Material = {
  current_stock?: number
  standard_material_size_id?: string
  id: string
  name: string
  sku: string
  unit: string
  selling_price: number
}
const extras: [string, QuoteLine['item_type'], string][] = [
  ['Steel bar', 'MATERIAL', 'Bar'],
  ['Roofing sheet', 'MATERIAL', 'Sheet'],
  ['Paint', 'MATERIAL', 'Litre'],
  ['Welding rods', 'MATERIAL', 'Packet'],
  ['Fabrication labour', 'LABOUR', 'day'],
  ['Transport', 'SERVICE', 'trip'],
  ['Other', 'OTHER', 'job'],
]
const lineAmount = (line: QuoteLine) =>
  Math.round(Number(line.quantity) * Number(line.unit_price) * 100) / 100
const statusStyles: Record<QuotationStatus, string> = {
  SUPERSEDED: 'bg-stone-100 text-stone-600',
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

function Measurements({
  values, setValues,
  description,
  change,
  si,
}: {
  values: string[]
  setValues: (values: string[]) => void
  description: string
  change: (value: string) => void
  si: boolean
}) {

  const axes = ['Width', 'Height', 'Depth']
  const valid = values.every(
    (v, i) => !v || (Number(v) >= 0 && (i % 2 ? Number(v) < 12 : Number.isInteger(Number(v)))),
  )
  const text = axes
    .flatMap((axis, i) => {
      const ft = Number(values[i * 2]),
        inch = Number(values[i * 2 + 1])
      return ft || inch ? [axis + ' ' + ft + ' ft ' + inch + ' in'] : []
    })
    .join(' · ')
  const updated = [description.trim(), text].filter(Boolean).join('\n')
  return (
    <details className="rounded-lg border border-(--brand-line) p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        {si ? 'මිනුම් එක් කරන්න · අඩි සහ අඟල්' : 'Add measurements · feet & inches'}
      </summary>
      <div className="my-3 grid gap-3 sm:grid-cols-3">
        {axes.map((axis, i) => (
          <fieldset key={axis}>
            <legend>{axis}</legend>
            <div className="flex gap-2">
              {['ft', 'in'].map((unit, j) => {
                const index = 2 * i + j
                return (
                  <label key={unit} className="min-w-0 flex-1">
                    {unit}
                    <input
                      ref={(input) =>
                        input?.setCustomValidity(
                          values.some(Boolean)
                            ? 'Append measurements to the description or clear the fields.'
                            : '',
                        )
                      }
                      type="number"
                      aria-label={axis + ' ' + unit}
                      min="0"
                      step={j ? 'any' : '1'}
                      value={values[index]}
                      className="block w-full rounded-lg border border-(--brand-line) p-2"
                      onChange={(e) =>
                        setValues(values.map((v, k) => (k === index ? e.target.value : v)))
                      }
                    />
                  </label>
                )
              })}
            </div>
          </fieldset>
        ))}
      </div>
      {!valid ? (
        <p>Use whole feet and inches from 0 to less than 12.</p>
      ) : updated.length > 2000 ? (
        <p>Shorten the description first.</p>
      ) : (
        <p>{text}</p>
      )}
      <button
        type="button"
        disabled={!valid || !text || updated.length > 2000}
        className="mt-2 rounded-lg bg-(--brand-brown) p-2 text-white disabled:opacity-50"
        onClick={() => {
          change(updated)
          setValues(Array(6).fill(''))
        }}
      >
        {si ? 'විස්තරයට එක් කරන්න' : 'Append to customer description'}
      </button>
    </details>
  )
}

export default function QuotationsManagement({
  shortcut,
  initialSearch = '',
  userId,
  userRole,
  onNavigate,
}: {
  userId: string
  shortcut?: string
  initialSearch?: string
  userRole: string
  onNavigate: (section: string) => void
}) {
  const { language, t } = useLanguage()
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [quotations, setQuotations] = useState<Quotation[]>([])
  const [search, setSearch] = useState(initialSearch)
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
  const [choice, setChoice] = useState<CustomerChoice>(emptyChoice)
  const [linking, setLinking] = useState<Quotation | null>(null)
  const [registering, setRegistering] = useState(false)
  function addCustomer(customer: CustomerOption) {
    setCustomers((old) => [customer, ...old])
  }
  function chooseFor(q: Quotation, convert: boolean) {
    setChoice({
      ...emptyChoice,
      mode: q.customer_id || convert ? 'existing' : 'walk',
      id: q.customer_id ?? '',
      name: q.walk_in_name ?? '',
      phone: q.walk_in_phone ?? '',
    })
  }
  const [jobTypeId, setJobTypeId] = useState('')
  const [description, setDescription] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [discount, setDiscount] = useState('0')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<QuoteLine[]>([{ ...blankLine }])
  const [sketch, setSketch] = useState<Sketch | null>(null)
  const [processing, setProcessing] = useState(false)
  const [materials, setMaterials] = useState<Material[]>([])
  const [catalogueError, setCatalogueError] = useState(false)
  const [sizes, setSizes] = useState<Size[] | null>(null)
  const [mode, setMode] = useState('Print')
  const [share, setShare] = useState<{ file: File; phone?: string | null } | null>(null)
  useEffect(() => {
    if (!printQuotation || mode === 'Print') return
    let active = true
    makePdf(document.getElementById('quotation-pdf')!, printQuotation.quotation_number)
      .then((file) => {
        if (!active) return
        if (mode === 'Download PDF') download(file)
        else
          setShare({ file, phone: printQuotation.customers?.phone || printQuotation.walk_in_phone })
      })
      .catch(() => {
        if (active) setError('Could not create PDF. Please retry or use Print.')
      })
      .finally(() => {
        if (active) {
          setPrintQuotation(null)
          setPrintBank(null)
        }
      })
    return () => {
      active = false
    }
  }, [printQuotation, mode])
  const [printing, setPrinting] = useState(false)
  const [printSketch, setPrintSketch] = useState<Sketch | null>(null)
  const [preview, setPreview] = useState<Quotation | null>(null)
  const si = language === 'si'
  useEffect(() => {
    if (!modalOpen) return
    const controller = new AbortController()
    Promise.all(
      ['standard-material-sizes', 'categories'].map(async (path) => {
        const response = await fetch('/api/' + path, { signal: controller.signal })
        if (!response.ok) throw Error()
        return response.json()
      }),
    )
      .then(([data, groups]) => {
        const subs: { id: string; name: string }[] = groups.categories.flatMap(
          (c: { subcategories: unknown[] }) => c.subcategories,
        )
        if (!controller.signal.aborted)
          setSizes(
            data.sizes
              .map((size: Size) => ({
                ...size,
                group: subs.find((sub) => sub.id === size.subcategory_id)?.name,
              }))
              .filter((size: Size) => size.group)
              .sort((a: Size, b: Size) => a.group.localeCompare(b.group)),
          )
      })
      .catch(() => {
        if (!controller.signal.aborted) setSizes([])
      })
    fetch('/api/products', { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error()
        const result = await r.json()
        if (!controller.signal.aborted) setMaterials(result.products ?? [])
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalogueError(true)
      })
    return () => controller.abort()
  }, [modalOpen])

  function addMaterial(m: Material) {
    addLine({
      ...blankLine,
      product_id: m.id,
      description: m.name,
      unit: m.unit,
      unit_price: String(m.selling_price ?? 0),
    })
  }
  function addLine(line: QuoteLine) {
    setLines((current) => {
      const last = current[current.length - 1]
      const empty =
        !last.description &&
        !last.product_id &&
        last.item_type === 'MATERIAL' &&
        last.unit === 'unit' &&
        last.quantity === '1' &&
        last.unit_price === '0'
      if (empty) return [...current.slice(0, -1), line]
      return current.length < 100 ? [...current, line] : current
    })
  }
  async function openDocument(quote: Quotation, bank: Bank | null, view = false) {
    setPrinting(true)
    setError('')
    try {
      let drawing: Sketch | null = null
      if (quote.has_sketch) {
        const result = await fetch('/api/quotations?sketch=' + encodeURIComponent(quote.id), {
          cache: 'no-store',
        })
        if (!result.ok) throw Error()
        drawing = await result.json()
        if (!drawing?.image) throw Error()
      }
      setPrintSketch(drawing)
      if (view) setPreview(quote)
      else {
        setPrintBank(bank)
        setPrintQuotation(quote)
      }
    } catch {
      setError('Could not load the drawing. Please retry before printing.')
    } finally {
      setPrinting(false)
    }
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [quotesResponse, customersResponse, typesResponse] = await Promise.all([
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
      if (!customersResponse.ok)
        throw new Error(customersResult.error || 'Unable to load customers.')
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

  const todayLK = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date())
  const overdue = (q: Quotation) =>
    q.status === 'SENT' && !!q.valid_until && q.valid_until < todayLK
  const followUps = quotations.filter((q) => q.status === 'SENT')
  const accepted = quotations.filter((q) => ['APPROVED', 'CONVERTED'].includes(q.status))
  const query = search.trim().toLowerCase()
  const visible = quotations.filter(
    (q) =>
      (!statusFilter || q.status === statusFilter) &&
      [
        q.quotation_number,
        q.title,
        q.walk_in_name,
        q.walk_in_phone,
        !q.customer_id ? 'Quick Quote Walk-in' : '',
        q.customers?.name,
        q.customers?.business_name,
        q.job_types?.name,
        q.jobs?.job_code,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query),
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

  const [revision, setRevision] = useState<Pick<Quotation, 'id' | 'quotation_number'> | null>(null)
  const [summary, setSummary] = useState(false)
  const [costs, setCosts] = useState<Costs | null>(null)
  async function revise(q: Quotation) {
    setPrinting(true)
    try {
      let drawing = null
      if (q.has_sketch) {
        const r = await fetch('/api/quotations?sketch=' + encodeURIComponent(q.id), {
          cache: 'no-store',
        })
        if (!r.ok) throw Error()
        drawing = await r.json()
        if (!drawing?.image) throw Error()
      }
      resetForm()
      setRevision(q)
      setCosts(q.estimate?.costs ?? null)
      setSketch(drawing)
      setTitle(q.title)
      chooseFor(q, false)
      setJobTypeId(q.job_type_id)
      setValidUntil(q.valid_until && q.valid_until >= todayLK ? q.valid_until : '')
      setDescription(q.description ?? '')
      setDiscount(String(q.discount_amount))
      setNotes(q.notes ?? '')
      setLines(
        q.quotation_items.map((i) => ({
          description: i.description,
          item_type: i.item_type,
          product_id: i.product_id ?? undefined,
          quantity: String(i.quantity),
          unit: i.unit,
          unit_price: String(i.unit_price),
        })),
      )
      setModalOpen(true)
    } catch {
      setError('Could not open this revision. Check the drawing and retry.')
    } finally {
      setPrinting(false)
    }
  }
  const key = 'quotation:v1:' + userId
  const [values, setValues] = useState<string[]>(Array(6).fill(''))
  const [restored, setRestored] = useState(false)
  const [storageFailed, setStorageFailed] = useState(false)

  useEffect(() => {
    if (!canManage) return
    const timer = window.setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(key)
        if (!raw) {if(shortcut==='new')setModalOpen(true); return}
        const draft = JSON.parse(raw)
        if (!draft.choice || !Array.isArray(draft.lines) || !Array.isArray(draft.values)) return
        setTitle(draft.title)
        setChoice(draft.choice)
        setJobTypeId(draft.jobTypeId)
        setDescription(draft.description)
        setValidUntil(draft.validUntil)
        setDiscount(draft.discount)
        setNotes(draft.notes)
        setLines(draft.lines)
        setSketch(draft.sketch)
        setCosts(draft.costs)
        setRevision(draft.revision)
        setValues(draft.values)
        setRestored(true)
        setModalOpen(true)
      } catch { setStorageFailed(true); if(shortcut==='new')setModalOpen(true) }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [key, canManage,shortcut])

  useEffect(() => {
    if (!modalOpen || !canManage) return
    try {
      sessionStorage.setItem(key, JSON.stringify({
        title, choice, jobTypeId, description, validUntil, discount, notes, lines, sketch, costs, values,
        revision: revision && { id: revision.id, quotation_number: revision.quotation_number },
      }))
      queueMicrotask(() => setStorageFailed(false))
    } catch { queueMicrotask(() => setStorageFailed(true)) }
  }, [key, canManage, modalOpen, title, choice, jobTypeId, description, validUntil, discount, notes, lines, sketch, costs, values, revision])

  useEffect(() => {
    if (!modalOpen || !(storageFailed || processing || saving || registering)) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [modalOpen, storageFailed, processing, saving, registering])

  function clearDraft() {
    try { sessionStorage.removeItem(key) } catch { /* Storage disabled */ }
    setRestored(false)
    setModalOpen(false)
  }

  function discard() {
    if (!window.confirm(si ? 'සුරැකී නැති මිල ගණන ඉවත් කරන්නද?' : 'Discard this unsaved quotation?')) return
    clearDraft()
    resetForm()
  }

  function resetForm() {
    setValues(Array(6).fill(''))
    setCosts(null)
    setRevision(null)
    setSketch(null)
    setSizes(null)
    setMaterials([])
    setCatalogueError(false)
    setTitle('')
    setChoice(emptyChoice)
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
    if (processing || saving || registering || choice.mode === 'new') return
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          costs,
          previous_id: revision?.id,
          sketch,
          customer_id: choice.mode === 'walk' ? null : choice.id,
          ...(choice.mode === 'walk'
            ? { walk_in: true, walk_in_name: choice.name, walk_in_phone: choice.phone }
            : {}),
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
      setStatusFilter('')
      setSearch('')
      setSuccess(t('Quotation created successfully.'))
      clearDraft()
      resetForm()
      await loadData()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to create quotation.')
    } finally {
      setSaving(false)
    }
  }

  async function updateQuotation(id: string, action: string, customerId?: string) {
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/quotations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          action === 'convert' ? { id, action, customer_id: customerId } : { id, status: action },
        ),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to update quotation.')
      setLinking(null)
      setSuccess(
        action === 'convert'
          ? t('Quotation converted into a workshop job.')
          : t('Quotation status updated.'),
      )
      await loadData()
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update quotation.')
    }
  }

  const subtotal = lines.reduce((sum, line) => sum + Math.round(lineAmount(line) * 100), 0) / 100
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: si ? 'සියලු මිල ගණන්' : 'All quotations', value: quotations.length, filter: '' },
          {
            label: si ? 'පිළිතුරු බලාපොරොත්තුවෙන්' : 'Follow-ups',
            value: followUps.length,
            filter: 'SENT',
            hint: (si ? 'කල් ඉකුත් වූ ' : 'Past validity · ') + followUps.filter(overdue).length,
          },
          {
            label: si ? 'වැඩ ඇරඹීමට' : 'Ready to create job',
            value: accepted.filter((q) => q.status === 'APPROVED').length,
            filter: 'APPROVED',
          },
          {
            label: si ? 'වැඩ බවට පත් කළ' : 'Converted to jobs',
            value: accepted.filter((q) => q.status === 'CONVERTED').length,
            filter: 'CONVERTED',
          },
        ].map((card) => (
          <button
            type="button"
            key={card.filter}
            aria-pressed={statusFilter === card.filter}
            onClick={() => {
              setSearch('')
              setStatusFilter(card.filter)
            }}
            className="rounded-xl border border-(--brand-line) bg-white p-4 text-left text-sm shadow-sm hover:border-(--brand-brown) aria-pressed:border-(--brand-brown) aria-pressed:ring-1 aria-pressed:ring-(--brand-brown)"
          >
            {card.label}
            <strong className="mt-1 block text-xl">{card.value}</strong>
            {card.hint && <span className="text-xs text-amber-800">{card.hint}</span>}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {t(error)}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
          {success}
        </p>
      )}

      <label className="flex flex-wrap items-center gap-3 text-sm">
        {si ? 'පාරිභෝගික පිටපත' : 'Customer print, PDF & WhatsApp'}
        <select
          disabled={printing || !!printQuotation || !!options}
          value={summary ? 'summary' : 'full'}
          onChange={(e) => setSummary(e.target.value === 'summary')}
          className="rounded-lg border border-(--brand-line) bg-white p-2"
        >
          <option value="full">{si ? 'සම්පූර්ණ විස්තර' : 'Detailed · include items'}</option>
          <option value="summary">{si ? 'සාරාංශය' : 'Summary · hide item breakdown'}</option>
        </select>
      </label>
      <section className="workshop-register quote-register overflow-hidden rounded-xl border border-(--brand-line) bg-white shadow-sm">
        <RegisterHeader kind="quotations" title={t('Quotation register')}
          count={loading ? '…' : visible.length + ' / ' + quotations.length + ' ' + t('quotation(s)')}
          search={search} onSearch={setSearch} label={t('Search quotations')}
          placeholder={t('Search by customer, quotation or job code')}>
          <select
            className={inputClass + ' sm:max-w-56'}
            value={statusFilter}
            aria-label={t('Status')}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">{t('All statuses')}</option>
            {Object.keys(statusStyles).map((status) => (
              <option value={status} key={status}>
                {t(status)}
              </option>
            ))}
          </select>
        </RegisterHeader>
        {quotations.length === 200 && (
          <p className="px-4 py-2 text-xs text-gray-600">
            {t('Search covers the latest 200 quotations.')}
          </p>
        )}
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">{t('Loading quotations...')}</p>
        ) : quotations.length > 0 && !visible.length ? (
          <p className="p-6 text-center text-sm">
            {t('No matching quotations.')}{' '}
            <button
              className="font-medium text-(--brand-brown) underline"
              onClick={() => {
                setSearch('')
                setStatusFilter('')
              }}
            >
              {t('Clear filters')}
            </button>
          </p>
        ) : quotations.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">
            {t('No quotations have been created yet.')}
          </p>
        ) : (
          <ul className="quote-list text-sm">
                {visible.map((quote) => (
                  <li key={quote.id}>
                    <div className="px-5 py-4">
                      <h3 className="font-semibold text-stone-900">{quote.title}</h3>
                      <p className="mt-1 font-mono text-xs text-(--brand-brown)">{quote.quotation_number}</p>
                      {quote.has_sketch && (
                        <button
                          type="button"
                          disabled={printing || !!printQuotation}
                          className="mt-2 inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-(--brand-line) px-3 text-sm font-semibold text-(--brand-brown) transition-colors enabled:hover:border-(--brand-brown) enabled:hover:bg-(--brand-brown) enabled:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-brown) disabled:cursor-wait disabled:opacity-60"
                          onClick={() => void openDocument(quote, null, true)}
                        >
                          {si ? 'කටු සටහන බලන්න' : 'View drawing'}
                        </button>
                      )}
                    </div>
                    <div data-label={t('Customer')} className="px-5 py-4 text-gray-700">
                      {quote.customer_id ? (
                        quote.customers?.business_name || quote.customers?.name
                      ) : (
                        <span>
                          Quick Quote {quote.walk_in_name} {quote.walk_in_phone}
                        </span>
                      )}
                    </div>
                    <div data-label={t('Job type')} className="px-5 py-4 text-gray-700">
                      {quote.job_types?.name ?? '—'}
                    </div>
                    <div data-label={t('Valid until')} className="px-5 py-4 text-gray-600">
                      {quote.valid_until ?? '—'}
                      {overdue(quote) && <strong className="ml-2 text-xs text-amber-800">{si ? 'කල් ඉකුත් වී ඇත' : 'Past validity'}</strong>}
                    </div>
                    <div
                      data-label={t('Total (LKR)')}
                      className="px-5 py-4 font-medium text-gray-900"
                    >
                      <strong className="text-lg tabular-nums">{formatLkr(quote.total_amount)}</strong>
                      {canManage && quote.estimate?.costs && (
                        <details className="text-xs mt-2 print:hidden">
                          <summary className="cursor-pointer">Internal estimate</summary>Cost{' '}
                          {formatLkr(costTotal(quote.estimate.costs))}
                          <br />
                          Expected profit{' '}
                          {formatLkr(quote.total_amount - costTotal(quote.estimate.costs))}
                        </details>
                      )}
                    </div>
                    <div data-label={t('Status')} className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyles[quote.status]}`}
                      >
                        {t(quote.status)}
                      </span>
                      {quote.estimate?.previous_number && (
                        <p className="text-xs">Revises {quote.estimate.previous_number}</p>
                      )}
                      {quote.job_id && (
                        <p className="mt-1 text-xs text-gray-500">
                          {t('Job created')} {quote.jobs?.job_code}
                        </p>
                      )}
                    </div>
                    <div data-actions="" className="px-5 py-4">
                      <div className="flex flex-wrap gap-2">
                        {canManage &&
                          ['DRAFT', 'SENT', 'REJECTED', 'EXPIRED'].includes(quote.status) && (
                            <button
                              disabled={printing || !!printQuotation}
                              className="text-xs font-semibold text-(--brand-brown)"
                              onClick={() => void revise(quote)}
                            >
                              <FilePenLine size={15} />{si ? 'සංශෝධනය' : 'Edit as revision'}
                            </button>
                          )}
                        {quote.status !== 'SUPERSEDED' &&
                          ['Print', 'Download PDF', 'WhatsApp'].map((action) => (
                            <button
                              key={action}
                              type="button"
                              onClick={() => {
                                setMode(action)
                                if (
                                  userRole === 'admin' &&
                                  !['REJECTED', 'EXPIRED'].includes(quote.status) &&
                                  quote.total_amount > 0
                                )
                                  setOptions(quote)
                                else void openDocument(quote, null)
                              }}
                              disabled={printing || !!printQuotation}
                              className="text-xs font-medium text-slate-700 hover:underline"
                            >
                              {action === 'Print' ? <Printer size={15} /> : action === 'WhatsApp' ? <MessageCircle size={15} /> : <FileDown size={15} />}
                              {action === 'Print' ? t('Print') : action}
                            </button>
                          ))}
                        {canManage && (
                          <>
                            {quote.status === 'DRAFT' && (
                              <button
                                onClick={() => void updateQuotation(quote.id, 'SENT')}
                                className="next-action"
                              >
                                {t('Mark sent')}
                              </button>
                            )}
                            {quote.status === 'SENT' && (
                              <>
                                {overdue(quote) ? (
                                  <button
                                    className="text-xs text-amber-800 underline"
                                    onClick={() => void updateQuotation(quote.id, 'EXPIRED')}
                                  >
                                    {si ? 'කල් ඉකුත් ලෙස සලකන්න' : 'Mark expired'}
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      onClick={() => void updateQuotation(quote.id, 'APPROVED')}
                                      className="next-action"
                                    >
                                      {t('Approve')}
                                    </button>
                                    <button
                                      onClick={() => void updateQuotation(quote.id, 'REJECTED')}
                                      className="text-xs font-medium text-red-700 hover:underline"
                                    >
                                      {t('Reject')}
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                            {quote.status === 'APPROVED' && !quote.job_id && (
                              <button
                                onClick={() => {
                                  if (quote.customer_id) void updateQuotation(quote.id, 'convert')
                                  else {
                                    chooseFor(quote, true)
                                    setError('')
                                    setLinking(quote)
                                  }
                                }}
                                className="next-action"
                              >
                                {t('Create job')}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
          </ul>
        )}
        {preview && printSketch && (
          <dialog
            ref={(node) => {
              if (node && !node.open) node.showModal()
            }}
            onClose={() => setPreview(null)}
            className="fixed inset-0 m-auto w-[min(95vw,56rem)] rounded-xl bg-white p-5 backdrop:bg-black/50"
          >
            <div className="flex justify-between gap-3">
              <strong>
                {preview.quotation_number} · {preview.title}
              </strong>
              <button onClick={() => setPreview(null)}>{t('Close')}</button>
            </div>
            <Drawing sketch={printSketch} print />
          </dialog>
        )}
        {options && (
          <PrintOptions
            actionLabel={mode === 'Print' ? undefined : mode}
            reference={options.quotation_number}
            close={() => setOptions(null)}
            print={(bank) => {
              void openDocument(options, bank)
              setOptions(null)
            }}
          />
        )}
      </section>
      {share && <ShareQuotation {...share} close={() => setShare(null)} />}
      {printQuotation && (
        <article
          id={mode === 'Print' ? 'quotation-print-sheet' : 'quotation-pdf'}
          className={
            mode === 'Print'
              ? 'hidden bg-white text-gray-900 print:block'
              : 'bg-white text-gray-900'
          }
        >
          <PrintLetterhead
            autoPrint={mode === 'Print'}
            onError={() => {
              setPrintQuotation(null)
              setError('Letterhead or drawing could not load. Please retry printing.')
            }}
          />
          <main className="px-1 py-7">
            <div className="flex items-start justify-between gap-6">
              <div>
                <h2 className="text-2xl font-bold tracking-wide">{t('Quotation')}</h2>
                <p className="mt-2 text-sm text-gray-600">{printQuotation.quotation_number}</p>
              </div>
              <div className="text-right text-sm">
                <p>
                  <strong>{t('Date')}:</strong>{' '}
                  {new Intl.DateTimeFormat(language === 'si' ? 'si-LK' : 'en-LK', {
                    dateStyle: 'long',
                  }).format(new Date(printQuotation.created_at))}
                </p>
                {printQuotation.valid_until && (
                  <p className="mt-1">
                    <strong>{t('Valid until')}:</strong> {printQuotation.valid_until}
                  </p>
                )}
              </div>
            </div>
            {(printQuotation.customers ||
              printQuotation.walk_in_name ||
              printQuotation.walk_in_phone) && (
              <section className="mt-7 border-l-4 border-[#b99469] bg-gray-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {t('Prepared for')}
                </p>
                <p className="mt-1 font-semibold">
                  {printQuotation.customers?.business_name ||
                    printQuotation.customers?.name ||
                    printQuotation.walk_in_name}
                </p>
                {(printQuotation.customers?.billing_address ||
                  printQuotation.customers?.address) && (
                  <p className="mt-1 whitespace-pre-line text-sm text-gray-600">
                    {printQuotation.customers?.billing_address || printQuotation.customers?.address}
                  </p>
                )}
                {(printQuotation.customers?.phone || printQuotation.walk_in_phone) && (
                  <p className="mt-1 text-sm text-gray-600">
                    {printQuotation.customers?.phone || printQuotation.walk_in_phone}
                  </p>
                )}
                {printQuotation.customers?.email && (
                  <p className="text-sm text-gray-600">{printQuotation.customers.email}</p>
                )}
              </section>
            )}
            <h3 className="mt-6 text-lg font-semibold">{printQuotation.title}</h3>
            {printQuotation.description && (
              <p className="mt-2 whitespace-pre-line text-sm text-gray-700">
                {printQuotation.description}
              </p>
            )}
            {printSketch && <Drawing sketch={printSketch} print />}
            {!summary && (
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
                      <td className="px-2 py-3 text-right">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="px-2 py-3 text-right">{formatLkr(Number(item.unit_price))}</td>
                      <td className="py-3 pl-2 text-right">{formatLkr(Number(item.line_total))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="ml-auto mt-5 w-64 space-y-2 text-sm">
              <p className="flex justify-between">
                <span>{t('Subtotal')}</span>
                <span>{formatLkr(Number(printQuotation.subtotal))}</span>
              </p>
              {Number(printQuotation.discount_amount) > 0 && (
                <p className="flex justify-between">
                  <span>{t('Discount (LKR)')}</span>
                  <span>− {formatLkr(Number(printQuotation.discount_amount))}</span>
                </p>
              )}
              <p className="flex justify-between border-t-2 border-gray-800 pt-2 text-base font-bold">
                <span>{t('Total')}</span>
                <span>{formatLkr(Number(printQuotation.total_amount))}</span>
              </p>
            </div>
            {printBank && (
              <TransferDetails bank={printBank} reference={printQuotation.quotation_number} />
            )}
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

      {linking && (
        <dialog
          ref={(node) => {
            if (node && !node.open) node.showModal()
          }}
          onCancel={(e) => {
            if (registering || saving) e.preventDefault()
            else setLinking(null)
          }}
          className="m-auto w-[94vw] max-w-xl space-y-4 rounded-xl bg-white p-5 backdrop:bg-black/50"
        >
          <h2 className="font-bold">Create job · {linking.quotation_number}</h2>
          <p className="text-sm">
            Select or register a customer for {linking.title}. {linking.walk_in_name}{' '}
            {linking.walk_in_phone}
          </p>
          <QuotationCustomer
            value={choice}
            change={setChoice}
            customers={customers}
            added={addCustomer}
            si={si}
            busy={registering || saving}
            setBusy={setRegistering}
            allowWalk={false}
          />
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-4">
            <button disabled={saving || registering} onClick={() => setLinking(null)}>
              Cancel
            </button>
            <button
              className="rounded-lg bg-(--brand-brown) px-4 py-2 text-white disabled:opacity-50"
              disabled={saving || registering || choice.mode !== 'existing' || !choice.id}
              onClick={async () => {
                setSaving(true)
                try {
                  await updateQuotation(linking.id, 'convert', choice.id)
                } finally {
                  setSaving(false)
                }
              }}
            >
              Create job
            </button>
          </div>
        </dialog>
      )}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4">
          <div className="max-h-[94dvh] w-full max-w-5xl overflow-y-auto overscroll-contain rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {revision
                    ? 'Revise ' + revision.quotation_number
                    : t('Create workshop quotation')}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  {revision
                    ? 'Saving creates a new draft and keeps the old quotation as superseded.'
                    : t('Prices are recorded in Sri Lankan rupees (LKR).')}
                </p>
              </div>
              <button
                type="button"
                disabled={saving || processing || registering}
                onClick={discard}
                aria-label={t('Close')}
                className="text-2xl text-gray-400 hover:text-gray-700"
              >
                ×
              </button>
            </div>
            <form onSubmit={createQuotation} className="space-y-5 px-4 pt-5 sm:px-6">
              <p role="status" className={'rounded-lg px-3 py-2 text-xs ' + (storageFailed ? 'bg-amber-50 text-amber-900' : 'bg-stone-50 text-stone-700')}>
                {storageFailed
                  ? si ? 'තාවකාලිකව සුරැකීමට නොහැක. Refresh කිරීමට පෙර සුරකින්න.' : 'Draft backup unavailable. Save before refreshing.'
                  : (restored ? (si ? 'පෙර සටහන නැවත ලබා ගත්තා. ' : 'Draft restored. ') : '') +
                    (si ? 'මෙම tab එක තුළ පමණක් තාවකාලිකව සුරැකේ. අවසන් වූ පසු Save quotation ඔබන්න.' : 'Backed up in this tab only. Select Save quotation to register it.')}
              </p>
              {!jobTypes.length && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p>{t('Add an active job type to create a quotation.')}</p>
                  <div className="mt-3 flex gap-4">
                    {!jobTypes.length && (
                      <button
                        type="button"
                        onClick={() => onNavigate('job-types')}
                        className="font-semibold text-blue-700 hover:underline"
                      >
                        {t('Go to job types')}
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className={labelClass}>{t('Quotation title *')}</span>
                  <input
                    required
                    minLength={2}
                    maxLength={150}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    className={inputClass}
                  />
                </label>
                <QuotationCustomer
                  value={choice}
                  change={setChoice}
                  customers={customers}
                  added={addCustomer}
                  locked={!!revision}
                  si={si}
                  busy={registering || saving}
                  setBusy={setRegistering}
                />
                <label>
                  <span className={labelClass}>{t('Job type *')}</span>
                  <select
                    required
                    value={jobTypeId}
                    onChange={(event) => setJobTypeId(event.target.value)}
                    className={inputClass}
                  >
                    <option value="">{t('Select job type')}</option>
                    {jobTypes.map((jobType) => (
                      <option key={jobType.id} value={jobType.id}>
                        {jobType.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className={labelClass}>{t('Valid until')}</span>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(event) => setValidUntil(event.target.value)}
                    className={inputClass}
                  />
                </label>
                <label>
                  <span className={labelClass}>{t('Description')}</span>
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>

              <p className="text-xs text-stone-600">{si ? 'වැඩයක් බවට පත් කළ පසු නම, විස්තරය හා සැලැස්ම සේවකයන්ට පෙනේ. මිල ගණන් ඒවාට ඇතුළත් නොකරන්න.' : 'Staff can see the job title, description and drawing after conversion. Keep prices and private details out of these fields.'}</p>
              <Measurements values={values} setValues={setValues} si={si} description={description} change={setDescription} />
              <QuotationSketch
                sketch={sketch}
                change={setSketch}
                busy={processing || saving}
                si={si}
                upload={async (file) => {
                  setProcessing(true)
                  setError('')
                  try {
                    setSketch(await prepareSketch(file))
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Unable to read drawing.')
                  } finally {
                    setProcessing(false)
                  }
                }}
              />
              <div className="space-y-3">
                <section className="space-y-3 rounded-xl border border-(--brand-line) p-4">
                  <h3 className="font-semibold">
                    {si ? 'ද්‍රව්‍ය සහ වෙනත් ගාස්තු' : 'Materials & charges'}
                  </h3>
                  <select
                    aria-label="Add standard size"
                    className={inputClass}
                    value=""
                    disabled={!sizes?.length || lines.length >= 100}
                    onChange={(e) => {
                      const size = sizes?.find((item) => item.id === e.target.value)
                      if (!size) return
                      const matches = materials.filter(
                        (m) => m.standard_material_size_id === size.id,
                      )
                      if (matches.length === 1) addMaterial(matches[0])
                      else
                        addLine({
                          ...blankLine,
                          description: size.group + ' ' + size.size_name,
                          unit: /bar|pipe|tube/i.test(size.group)
                            ? 'Bar'
                            : /sheet/i.test(size.group)
                              ? 'Sheet'
                              : 'unit',
                        })
                    }}
                  >
                    <option value="">
                      {sizes === null
                        ? 'Loading standard sizes…'
                        : !sizes.length
                          ? 'No standard sizes available'
                          : si
                            ? 'සම්මත ප්‍රමාණයක් එක් කරන්න'
                            : 'Add standard size'}
                    </option>
                    {sizes?.map((size) => (
                      <option key={size.id} value={size.id}>
                        {size.group} · {size.size_name} {size.suggested_sku}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Add catalogue material"
                    className={inputClass}
                    value=""
                    disabled={!materials.length || lines.length >= 100}
                    onChange={(e) => {
                      const m = materials.find((item) => item.id === e.target.value)
                      if (m) addMaterial(m)
                    }}
                  >
                    <option value="">
                      {catalogueError
                        ? 'Catalogue unavailable · Add lines manually'
                        : materials.length
                          ? si
                            ? 'ද්‍රව්‍ය ලැයිස්තුවෙන් එක් කරන්න'
                            : 'Add from material catalogue'
                          : 'No catalogue materials loaded · Add manually'}
                    </option>
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.sku} · {m.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-stone-600">
                    {si
                      ? 'ප්‍රමාණ සහ විකුණුම් මිල ඇතුළත් කරන්න. තොග අඩු නොවේ.'
                      : 'Check units and enter customer prices for unpriced sizes. All lines appear on the quotation. Stock is unchanged.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {extras.map(([name, type, unit]) => (
                      <button
                        key={name}
                        type="button"
                        disabled={lines.length >= 100}
                        className="rounded-lg border border-(--brand-line) px-3 py-2 text-sm font-medium text-(--brand-brown) hover:bg-(--brand-sand)"
                        onClick={() =>
                          addLine({
                            ...blankLine,
                            description: type === 'OTHER' ? '' : name,
                            item_type: type,
                            unit,
                          })
                        }
                      >
                        + {t(name)}
                      </button>
                    ))}
                  </div>
                </section>
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">{t('Quotation lines')}</h3>
                  <button
                    type="button"
                    onClick={() => setLines((current) => [...current, { ...blankLine }])}
                    disabled={lines.length >= 100}
                    className="text-sm font-medium text-blue-700 hover:underline disabled:opacity-50"
                  >
                    + {t('Add line')}
                  </button>
                </div>
                {lines.map((line, index) => (
                  <div
                    key={index}
                    className="grid gap-2 rounded-lg border border-gray-200 p-3 sm:grid-cols-12"
                  >
                    <label className="min-w-0 sm:col-span-3">
                      <span className={labelClass}>{t('Line description')}</span>
                      <input
                        aria-label={t('Line description')}
                        required
                        maxLength={250}
                        placeholder={t('Description')}
                        value={line.description}
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((item, i) =>
                              i === index ? { ...item, description: event.target.value } : item,
                            ),
                          )
                        }
                        className={inputClass}
                      />
                    </label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Line type')}</span>
                      <select
                        aria-label={t('Line type')}
                        value={line.item_type}
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((item, i) =>
                              i === index
                                ? {
                                    ...item,
                                    product_id: undefined,
                                    item_type: event.target.value as QuoteLine['item_type'],
                                  }
                                : item,
                            ),
                          )
                        }
                        className={inputClass}
                      >
                        <option value="MATERIAL">{t('Material')}</option>
                        <option value="LABOUR">{t('Labour')}</option>
                        <option value="SERVICE">{t('Service')}</option>
                        <option value="OTHER">{t('Other')}</option>
                      </select>
                    </label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Quantity')}</span>
                      <input
                        aria-label={t('Quantity')}
                        required
                        type="number"
                        min={isBarUnit(line.unit) ? 1 : 0.001}
                        step={isBarUnit(line.unit) ? 1 : 0.001}
                        value={line.quantity}
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((item, i) =>
                              i === index ? { ...item, quantity: event.target.value } : item,
                            ),
                          )
                        }
                        className={inputClass}
                      />
                      {isBarUnit(line.unit) && (
                        <span className="block text-xs text-(--brand-brown)">
                          Full bars only · offcuts stay in stock
                        </span>
                      )}
                    </label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Unit')}</span>
                      <input
                        aria-label={t('Unit')}
                        required
                        maxLength={30}
                        value={line.unit}
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((item, i) =>
                              i === index ? { ...item, unit: event.target.value } : item,
                            ),
                          )
                        }
                        className={inputClass}
                      />
                    </label>
                    <label className="min-w-0 sm:col-span-2">
                      <span className={labelClass}>{t('Unit price LKR')}</span>
                      <input
                        aria-label={t('Unit price LKR')}
                        required
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.unit_price}
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((item, i) =>
                              i === index ? { ...item, unit_price: event.target.value } : item,
                            ),
                          )
                        }
                        className={inputClass}
                      />
                    </label>
                    <button
                      type="button"
                      aria-label={t('Remove line')}
                      onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
                      disabled={lines.length <= 1}
                      className="rounded-lg px-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-30 sm:col-span-1"
                    >
                      ×
                    </button>
                    <div className="flex flex-wrap justify-between text-sm sm:col-span-12">
                      <span className="text-stone-500">
                        {materials
                          .filter((m) => m.id === line.product_id)
                          .map((m) => {
                            const requested = lines
                              .filter((l) => l.product_id === m.id)
                              .reduce((n, l) => n + Number(l.quantity), 0)
                            return (
                              <span key={m.id}>
                                {m.sku}{' '}
                                {m.current_stock != null && (
                                  <>
                                    {' '}
                                    · On hand {m.current_stock} {m.unit}{' '}
                                    {lines.some(
                                      (l) => l.product_id === m.id && l.unit !== m.unit,
                                    ) ? (
                                      '· Check units'
                                    ) : requested > m.current_stock ? (
                                      <strong className="text-amber-800">
                                        {' '}
                                        · Short {Number(
                                          (requested - m.current_stock).toFixed(3),
                                        )}{' '}
                                        {m.unit}
                                      </strong>
                                    ) : null}
                                  </>
                                )}
                              </span>
                            )
                          })}
                      </span>
                      <strong className="tabular-nums">{formatLkr(lineAmount(line))}</strong>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <section className="print:hidden col-span-full space-y-3 rounded-xl border border-(--brand-line) bg-stone-50 p-4">
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={!!costs}
                      onChange={(e) =>
                        setCosts(e.target.checked ? { materials: 0, labour: 0, other: 0 } : null)
                      }
                    />
                    {si
                      ? 'අභ්‍යන්තර වියදම් ඇස්තමේන්තුව'
                      : 'Internal estimate · excluded from customer documents'}
                  </label>
                  {costs && (
                    <>
                      <div className="grid gap-3 sm:grid-cols-3">
                        {(['materials', 'labour', 'other'] as const).map((key) => (
                          <label key={key} className="text-sm capitalize">
                            {key} cost (LKR)
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className={inputClass}
                              value={costs[key] || ''}
                              placeholder="0"
                              onChange={(e) =>
                                setCosts({ ...costs, [key]: Number(e.target.value) })
                              }
                            />
                          </label>
                        ))}
                      </div>
                      <p className="text-sm">
                        Estimated cost {formatLkr(costTotal(costs))} ·{' '}
                        <strong
                          className={total < costTotal(costs) ? 'text-red-700' : 'text-green-800'}
                        >
                          Expected profit {formatLkr(total - costTotal(costs))}{' '}
                          {total > 0
                            ? ' (' + (((total - costTotal(costs)) * 100) / total).toFixed(1) + '%)'
                            : ''}
                        </strong>
                      </p>
                    </>
                  )}
                </section>
                <label>
                  <span className={labelClass}>{t('Discount (LKR)')}</span>
                  <input
                    type="number"
                    min="0"
                    max={subtotal}
                    step="0.01"
                    value={discount}
                    onChange={(event) => setDiscount(event.target.value)}
                    className={inputClass}
                  />
                </label>
                <label>
                  <span className={labelClass}>{t('Notes')}</span>
                  <input
                    maxLength={2000}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    className={inputClass}
                  />
                </label>
                <div className="sm:col-span-2 flex flex-wrap justify-end gap-4 rounded-lg bg-(--brand-sand) p-4 text-sm">
                  <span>
                    {t('Subtotal')}: <strong>{formatLkr(subtotal)}</strong>
                  </span>
                  <span>
                    {t('Total')}:{' '}
                    <strong className="text-lg text-gray-900">{formatLkr(total)}</strong>
                  </span>
                </div>
              </div>
              <div className="sticky bottom-0 flex flex-wrap justify-end gap-3 border-t bg-white py-3">
                {error && (
                  <p role="alert" className="w-full rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {t(error)}
                  </p>
                )}
                <button
                  type="button"
                  onClick={discard}
                  disabled={saving || processing || registering}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={
                    processing || saving || registering || choice.mode === 'new' || !jobTypes.length
                  }
                  className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50"
                >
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
