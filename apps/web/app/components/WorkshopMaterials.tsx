'use client'
import { useState, useEffect, useRef, type FormEvent } from 'react'
import { Boxes, Scissors, Plus, MapPin, ChevronDown, Search } from 'lucide-react'
import Image from 'next/image'
import { useLanguage } from '../i18n/language'
import PieceRegister from './InventoryManagement'
import LengthInput from './LengthInput'
import {
  materialSections,
  pieceCuts,
  mm,
  priority,
  type Piece,
  type Need,
} from '@/lib/workshopMaterials'
import { formatLength } from '@/lib/length'
type Go = (section: string, id?: string) => void
type Props = { reorder?:boolean; section: string; role: string; initial: string; go: Go }
type Material = {
  id: string
  sku: string
  name: string
  category: string | null
  subcategory_name?: string | null
  subcategory_image_url?: string | null
  unit: string
  is_active?: boolean
  current_stock: number
  tracking_method: string
  reorder_level: number
  rack?: string
}
type Job = { id: string; job_code: string; title: string; status: string }
type Entry = {
  transaction_code?: string
  transaction_date?: string
  usage_code?: string
  usage_date?: string
  created_at?: string
  job_code?: string
  product_name?: string
  source_length?: number
  remaining_length?: number
  length_unit?: string
  cut_lengths?: { line_cost: number }[]
  issue_reference?: string
  issue_code?: string
  supplier_name?: string
  job_title?: string
  notes?: string
  reference_number?: string
  items?: {
    product_id?: string
    product_name: string
    quantity: number
    unit: string
    unit_cost: number
  }[]
}
const panel = 'rounded-xl border border-(--brand-line) bg-white p-4 sm:p-5 shadow-sm'
const btn =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-(--brand-line) bg-white px-3 py-2 text-sm font-medium hover:bg-(--brand-sand) disabled:opacity-50'
const mainBtn =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50'
const field = 'mt-1 block w-full min-w-0 rounded-lg border border-gray-300 bg-white p-2.5 text-sm'
const fmt = (v: number) => formatLength(Number(v.toFixed(5)), 'mm')
async function read(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal, cache: 'no-store' })
  const data = await res.json()
  if (!res.ok) throw Error(data.error || 'Could not load workshop records.')
  return data
}
function useRows<T>(url: string, key: string) {
  const [state, set] = useState<{ url: string; rows: T[]; error?: string }>()
  useEffect(() => {
    if (!url) return
    const c = new AbortController()
    async function load() {
      const rows: T[] = []
      for (let page = 1; ; page++) {
        const data = await read(url + (url.includes('?') ? '&' : '?') + 'page=' + page, c.signal)
        const batch = data[key] ?? []
        rows.push(...batch)
        if (!data.total || rows.length >= data.total || !batch.length) break
      }
      if (!c.signal.aborted) set({ url, rows })
    }
    load().catch((e) => {
      if (!c.signal.aborted) set({ url, rows: [], error: e.message })
    })
    return () => c.abort()
  }, [url, key])
  return {
    rows: state?.url === url ? state.rows : [],
    loading: !!url && state?.url !== url,
    error: state?.url === url ? state.error : '',
  }
}
function usePieces(id: string, inactive = false) {
  return useRows<Piece>(
    id
      ? '/api/inventory/items?available_only=true&sources=true&page_size=500&product_id=' +
          id +
          '&include_inactive=' +
          inactive
      : '',
    'items',
  )
}
const tabs: Record<string, string[][]> = {
  categories: [
    ['categories', 'Material Categories'],
    ['standard-material-sizes', 'Standard Material Sizes'],
    ['products', 'Materials'],
  ],
  'use-materials': [
    ['material-reservations', 'Material Reservations'],
    ['material-issue', 'Material Issue'],
    ['material-cutting', 'Material Cutting & Offcuts'],
    ['material-usage', 'Material Usage'],
    ['material-returns', 'Material Returns'],
  ],
}
export default function WorkshopMaterials(props: Props) {
  const { section, role, go } = props
  const { t, language } = useLanguage()
  const parent = materialSections[section] || section
  const manager = ['admin', 'manager'].includes(role)
  const links = tabs[parent]
  const si = language === 'si'
  return (
    <>
      {links && (
        <div className="mb-5 space-y-2 text-sm">
          {parent === 'categories' && (
            <p className="text-gray-600">
              {si
                ? 'පළමුව වර්ගය, පසුව ප්‍රමාණය සහ ද්‍රව්‍යය සකසන්න.'
                : 'Set up once. Choose a category, define a size, then create the material.'}
            </p>
          )}
          <details open={section !== 'use-materials'}>
            {parent === 'use-materials' ? (
              <summary className="cursor-pointer font-medium text-(--brand-brown)">
                {si ? 'වෙන් කිරීම් හා කලින් නිකුත් කළ ද්‍රව්‍ය' : 'Reservations & previously issued materials'}
              </summary>
            ) : (
              <summary className="hidden" />
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {links.map(([id, title], i) => (
                <button
                  key={id}
                  className={
                    btn +
                    (section === id
                      ? ' font-bold ring-1 ring-(--brand-brown) text-(--brand-brown)'
                      : '')
                  }
                  onClick={() => go(id)}
                >
                  {parent === 'categories' && (
                    <span className="text-(--brand-brown)">{i + 1}.</span>
                  )}
                  {t(title)}
                </button>
              ))}
            </div>
          </details>
        </div>
      )}
      {section === 'inventory' && <Stock {...props} manager={manager} />}
      {section === 'use-materials' &&
        (manager ? <UseStock {...props} /> : <p>Ask a manager to issue materials.</p>)}
      {section === 'material-history' &&
        (manager ? <History /> : <p>Ask a manager to view purchase and job records.</p>)}
    </>
  )
}
function Stock({ go, manager, initial,reorder }: Props & { manager: boolean }) {
  const [q, search] = useState(initial)
  const [which, filter] = useState(reorder?'reorder':'all')
  const [selected, select] = useState('')
  const { language, t } = useLanguage()
  const si = language === 'si'
  const [inactive, setInactive] = useState(false)
  const { rows, error, loading } = useRows<Material>(
    '/api/inventory?racks=true&include_inactive=' + inactive,
    'materials',
  )
  const matches = rows
    .filter(
      (m) =>
        [m.name, m.sku, m.category].join(' ').toLowerCase().includes(q.trim().toLowerCase()) &&
        (which === 'all' || (which==='reorder' && m.current_stock<=m.reorder_level) ||
          (which === 'empty'
            ? m.current_stock <= 0
            : which === 'low'
              ? m.current_stock > 0 && m.current_stock <= m.reorder_level
              : m.tracking_method === which)),
    )
    .sort(
      (a, b) =>
        priority(a.category) - priority(b.category) ||
        Number(b.current_stock > 0) - Number(a.current_stock > 0),
    )
  return (
    <div className="space-y-4 text-sm text-gray-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('My Stock')}</h1>
          <p className="mt-1 text-gray-600">
            {si
              ? 'ඉතිරි කැබලි හා සම්පූර්ණ දිග බැලීමට ද්‍රව්‍යයක් තෝරන්න.'
              : 'Select a material to see full bars, usable pieces and storage locations.'}
          </p>
        </div>
        {manager && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={inactive}
              onChange={(e) => setInactive(e.target.checked)}
            />
            {si ? 'අක්‍රිය ද්‍රව්‍යත් පෙන්වන්න' : 'Include inactive materials'}
          </label>
        )}
      </div>
      <div className={panel + ' space-y-3'}>
        <label className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 focus-within:ring-1">
          <Search size={18} />
          <input
            type="search"
            aria-label="Find material"
            className="w-full py-3 outline-none"
            placeholder={si ? 'නම, අංකය හෝ වර්ගය සොයන්න' : 'Search box bar, pipe, SKU or category'}
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {[
            ['all', 'All'],
            ...(reorder?[[ 'reorder',si?'නැවත ගත යුතු':'To reorder']]:[]),
            ['INDIVIDUAL', 'Bars & pieces'],
            ['BULK', 'Supplies'],
            [
              'low',
              (si ? 'අඩු තොග' : 'Low stock') +
                ' · ' +
                rows.filter((m) => m.current_stock > 0 && m.current_stock <= m.reorder_level)
                  .length,
            ],
            [
              'empty',
              (si ? 'තොග නැත' : 'Out of stock') +
                ' · ' +
                rows.filter((m) => m.current_stock <= 0).length,
            ],
          ].map(([id, title]) => (
            <button key={id} className={which === id ? mainBtn : btn} onClick={() => filter(id)}>
              {title}
            </button>
          ))}
        </div>
      </div>
      <p role="status">{loading ? 'Loading stock…' : error || matches.length + ' materials'}</p>
      {matches.map((m) => (
        <article key={m.id} className={panel}>
          <div className="flex flex-wrap items-center gap-3">
            <button
              className="flex min-w-0 flex-1 basis-60 items-center gap-3 text-left"
              aria-expanded={selected === m.id}
              onClick={() => select(m.id === selected ? '' : m.id)}
            >
              {m.subcategory_image_url ? (
                <Image
                  src={m.subcategory_image_url}
                  alt=""
                  width={112}
                  height={112}
                  unoptimized
                  className="size-12 shrink-0 rounded-lg border border-(--brand-line) bg-white object-contain sm:size-14"
                />
              ) : (
                <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-(--brand-sand) text-(--brand-brown) sm:size-14">
                  <Boxes size={20} />
                </span>
              )}
              <span className="flex-1 wrap-anywhere">
                <strong className="block text-base">
                  {m.name}
                  {m.is_active === false && ' · Inactive'}
                </strong>
                <span className="text-gray-500">
                  {[m.sku, m.category, m.subcategory_name, m.rack].filter(Boolean).join(' · ')}
                </span>
              </span>
              <ChevronDown className={selected === m.id ? 'rotate-180' : ''} size={16} />
            </button>
            <strong
              className={m.current_stock <= m.reorder_level ? 'text-amber-800' : 'text-emerald-800'}
            >
              {m.current_stock} {m.tracking_method === 'INDIVIDUAL' ? 'pcs' : m.unit}
            </strong>
            {manager && m.is_active !== false && (
              <div className="flex flex-wrap gap-2">
                <button className={btn} onClick={() => go('material-receipts', m.id)}>
                  <Plus size={15} />
                  {t('Add Stock')}
                </button>
                <button
                  className={mainBtn}
                  disabled={m.current_stock <= 0}
                  onClick={() => go('use-materials', m.id)}
                >
                  <Scissors size={15} />
                  {t('Use Materials')}
                </button>
              </div>
            )}
          </div>
          {selected === m.id &&
            (m.tracking_method === 'INDIVIDUAL' ? (
              <Breakdown material={m} manager={manager} />
            ) : (
              <div className="mt-3 border-t border-gray-200 pt-3">
                Counted in {m.unit} · Reorder at {m.reorder_level} {m.unit}.{' '}
                {m.rack || 'No rack assigned'}
                {manager && <BulkReceipts id={m.id} />}
              </div>
            ))}
        </article>
      ))}
    </div>
  )
}
function BulkReceipts({ id }: { id: string }) {
  const { rows, error, loading } = useRows<Entry>(
    '/api/material-receipts?product_id=' + id,
    'receipts',
  )
  if (error || loading || !rows.length)
    return <p className="mt-2">{error || (loading ? 'Loading…' : 'No receipts recorded.')}</p>
  function receipt(r: Entry) {
    return (
      <p key={r.transaction_code} className="mt-2 wrap-anywhere">
        {new Date(r.transaction_date!).toLocaleDateString('en-GB', { timeZone: 'Asia/Colombo' })} ·{' '}
        {r.supplier_name || 'Supplier not recorded'} · {r.reference_number || r.transaction_code} ·{' '}
        {r.items
          ?.filter((i) => i.product_id === id)
          .map((i) => i.quantity + ' ' + i.unit)
          .join(', ')}
      </p>
    )
  }
  return (
    <div className="mt-3 rounded-lg bg-gray-50 p-3">
      <strong>Latest receipt</strong>
      {receipt(rows[0])}
      {rows.length > 1 && (
        <details className="mt-2">
          <summary className="cursor-pointer font-medium">
            Earlier receipts ({rows.length - 1})
          </summary>
          {rows.slice(1).map(receipt)}
        </details>
      )}
    </div>
  )
}
function Breakdown({ material, manager }: { material: Material; manager: boolean }) {
  const [full, setFull] = useState(false)
  const si = useLanguage().language === 'si'
  return (
    <div className="mt-4 border-t border-gray-200 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          {si ? 'නැවත ඇණවුම් මට්ටම' : 'Reorder level'} · {material.reorder_level} {material.unit}
        </p>
        <button className={btn} aria-expanded={full} onClick={() => setFull(!full)}>
          {full ? (si ? 'විස්තර වසන්න' : 'Hide details') : si ? 'සියලු විස්තර' : 'View full details'}
        </button>
      </div>
      {full ? (
        <PieceRegister id={material.id} inactive={material.is_active === false} manager={manager} />
      ) : (
        <AvailablePieces
          id={material.id}
          inactive={material.is_active === false}
          manager={manager}
        />
      )}
    </div>
  )
}
function AvailablePieces({
  id,
  inactive,
  manager,
}: {
  id: string
  inactive: boolean
  manager: boolean
}) {
  const { rows, loading, error } = usePieces(id, inactive)
  if (loading || error || !rows.length)
    return <p className="mt-4">{loading ? 'Checking lengths…' : error || 'No pieces in stock.'}</p>
  const usable = rows.filter((r) => !r.reserved_job_id && !r.reserved)
  const groups = new Map<string, Piece[]>()
  for (const r of rows) {
    const k = [r.item_type, mm(r), r.location, r.reserved_job_id, r.reserved].join('|')
    groups.set(k, [...(groups.get(k) || []), r])
  }
  return (
    <div className="mt-4 space-y-2 border-t border-gray-200 pt-3">
      <p className="font-semibold">
        Available · {usable.length} pcs{' '}
        {usable.some((p) => mm(p) > 0) &&
          ' · Measured length ' + fmt(usable.reduce((n, r) => n + mm(r), 0))}
      </p>
      {[...groups.values()]
        .sort((a, b) => a[0].item_type.localeCompare(b[0].item_type) || mm(b[0]) - mm(a[0]))
        .map((group) => {
          const r = group[0]
          return (
            <details key={r.id} className="rounded-lg bg-gray-50 p-3">
              <summary className="cursor-pointer">
                <strong
                  className={r.item_type === 'OFFCUT' ? 'text-amber-800' : 'text-emerald-800'}
                >
                  {r.item_type === 'OFFCUT' ? 'Cut piece' : mm(r) ? 'Full bar' : 'Original'}
                </strong>{' '}
                · {mm(r) ? formatLength(Number(r.current_length), r.length_unit) : 'Whole piece'} ×{' '}
                {group.length}{' '}
                {r.location && (
                  <span>
                    <MapPin className="inline" size={14} /> {r.location}
                  </span>
                )}{' '}
                {r.reserved || r.reserved_job_id ? ' · Reserved' : ' · Available'}
                {group.slice(0, 1).map((p) => (
                  <span key={p.id} className="mt-1 block text-xs text-gray-600 wrap-anywhere">
                    {p.received_at &&
                      new Date(p.received_at).toLocaleDateString('en-GB', {
                        timeZone: 'Asia/Colombo',
                      })}{' '}
                    {manager && p.source} {group.length > 1 ? ' · +' + (group.length - 1) : ''}
                  </span>
                ))}
              </summary>
              {group.map((p) => (
                <p className="mt-2 wrap-anywhere text-xs" key={p.id}>
                  {p.inventory_code} ·{' '}
                  {p.received_at &&
                    new Date(p.received_at).toLocaleDateString('en-GB', {
                      timeZone: 'Asia/Colombo',
                    })}{' '}
                  {manager && (p.source || 'Source not recorded')}
                </p>
              ))}
            </details>
          )
        })}
    </div>
  )
}

function UseStock({ initial, go }: Props) {
  const { t, language } = useLanguage()
  const [job, setJob] = useState('')
  const [material, setMaterial] = useState(initial)
  const [reload, refresh] = useState(0)
  const [success, setSuccess] = useState('')
  const jobs = useRows<Job>('/api/jobs', 'jobs')
  const materials = useRows<Material>('/api/inventory?stock=' + reload, 'materials')
  const chosen = materials.rows.find((m) => m.id === material)
  const activeJobs = jobs.rows.filter((j) => !['COMPLETED', 'CANCELLED'].includes(j.status))
  const selected = activeJobs.find((j) => j.id === job)
  return (
    <div className="space-y-4 text-sm text-gray-900">
      <h1 className="text-2xl font-bold">{t('Use Materials')}</h1>
      <p>
        {language === 'si'
          ? 'අලුතින් ගන්නා ද්‍රව්‍ය පමණක් තෝරන්න. කලින් නිකුත් කළ ඒවා නැවත ඇතුළත් නොකරන්න.'
          : 'For stock still on the rack. Already issued? Use the options above to avoid counting it twice.'}
      </p>
      {success && (
        <div className="rounded-xl bg-green-50 p-4 text-green-800" role="status">
          {success}{' '}
          <button className="underline" onClick={() => go('inventory')}>
            {t('My Stock')}
          </button>
        </div>
      )}
      {(jobs.error || materials.error) && <p role="alert">{jobs.error || materials.error}</p>}
      <div className={panel + ' grid gap-3 sm:grid-cols-2'}>
        <label className="min-w-0 font-medium">
          1 · Workshop job
          <select
            className={field}
            value={job}
            onChange={(e) => {
              setJob(e.target.value)
              setSuccess('')
            }}
          >
            <option value="">
              {jobs.loading
                ? 'Loading…'
                : activeJobs.length
                  ? 'Choose an open job'
                  : 'No open jobs'}
            </option>
            {activeJobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} · {j.job_code}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 font-medium">
          2 · Material
          <select
            className={field}
            value={material}
            onChange={(e) => {
              setMaterial(e.target.value)
              setSuccess('')
            }}
          >
            <option value="">Choose material</option>
            {materials.rows.map((m) => (
              <option value={m.id} key={m.id}>
                {m.name} · {m.sku} ({m.current_stock} {m.unit})
              </option>
            ))}
          </select>
        </label>
      </div>
      {chosen && selected && (
        <Plan
          key={job + material + reload}
          m={chosen}
          job={selected}
          done={() => {
            setSuccess('Stock updated for ' + selected.title + ' · ' + chosen.name)
            refresh((x) => x + 1)
            setMaterial('')
          }}
        />
      )}
    </div>
  )
}
function Plan({ m, job, done }: { m: Material; job: Job; done: () => void }) {
  const bulk = m.tracking_method === 'BULK'
  const { rows, error, loading } = usePieces(bulk ? '' : m.id)
  const [qty, setQty] = useState('1')
  const [entries, setEntries] = useState<Record<string, Need[]>>({})
  const [whole, setWhole] = useState(false)
  const [ids, setIds] = useState<string[]>([])
  const [scrap, setScrap] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const request = useRef({ body: '', id: '' })
  const pieces = rows.filter((r) => !r.reserved_job_id || r.reserved_job_id === job.id)
  const cutting = !bulk && !whole && pieces.some((p) => mm(p) > 0)
  const selected = pieces.filter((p) => ids.includes(p.id))
  const selectedCuts = selected.map((piece) => {
    const lines = entries[piece.id] ?? [{ length: '', quantity: '1' }]
    return { piece, lines, result: pieceCuts(piece, lines) }
  })
  const valid = bulk
    ? Number(qty) > 0 && Number(qty) <= m.current_stock
    : selected.length > 0 &&
      selected.length <= 100 &&
      (!cutting || selectedCuts.every(({ result }) => result && result.left >= 0))
  function change(id: string, lines: Need[]) {
    setEntries((prev) => ({ ...prev, [id]: lines }))
    setScrap((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid || busy) return
    const data = {
      product: m.id,
      job: job.id,
      ...(bulk
        ? { quantity: Number(qty) }
        : {
            pieces: cutting
              ? selectedCuts.map(({ piece: p, result }) => ({
                  id: p.id,
                  length: Number(p.current_length),
                  unit: p.length_unit,
                  cuts: result!.cuts,
                  ...(result!.left > 0 && scrap[p.id] !== undefined
                    ? { scrapKg: Number(scrap[p.id]) }
                    : {}),
                }))
              : selected.map(({ id }) => ({ id })),
          }),
    }
    if (
      !window.confirm(
        'Use ' +
          m.name +
          ' for ' +
          job.title +
          '? This records actual consumption and updates stock.',
      )
    )
      return
    const body = JSON.stringify(data)
    if (request.current.body !== body) request.current = { body, id: crypto.randomUUID() }
    setBusy(true)
    setProblem('')
    try {
      const r = await fetch('/api/workshop-stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, request: request.current.id }),
      })
      const result = await r.json()
      if (!r.ok) throw Error(result.error)
      done()
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Check history before retrying.')
    } finally {
      setBusy(false)
    }
  }
  if (error || loading) return <p>{error || 'Checking pieces…'}</p>
  if (!bulk && !pieces.length)
    return <p>No free pieces for this job. Check reservations or add stock.</p>
  return (
    <form onSubmit={submit} className={panel + ' space-y-4'}>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <legend className="mb-3 text-lg font-semibold">3 · {m.name}</legend>
        {bulk ? (
          <div>
            <label>
              Quantity used ({m.unit})
              <input
                required
                className={field}
                type="number"
                max={m.current_stock}
                min={m.unit === 'Piece' ? 1 : 0.001}
                step={m.unit === 'Piece' ? 1 : 0.001}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </label>
            <p className="mt-2">
              Stock after use · {Number((m.current_stock - Number(qty)).toFixed(3))} {m.unit}
            </p>
          </div>
        ) : (
          <>
            {pieces.some((p) => mm(p) > 0) && (
              <div className="flex gap-2">
                <button
                  type="button"
                  className={cutting ? mainBtn : btn}
                  onClick={() => {
                    setWhole(false)
                    setIds([])
                    setEntries({})
                    setScrap({})
                  }}
                >
                  Cut to size
                </button>
                <button
                  type="button"
                  className={whole ? mainBtn : btn}
                  onClick={() => {
                    setWhole(true)
                    setIds([])
                    setEntries({})
                    setScrap({})
                  }}
                >
                  Use whole pieces
                </button>
              </div>
            )}
            <details open className="rounded-lg border border-gray-200 p-3">
              <summary className="cursor-pointer font-medium">
                {cutting ? 'Select the bars or pieces you cut' : 'Tick the pieces used'} ·{' '}
                {ids.length} selected
              </summary>
              <div className="max-h-64 overflow-y-auto">
                {pieces.map((p) => (
                  <label
                    className="flex items-center gap-3 border-t border-gray-100 py-2"
                    key={p.id}
                  >
                    <input
                      value={p.id}
                      disabled={cutting && !mm(p)}
                      type="checkbox"
                      checked={ids.includes(p.id)}
                      onChange={(e) => {
                        setIds(e.target.checked ? [...ids, p.id] : ids.filter((i) => i !== p.id))
                        if (!e.target.checked) change(p.id, [{ length: '', quantity: '1' }])
                      }}
                    />
                    <span className="wrap-anywhere">
                      {p.item_type === 'OFFCUT' ? 'Cut piece' : 'Full piece'} ·{' '}
                      {mm(p) ? fmt(mm(p)) : 'Whole'} {p.location}{' '}
                      {p.reserved_job_id && ' · Reserved for job'}
                      <small className="block text-gray-500">{p.inventory_code}</small>
                    </span>
                  </label>
                ))}
              </div>
            </details>
            {cutting &&
              selectedCuts.map(({ piece: p, lines, result }) => {
                const left = result?.left ?? 0
                return (
                  <section
                    key={p.id}
                    data-piece={p.id}
                    className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4"
                  >
                    <h3 className="font-semibold">
                      {fmt(mm(p))} · {p.item_type === 'OFFCUT' ? 'Cut piece' : 'Full piece'}{' '}
                      {p.location}
                    </h3>
                    <p className="wrap-anywhere text-xs text-gray-600">{p.inventory_code}</p>
                    {lines.map((line, i) => (
                      <div key={i} className="flex flex-wrap items-end gap-3">
                        <div className="min-w-0 flex-1 basis-64">
                          <LengthInput
                            label={'Cut length ' + (i + 1)}
                            value={line.length}
                            fixed
                            unit="mm"
                            required
                            change={(length) =>
                              change(
                                p.id,
                                lines.map((r, j) => (i === j ? { ...r, length } : r)),
                              )
                            }
                          />
                        </div>
                        <label className="w-24">
                          Pieces
                          <input
                            type="number"
                            className={field}
                            required
                            min={1}
                            max={100}
                            value={line.quantity}
                            onChange={(e) =>
                              change(
                                p.id,
                                lines.map((r, j) =>
                                  i === j ? { ...r, quantity: e.target.value } : r,
                                ),
                              )
                            }
                          />
                        </label>
                        {lines.length > 1 && (
                          <button
                            type="button"
                            className={btn}
                            onClick={() =>
                              change(
                                p.id,
                                lines.filter((_, j) => i !== j),
                              )
                            }
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      className={btn}
                      disabled={lines.length >= 100}
                      onClick={() => change(p.id, [...lines, { quantity: '1', length: '' }])}
                    >
                      + Another length
                    </button>
                    {!result ? (
                      <p>Enter the lengths cut from this piece (up to 100 cuts).</p>
                    ) : left < 0 ? (
                      <p role="alert" className="text-red-700">
                        Cuts exceed this piece by {fmt(-left)}.
                      </p>
                    ) : left > 0 ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <strong>Left · {fmt(left)}</strong>
                        <select
                          aria-label="Remainder"
                          className={btn}
                          value={scrap[p.id] === undefined ? 'keep' : 'scrap'}
                          onChange={(e) => {
                            const next = { ...scrap }
                            if (e.target.value === 'keep') delete next[p.id]
                            else next[p.id] = ''
                            setScrap(next)
                          }}
                        >
                          <option value="keep">Keep in stock</option>
                          <option value="scrap">Scrap</option>
                        </select>
                        {scrap[p.id] !== undefined && (
                          <label>
                            Measured scrap (kg)
                            <input
                              className={field}
                              required
                              type="number"
                              min="0.001"
                              step="0.001"
                              value={scrap[p.id]}
                              onChange={(e) => setScrap({ ...scrap, [p.id]: e.target.value })}
                            />
                          </label>
                        )}
                      </div>
                    ) : (
                      <p>No remainder</p>
                    )}
                  </section>
                )
              })}
          </>
        )}
        {problem && (
          <p role="alert" className="text-red-700">
            {problem}
          </p>
        )}
        <button className={mainBtn} disabled={!valid || busy}>
          {busy ? 'Updating…' : 'Confirm & update stock'}
        </button>
      </fieldset>
    </form>
  )
}

function History() {
  const [mode, setMode] = useState('receipts')
  const [q, setQ] = useState('')
  const receipts = mode === 'receipts'
  const { rows, error, loading } = useRows<Entry>('/api/material-' + mode, mode)
  const list = rows.filter((r) =>
    [
      r.supplier_name,
      r.reference_number,
      r.transaction_code,
      r.job_title,
      r.notes,
      r.product_name,
      r.job_code,
      r.usage_code,
      r.issue_reference,
      r.issue_code,
      ...(r.items ?? []).map((i) => i.product_name),
    ]
      .join(' ')
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  )
  return (
    <div className="space-y-4 text-sm">
      <h1 className="text-2xl font-bold">Stock history</h1>
      <div className="flex flex-wrap gap-2">
        {Object.entries({
          receipts: 'Last 50 receipts',
          issues: 'Job issues',
          cuts: 'Cutting & offcuts',
          usage: 'Whole pieces & supplies',
          returns: 'Returns',
        }).map(([id, label]) => (
          <button key={id} className={mode === id ? mainBtn : btn} onClick={() => setMode(id)}>
            {label}
          </button>
        ))}
      </div>
      <input
        type="search"
        className={field}
        placeholder="Search supplier, bill, material or job"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <p>{error || (loading ? 'Loading…' : list.length + ' records')}</p>
      {!error && !loading && list.length > 0 && ['cuts', 'usage'].includes(mode) && (
        <div className={panel}>
          Cost of displayed {mode === 'cuts' ? 'cuts' : 'usage'} ·{' '}
          <strong>
            LKR{' '}
            {list
              .reduce(
                (n, r) =>
                  n +
                  (r.cut_lengths?.reduce((sum, c) => sum + Number(c.line_cost), 0) ??
                    r.items?.reduce((sum, i) => sum + i.unit_cost * i.quantity, 0) ??
                    0),
                0,
              )
              .toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </strong>
        </div>
      )}
      {list.map((r) => (
        <details key={r.transaction_code || r.usage_code} className={panel}>
          <summary className="cursor-pointer wrap-anywhere">
            <strong>
              {receipts
                ? r.supplier_name ||
                  (r.notes?.startsWith('[Opening stock')
                    ? 'Opening stock'
                    : 'Supplier not recorded')
                : r.job_title || r.job_code}
            </strong>{' '}
            ·{' '}
            {new Date(r.transaction_date || r.usage_date || r.created_at || '').toLocaleDateString(
              'en-GB',
              { timeZone: 'Asia/Colombo' },
            )}{' '}
            · {r.reference_number || r.transaction_code || r.usage_code}
          </summary>
          <p className="my-2 text-gray-600">{r.notes}</p>
          {r.source_length != null && (
            <p>
              {r.product_name} · {formatLength(r.source_length, r.length_unit)} · Remainder{' '}
              {formatLength(Number(r.remaining_length), r.length_unit)} · LKR{' '}
              {r.cut_lengths
                ?.reduce((total, cut) => total + cut.line_cost, 0)
                .toLocaleString('en-LK')}
            </p>
          )}
          {r.items?.map((i, index) => (
            <p className="border-t border-gray-100 py-2" key={index}>
              {i.product_name} · {i.quantity} {i.unit} · LKR{' '}
              {(i.quantity * i.unit_cost).toLocaleString('en-LK')}
            </p>
          ))}
        </details>
      ))}
    </div>
  )
}
