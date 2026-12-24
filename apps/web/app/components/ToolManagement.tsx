'use client'

import { ImagePlus, X } from 'lucide-react'
import SectionNavigation, { toolLinks } from './SectionNavigation'
import ToolDashboard from './ToolDashboard'
import ToolSticker from './ToolSticker'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import Image from 'next/image'
import { checkedOut, toolPages, toolStates, workshopDate, type Tool, type ToolData } from '@/lib/tools'
import ToolCategoryGuide, { CategoryPicture, CategoryDescription } from './ToolCategoryGuide'
import { useLanguage } from '../i18n/language'

const field = 'mt-1 block w-full rounded-lg border border-gray-300 bg-white p-2.5 text-sm text-gray-900'
const button =
  'rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50'
const primary =
  'rounded-lg bg-(--brand-brown) px-4 py-2 text-sm font-semibold text-white disabled:opacity-50'
const panel = 'rounded-xl border border-gray-200 bg-white p-5'
const money = (value: number | null) =>
  value == null
    ? '—'
    : 'LKR ' + value.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const displayDate = (value?: string | null) =>
  value
    ? new Date(value + 'T00:00:00').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'
const names = {
  AVAILABLE: 'ලබාගත හැක',
  ISSUED: 'නිකුත් කර ඇත',
  AT_WORKSITE: 'වැඩබිමේ',
  UNDER_MAINTENANCE: 'අලුත්වැඩියාවේ',
  DAMAGED: 'හානි වී ඇත',
  LOST: 'අස්ථානගතයි',
  RETIRED: 'භාවිතයෙන් ඉවත් කර ඇත',
}

async function compress(file: File, size = 640) {
  if (file.size > 8000000 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw Error('Select a JPG, PNG or WebP under 8 MB.')
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1, size / Math.max(bitmap.width, bitmap.height))
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const image = canvas.toDataURL('image/jpeg', 0.75)
  if (image.length > 300000) throw Error('Choose a smaller photo.')
  return image
}

function CategoryEditor({
  close,
  saveError,
  category,
  save,
  busy,
}: {
  close: () => void
  saveError: string
  category?: ToolData['categories'][number]
  save: (payload: Record<string, string>) => void
  busy: boolean
}) {
  const { language } = useLanguage()
  const l = (en: string, si: string) => (language === 'si' ? si : en)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector<HTMLElement>('input[type=text],textarea')?.focus()
    return () => el.close()
  }, [])
  const [description, setDescription] = useState(category?.description ?? '')
  const picker = useRef<HTMLInputElement>(null)
  const [filename, setFilename] = useState('')
  const [image, setImage] = useState('')
  const [name, setName] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  return (
    <dialog
      ref={dialog}
      aria-labelledby="category-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      className="m-auto w-[min(36rem,94vw)] max-h-[90dvh] rounded-2xl bg-white text-stone-900 shadow-xl backdrop:bg-black/45"
    >
      <header className="flex items-center justify-between gap-4 border-b border-(--brand-line) px-5 py-4">
        <h2 id="category-title" className="text-lg font-semibold wrap-anywhere">
          {category
            ? l('Edit details', 'විස්තර වෙනස් කරන්න') + ' · ' + category.name
            : l('Add category', 'වර්ගය එක් කරන්න')}
        </h2>
        <button
          type="button"
          disabled={busy}
          className={button}
          aria-label={l('Close', 'වසන්න')}
          onClick={close}
        >
          ×
        </button>
      </header>
      <form
        className="flex flex-wrap items-center gap-4 p-5 text-sm"
        onSubmit={(event) => {
          event.preventDefault()
          if (working || error) return
          if (category)
            save({
              action: 'category_edit',
              category_id: category.id,
              image,
              description: description.trim(),
            })
          else save({ action: 'category', name: name.trim(), image, description: description.trim() })
        }}
      >
        <CategoryPicture
          category={{
            id: 'preview',
            name: category?.name || name,
            sample_image: image || category?.sample_image,
          }}
        />
        {!category && (
          <label className="min-w-0 flex-auto">
            {l('Category name', 'වර්ගයේ නම')} *
            <input
              className={field}
              required
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Cutting Tools"
            />
          </label>
        )}
        <div className="w-full min-w-0">
          <p className="mb-2 font-medium">{l('Sample photo', 'උදාහරණ ඡායාරූපය')}</p>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-(--brand-line) bg-stone-50 p-3">
            <input
              hidden
              ref={picker}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={working || busy}
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                e.target.value = ''
                setError('')
                setWorking(true)
                try {
                  setImage(await compress(file, 220))
                  setFilename(file.name)
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Invalid image')
                } finally {
                  setWorking(false)
                }
              }}
            />
            <button
              type="button"
              disabled={working || busy}
              onClick={() => picker.current?.click()}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-(--brand-brown) bg-white px-4 py-2 font-semibold text-(--brand-brown) transition-colors hover:bg-(--brand-sand) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-brown) disabled:cursor-wait disabled:opacity-60"
            >
              <ImagePlus size={18} aria-hidden="true" />
              {image || category?.sample_image
                ? l('Change photo', 'ඡායාරූපය වෙනස් කරන්න')
                : l('Choose photo', 'ඡායාරූපය තෝරන්න')}
            </button>
            <div className="min-w-0 flex-1 basis-36 text-xs text-stone-600">
              <p aria-live="polite" className="wrap-anywhere font-medium text-stone-800">
                {working ? l('Preparing photo…', 'සකසමින්…') : filename}
              </p>
              <p>JPG, PNG, WebP · {l('Up to 8 MB', 'උපරිම 8 MB')}</p>
            </div>
            {(image || error) && (
              <button
                type="button"
                className={button + ' cursor-pointer'}
                disabled={busy || working}
                aria-label={l('Clear selection', 'තේරීම ඉවත් කරන්න')}
                onClick={() => {
                  setImage('')
                  setFilename('')
                  setError('')
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
        <label className="w-full min-w-0">
          {l('Description & example tools (optional)', 'විස්තරය සහ උදාහරණ උපකරණ (අනිවාර්ය නැත)')}
          <textarea
            className={field}
            rows={2}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={l(
              'e.g. Tools for cutting steel – cut-off saw, angle grinder',
              'උදා. වානේ කැපීමට භාවිත කරන උපකරණ – කටර්, ග්‍රයින්ඩර්',
            )}
          />
          <span className="flex justify-between gap-2 text-xs text-stone-600">
            <span>
              {l(
                'Shown in Register tool. Leave blank to use built-in examples where available.',
                'උපකරණ ලියාපදිංචියේදී පෙන්වයි. හිස්ව තැබුවොත් තිබෙන පෙරනිමි උදාහරණ පෙන්වයි.',
              )}
            </span>
            <span>{description.length}/500</span>
          </span>
        </label>
        {(error || saveError) && (
          <p role="alert" className="w-full text-red-700">
            {error || saveError}
          </p>
        )}
        <footer className="flex w-full justify-end gap-2 border-t border-(--brand-line) pt-4">
          <button type="button" className={button} disabled={busy} onClick={close}>
            {l('Cancel', 'අවලංගු කරන්න')}
          </button>
          <button className={primary} disabled={working || busy || !!error || (!category && !name.trim())}>
            {category ? l('Save changes', 'වෙනස්කම් සුරකින්න') : l('Add category', 'වර්ගය එක් කරන්න')}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
type Props = { section: string; admin: boolean; navigate: (id: string) => void }
export default function ToolManagement({ section, admin, navigate }: Props) {
  const { language, t } = useLanguage()
  const l = (en: string, si: string) => (language === 'si' ? si : en)
  const label = (s: Tool['status']) => (language === 'si' ? names[s] : s.replaceAll('_', ' '))
  const [data, setData] = useState<ToolData>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState('')
  const [photo, setPhoto] = useState('')
  const [damage, setDamage] = useState<{ id: number; image: string }>()
  async function viewDamage(id: number) {
    if (damage?.id === id) {
      setDamage(undefined)
      return
    }
    try {
      const r = await fetch('/api/tools?damage=' + id)
      const result = await r.json()
      if (!result.image) throw Error()
      setDamage({ id, image: result.image })
    } catch {
      setError('Unable to load damage photo.')
    }
  }
  const registration = useRef('')
  const lock = useRef(false)
  const today = workshopDate()
  const tools = data?.tools ?? []
  const categories = data?.categories ?? []
  const history = data?.history ?? []
  const byId = new Map(tools.map((tool) => [tool.id, tool]))
  const current = new Map(history.map((m) => [m.tool_id + '-' + m.version, m]))
  const last = (tool: Tool) => current.get(tool.id + '-' + tool.version)
  const overdue = (tool: Tool) => checkedOut(tool) && (last(tool)?.expected_return ?? '9999') < today
  const action =
    section === 'tools-issue'
      ? 'issue'
      : section === 'tools-return'
        ? 'return'
        : section === 'tools-categories'
          ? 'category'
          : section === 'tools-register'
            ? 'register'
            : 'status'
  const choices = tools.filter((tool) =>
    action === 'issue' ? tool.status === 'AVAILABLE' : action === 'return' ? checkedOut(tool) : true,
  )
  const identity = (tool: Tool) => tool.code + ' · ' + tool.name
  const query = search
    .trim()
    .replace(/^(TL-[\w-]+)\s*·\s*/i, '$1 ')
    .toLowerCase()
  const match = (tool: Tool) =>
    [
      tool.code,
      tool.name,
      tool.legacy_code,
      tool.serial_number,
      tool.location,
      tool.brand,
      tool.model,
      last(tool)?.holder,
    ]
      .join(' ')
      .toLowerCase()
      .includes(query)
  const filtered = tools.filter((tool) => match(tool) && (!filter || filter === tool.status))
  const [page, setPage] = useState(0)
  const events = history.filter(
    (m) =>
      !search.trim() ||
      [
        byId.get(m.tool_id)?.code,
        byId.get(m.tool_id)?.name,
        byId.get(m.tool_id)?.legacy_code,
        m.actor_name,
        m.holder,
        m.notes,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query),
  )
  const tool = choices.find((x) => x.id === selected)
  const serviceDue = tools
    .filter(
      (a) =>
        a.status !== 'RETIRED' &&
        a.next_service &&
        Date.parse(a.next_service) <= Date.parse(today) + 7 * 86400000,
    )
    .sort((a, b) => a.next_service!.localeCompare(b.next_service!))
  const repairTotal = (id?: string) =>
    history.reduce(
      (sum, m) => sum + (!id || m.tool_id === id ? Math.round(Number(m.repair_cost || 0) * 100) : 0),
      0,
    ) / 100
  const nextService = (a?: Tool) =>
    data?.service && (
      <label>
        {l('Next service date', 'ඊළඟ සේවා දිනය')}
        <input className={field} type="date" name="next_service" defaultValue={a?.next_service || ''} />
      </label>
    )
  const listing = section === 'tools-list'
  const size = 20

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/tools', { signal: controller.signal, cache: 'no-store' })
      .then(async (r) => {
        const result = await r.json()
        if (!r.ok) throw Error(result.error)
        if (!controller.signal.aborted) setData(result)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message)
      })
    return () => controller.abort()
  }, [reload])

  useEffect(() => {
    if (!listing || !selected) return
    const controller = new AbortController()
    fetch('/api/tools?photo=' + selected, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error('Unable to load photo.')
        const result = await r.json()
        if (!controller.signal.aborted) setPhoto(result.image ?? '')
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message)
      })
    return () => controller.abort()
  }, [listing, selected])

  const [editor, setEditor] = useState<ToolData['categories'][number] | 'new' | null>(null)
  async function saveCategory(payload: Record<string, string>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await res.json()
      if (!res.ok) throw Error(result.error)
      refresh()
      setNotice(
        payload.action === 'category_delete'
          ? l('Category deleted', 'වර්ගය මකා දැමුවා')
          : l('Category saved', 'වර්ගය සුරකින ලදී'),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save category.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function refresh() {
    setEditor(null)
    setError('')
    setData(undefined)
    setReload((v) => v + 1)
    setPage(0)
    setSelected('')
    setPhoto('')
  }
  function go(id: string, asset?: Tool) {
    setSelected(asset?.id ?? '')
    setPhoto('')
    setSearch('')
    setFilter('')
    setPage(0)
    setNotice('')
    setError('')
    navigate(id)
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current) return
    const editing = event.currentTarget.dataset.edit === 'true'
    const form = new FormData(event.currentTarget)
    if (
      form.get('status') === 'RETIRED' &&
      !window.confirm(
        l(
          'Retire this tool permanently? It cannot be issued again.',
          'මෙම උපකරණය ස්ථිරවම භාවිතයෙන් ඉවත් කරන්නද? එය නැවත නිකුත් කළ නොහැක.',
        ),
      )
    )
      return
    lock.current = true
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const image = form.get('image')
      form.delete('image')
      const payload: Record<string, unknown> = {
        ...Object.fromEntries(form),
        action: editing ? 'edit' : action,
      }
      if (image instanceof File && image.size) payload.image = await compress(image)
      if (action === 'register') {
        registration.current ||= crypto.randomUUID()
        payload.registration_id = registration.current
      } else if (action !== 'category') {
        if (!tool) throw Error('Select a tool.')
        payload.tool_id = tool.id
        payload.version = tool.version
      }
      const response = await fetch('/api/tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) throw Error(result.error)
      registration.current = ''
      const code = action === 'register' ? result.code : tool?.code
      go(action === 'category' ? 'tools-categories' : 'tools-list')
      refresh()
      const savedName = action === 'register' || editing ? String(form.get('name')).trim() : tool?.name
      const savedLabel = code && savedName ? code + ' · ' + savedName : code
      setNotice([savedLabel, l('Saved successfully', 'සුරකින ලදී')].filter(Boolean).join(' · '))
      if (savedLabel) setSearch(savedLabel)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save. Refresh and check the register.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const states = (values: readonly Tool['status'][]) =>
    values.map((s) => (
      <option key={s} value={s}>
        {label(s)}
      </option>
    ))
  const picker = (
    <input
      type="search"
      aria-label="Search tools"
      className={field}
      placeholder={l('Search name, code or holder', 'නම, අංකය හෝ ලබාගත් අය සොයන්න')}
      value={search}
      onChange={(e) => {
        setSearch(e.target.value)
        setPage(0)
      }}
    />
  )
  const stamp = (asset: Tool) => (
    <span
      className={
        'rounded-full px-2 py-1 text-xs font-semibold ' +
        (asset.status === 'AVAILABLE'
          ? 'bg-green-50 text-green-800'
          : overdue(asset) || ['DAMAGED', 'LOST'].includes(asset.status)
            ? 'bg-red-50 text-red-800'
            : 'bg-amber-50 text-amber-800')
      }
    >
      {label(asset.status)}
    </span>
  )
  const pager = (count: number) => (
    <div className="flex items-center justify-end gap-3 text-sm">
      <button className={button} disabled={!page} onClick={() => setPage(page - 1)}>
        ←
      </button>
      {page + 1} / {Math.max(1, Math.ceil(count / size))}
      <button className={button} disabled={(page + 1) * size >= count} onClick={() => setPage(page + 1)}>
        →
      </button>
    </div>
  )
  const movement = tool && (
    <form key={tool.id} onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <strong>
          {tool.code} · {tool.name}
        </strong>{' '}
        {stamp(tool)}
        {action === 'issue' && tool.next_service && tool.next_service <= today && (
          <p className="mt-2 rounded-lg bg-amber-50 p-2 text-amber-900">
            {l('Check service before issuing', 'නිකුත් කිරීමට පෙර සේවාව පරීක්ෂා කරන්න')} ·{' '}
            {displayDate(tool.next_service)}
          </p>
        )}
        {checkedOut(tool) && (
          <p>
            {last(tool)?.holder} · {last(tool)?.event_date} → {last(tool)?.expected_return || '—'}
          </p>
        )}
      </div>
      <label>
        {action === 'return'
          ? l('Actual return date', 'ආපසු ලැබුණු දිනය')
          : action === 'issue'
            ? l('Issue date', 'නිකුත් කළ දිනය')
            : l('Date', 'දිනය')}
        <input className={field} name="event_date" type="date" required defaultValue={today} max={today} />
      </label>
      <label>
        {l('Status', 'තත්ත්වය')}
        <select className={field} name="status">
          {states(
            action === 'issue'
              ? ['ISSUED', 'AT_WORKSITE']
              : action === 'return'
                ? ['AVAILABLE', 'DAMAGED', 'UNDER_MAINTENANCE']
                : checkedOut(tool)
                  ? ['LOST']
                  : toolStates.filter(
                      (s) =>
                        (admin || s !== 'RETIRED') &&
                        s !== 'ISSUED' &&
                        s !== 'AT_WORKSITE' &&
                        s !== tool.status,
                    ),
          )}
        </select>
      </label>
      {action === 'issue' && (
        <>
          <label>
            {l('Received by (optional)', 'ලබාගත් අය (අත්‍යවශ්‍ය නැත)')}
            <input className={field} name="holder" placeholder="@username" maxLength={120} />
          </label>
          <label>
            {l('Expected return', 'ආපසු දීමට නියමිත දිනය')}
            <input className={field} name="expected_return" type="date" />
          </label>
        </>
      )}
      <label>
        {action === 'return'
          ? l('Condition after return', 'ආපසු ලැබුණු තත්ත්වය')
          : action === 'issue'
            ? l('Condition before issue', 'නිකුත් කිරීමට පෙර තත්ත්වය')
            : l('Condition', 'භෞතික තත්ත්වය')}
        <input className={field} required maxLength={100} name="condition" defaultValue={tool.condition} />
      </label>
      <label>
        {t('Notes')}
        <input className={field} name="notes" maxLength={1000} />
      </label>
      {action !== 'issue' && data?.service && (
        <>
          <label>
            {l('New repair cost (LKR)', 'මෙවර අලුත්වැඩියා වියදම (රු.)')}
            <input
              className={field}
              type="number"
              min="0"
              step="0.01"
              name="repair_cost"
              placeholder="0.00"
            />
          </label>
          {nextService(tool)}
          <label>
            {l('Damage photo', 'හානියේ ඡායාරූපය')}
            <input type="file" className={field} accept="image/*" name="image" />
          </label>
        </>
      )}
      <button disabled={busy} className={primary}>
        {busy
          ? '…'
          : action === 'issue'
            ? t('Issue tool')
            : action === 'return'
              ? t('Return tool')
              : l('Update status', 'තත්ත්වය වෙනස් කරන්න')}
      </button>
    </form>
  )
  return (
    <div className="space-y-4 text-sm text-gray-900">
      <SectionNavigation
        kind="tools"
        items={toolLinks}
        activeSection={section}
        onSelect={(id) => go(id)}
        disabled={busy}
      />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t(toolPages.find(([id]) => id === section)![1])}</h1>
        <button className={button} disabled={busy} onClick={refresh}>
          {t('Refresh')}
        </button>
      </header>
      {notice && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-green-800">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
          {error}
        </p>
      )}
      {!data && !error && <p>{l('Loading tools…', 'උපකරණ ලබාගනිමින්…')}</p>}
      {data && (
        <>
          {section === 'tools' && (
            <ToolDashboard
              data={data}
              today={today}
              last={last}
              label={(s) =>
                language === 'si' ? names[s] : s[0] + s.slice(1).toLowerCase().replaceAll('_', ' ')
              }
              go={go}
              details={(a) => {
                go('tools-list', a)
                setSearch(a.code)
              }}
              list={(state) => {
                go('tools-list')
                setFilter(state)
              }}
            />
          )}
          {section === 'tools-reports' && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[null, ...toolStates].map((s) => (
                  <button
                    key={s || 'all'}
                    className={panel + ' text-left'}
                    onClick={() => {
                      go('tools-list')
                      setFilter(s || '')
                    }}
                  >
                    <span className="text-xs text-gray-500">{s ? label(s) : t('All tools')}</span>
                    <strong className="mt-1 block text-2xl">
                      {s ? tools.filter((a) => a.status === s).length : tools.length}
                    </strong>
                  </button>
                ))}
              </div>
              {!tools.length && (
                <button
                  className={primary}
                  onClick={() => go(categories.length ? 'tools-register' : 'tools-categories')}
                >
                  {categories.length ? t('Register tool') : t('Tool categories')} →
                </button>
              )}
              <div className={panel}>
                <h2 className="font-bold">
                  {l('Overdue returns', 'කල් ඉකුත් වූ භාරදීම්')} · {tools.filter(overdue).length}
                </h2>
                {tools.filter(overdue).map((a) => (
                  <button
                    key={a.id}
                    className="mt-3 block text-left text-red-700"
                    onClick={() => go('tools-return', a)}
                  >
                    {a.code} · {a.name} · {last(a)?.holder} · {last(a)?.expected_return} →
                  </button>
                ))}
              </div>
              {data?.service ? (
                <div className={panel}>
                  <h2 className="font-bold">
                    {l('Service overdue or due within 7 days', 'සේවා දිනය පසු වූ හෝ දින 7 ඇතුළත සේවාව අවශ්‍ය')} ·{' '}
                    {serviceDue.length}
                  </h2>
                  {serviceDue.map((a) => (
                    <button
                      className="block mt-2 text-left underline"
                      key={a.id}
                      onClick={() => {
                        go('tools-list', a)
                        setSearch(identity(a))
                      }}
                    >
                      {a.next_service! < today ? l('Overdue', 'කල් පසු වී ඇත') : l('Due', 'නියමිත')} ·{' '}
                      {a.next_service} · {a.name} · {a.code}
                    </button>
                  ))}
                </div>
              ) : (
                <p>Apply the Tool Service migration to enable maintenance tracking and editing.</p>
              )}
              {section === 'tools-reports' && (
                <div className={panel}>
                  <h2 className="font-bold">
                    {l('Registered purchase cost by category', 'වර්ගය අනුව මිලදී ගැනීමේ වියදම')}
                  </h2>
                  {categories.map((c) => {
                    const group = tools.filter((a) => a.category_id === c.id)
                    return (
                      <p className="mt-3 border-t border-gray-100 pt-3" key={c.id}>
                        {c.name} · {group.length} · LKR{' '}
                        {group
                          .reduce((sum, a) => sum + Number(a.purchase_price), 0)
                          .toLocaleString('en-LK')}{' '}
                        · {l('Without price', 'මිල සඳහන් නැති')}{' '}
                        {group.filter((a) => a.purchase_price == null).length}
                      </p>
                    )
                  })}
                  <p className="mt-4">
                    {data?.service && (
                      <span className="block">
                        {l('Total repairs', 'මුළු අලුත්වැඩියා වියදම')} · LKR{' '}
                        {repairTotal().toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                      </span>
                    )}
                    {l('Total issues', 'නිකුත් කිරීම්')} {history.filter((m) => m.action === 'issue').length} ·{' '}
                    {l('Returns', 'ආපසු ලැබීම්')} {history.filter((m) => m.action === 'return').length}
                  </p>
                </div>
              )}
            </>
          )}
          {section === 'tools-categories' && (
            <div className={panel}>
              {admin && (
                <div className="flex items-center justify-between gap-3">
                  <strong>
                    {l('Categories', 'වර්ග')} · {categories.length}
                  </strong>
                  <button
                    className={primary}
                    disabled={busy}
                    onClick={() => {
                      setError('')
                      setEditor('new')
                    }}
                  >
                    + {l('Add category', 'වර්ගය එක් කරන්න')}
                  </button>
                </div>
              )}
              {admin && editor && (
                <CategoryEditor
                  category={editor === 'new' ? undefined : editor}
                  saveError={error}
                  close={() => {
                    setEditor(null)
                    setError('')
                  }}
                  busy={busy}
                  save={saveCategory}
                />
              )}
              <p className="mt-3 text-sm text-stone-600">
                {l(
                  'These examples appear when registering a tool. Only empty categories can be deleted.',
                  'උපකරණ ලියාපදිංචි කරන විට මේ රූප පෙන්වයි. මකා දැමිය හැක්කේ හිස් වර්ග පමණයි.',
                )}
              </p>
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {categories.map((c) => {
                  const count = tools.filter((a) => a.category_id === c.id).length
                  return (
                    <article key={c.id} className="rounded-xl border border-(--brand-line) p-4">
                      <div className="flex items-center gap-3">
                        <CategoryPicture category={c} />
                        <div className="min-w-0 flex-1 wrap-anywhere">
                          <strong>{c.name}</strong>
                          <CategoryDescription category={c} />
                        </div>
                        <span className="rounded-lg bg-(--brand-sand) px-3 py-1 text-xs">
                          {l('Tools', 'උපකරණ')} · {count}
                        </span>
                      </div>
                      {admin && (
                        <div className="mt-3 flex flex-wrap items-start gap-2 border-t border-(--brand-line) pt-3">
                          <button
                            className={button}
                            disabled={busy}
                            onClick={() => {
                              setError('')
                              setEditor(c)
                            }}
                          >
                            {l('Edit details', 'විස්තර වෙනස් කරන්න')}
                          </button>
                          {c.sample_image && (
                            <button
                              className={button}
                              disabled={busy}
                              onClick={() => {
                                if (confirm(l('Remove photo?', 'රූපය ඉවත් කරන්නද?')))
                                  saveCategory({ action: 'category_photo', category_id: c.id })
                              }}
                            >
                              {l('Remove photo', 'රූපය ඉවත් කරන්න')}
                            </button>
                          )}

                          <button
                            className={button + ' text-red-700'}
                            disabled={busy || count > 0}
                            onClick={() => {
                              if (confirm(l('Delete category', 'වර්ගය මකන්න') + ' “' + c.name + '”?'))
                                saveCategory({ action: 'category_delete', category_id: c.id })
                            }}
                          >
                            {l('Delete', 'මකන්න')}
                          </button>
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>
            </div>
          )}
          {section === 'tools-register' &&
            (!categories.length ? (
              <button className={button} onClick={() => go('tools-categories')}>
                {l('Create a category first', 'පළමුව වර්ගයක් සාදන්න')} →
              </button>
            ) : (
              <form onSubmit={submit} className={panel + ' grid gap-4 sm:grid-cols-2'}>
                <ToolCategoryGuide categories={categories} field={field} />
                <label>
                  {l('Photo', 'ඡායාරූපය')}
                  <input
                    className={field}
                    type="file"
                    name="image"
                    accept="image/jpeg,image/png,image/webp"
                  />
                </label>
                <label>
                  {l('Description', 'විස්තරය')}
                  <textarea className={field} name="description" maxLength={1000} />
                </label>
                <details className="sm:col-span-2">
                  <summary className="cursor-pointer font-semibold">
                    {l('More details (optional)', 'අමතර විස්තර')}
                  </summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {['brand', 'model', 'serial_number', 'location', 'condition'].map((k, i) => (
                      <label key={k}>
                        {['Brand', 'Model', 'Serial number', 'Storage location', 'Condition'][i]}
                        <input className={field} name={k} maxLength={80} />
                      </label>
                    ))}
                    <label>
                      Purchase date
                      <input className={field} type="date" name="purchase_date" max={today} />
                    </label>
                    <label>
                      Purchase price (LKR)
                      <input className={field} type="number" name="purchase_price" min="0" step="0.01" />
                    </label>
                  </div>
                </details>
                {nextService()}
                <button className={primary} disabled={busy}>
                  {busy ? '…' : t('Register tool')}
                </button>
              </form>
            ))}
          {(action === 'issue' || action === 'return') && (
            <div className={panel + ' space-y-4'}>
              <select
                aria-label="Tool"
                className={field}
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
              >
                <option value="">
                  {choices.length
                    ? l('Choose tool', 'උපකරණයක් තෝරන්න')
                    : l('No eligible tools', 'ගැළපෙන උපකරණ නැහැ')}
                </option>
                {choices.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} · {a.name} · {a.location}
                  </option>
                ))}
              </select>
              {movement}
            </div>
          )}
          {(listing || section === 'tools-history') && (
            <>
              <div className="flex gap-2">
                {picker}
                {listing && (
                  <select
                    aria-label="Filter status"
                    className={field + ' max-w-[45%]'}
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value)
                      setPage(0)
                    }}
                  >
                    <option value="">{l('All statuses', 'සියලු තත්ත්ව')}</option>
                    {states(toolStates)}
                  </select>
                )}
              </div>
              {listing
                ? filtered.slice(page * size, (page + 1) * size).map((a) => (
                    <article key={a.id} className={panel + ' space-y-3 wrap-anywhere'}>
                      <div className="flex flex-wrap items-center gap-3">
                        <Image
                          unoptimized
                          loading="lazy"
                          src={'/api/tools?photo=' + a.id + '&thumbnail=1&v=' + a.version}
                          alt={a.name}
                          width={88}
                          height={88}
                          className="size-16 shrink-0 rounded-lg border border-gray-200 bg-white object-contain p-1 sm:size-22"
                          onError={(event) => {
                            event.currentTarget.style.display = 'none'
                          }}
                          onLoad={(event) => {
                            event.currentTarget.style.display = ''
                          }}
                        />
                        <div className="mr-auto min-w-0 flex-1 basis-32">
                          <strong className="text-base">{a.name}</strong>
                          <p className="text-gray-500">
                            {a.code} · {categories.find((c) => c.id === a.category_id)?.name} · {a.location}
                          </p>
                        </div>
                        {stamp(a)}
                      </div>
                      <p>
                        {a.condition} · {[a.brand, a.model, a.serial_number].filter(Boolean).join(' ')}
                      </p>
                      {checkedOut(a) && (
                        <p>
                          {last(a)?.holder || '—'} · {last(a)?.event_date} →{' '}
                          {last(a)?.expected_return || '—'}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {(a.status === 'AVAILABLE' || checkedOut(a)) && (
                          <button
                            className={primary}
                            onClick={() => go(checkedOut(a) ? 'tools-return' : 'tools-issue', a)}
                          >
                            {t(checkedOut(a) ? 'Return tool' : 'Issue tool')}
                          </button>
                        )}
                        <button
                          className={button}
                          onClick={() => {
                            go('tools-history')
                            setSearch(identity(a))
                          }}
                        >
                          {t('Tool history')}
                        </button>
                        <button
                          aria-expanded={selected === a.id}
                          className={selected === a.id ? primary : button}
                          onClick={() => {
                            setPhoto('')
                            setSelected(selected === a.id ? '' : a.id)
                          }}
                        >
                          {selected === a.id ? l('Hide details', 'විස්තර සඟවන්න') : l('Details', 'විස්තර')}
                        </button>
                      </div>
                      {selected === a.id && (
                        <>
                          <section className="border-t border-gray-200 pt-4 space-y-4">
                            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                              {photo && (
                                <Image
                                  unoptimized
                                  src={photo}
                                  width={180}
                                  height={160}
                                  alt={a.name}
                                  className="mx-auto h-40 w-44 shrink-0 rounded-xl border border-gray-200 bg-white object-contain p-2"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <h3 className="font-semibold text-base">
                                  {l('Tool details', 'උපකරණයේ විස්තර')}
                                </h3>
                                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-3">
                                  {[
                                    [l('Brand', 'වෙළඳ නාමය'), a.brand],
                                    [l('Model', 'මාදිලිය'), a.model],
                                    [l('Serial number', 'අනුක්‍රමික අංකය'), a.serial_number],
                                    [
                                      l('Category', 'වර්ගය'),
                                      categories.find((c) => c.id === a.category_id)?.name,
                                    ],
                                    [l('Location', 'ස්ථානය'), a.location],
                                    [l('Condition', 'තත්ත්වය'), a.condition],
                                  ].map(([title, value]) => (
                                    <div key={title}>
                                      <dt className="text-xs text-gray-500">{title}</dt>
                                      <dd className="mt-1 font-medium">{value || '—'}</dd>
                                    </div>
                                  ))}
                                  {a.description && (
                                    <div className="col-span-full">
                                      <dt className="text-xs text-gray-500">{l('Description', 'විස්තරය')}</dt>
                                      <dd className="mt-1 whitespace-pre-wrap">{a.description}</dd>
                                    </div>
                                  )}
                                </dl>
                              </div>
                            </div>
                            <dl className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-4 rounded-xl bg-gray-50 p-4">
                              {[
                                [l('Purchase date', 'මිලදී ගත් දිනය'), displayDate(a.purchase_date)],
                                [l('Purchase price', 'මිලදී ගත් මිල'), money(a.purchase_price)],
                                ...(data?.service
                                  ? [
                                      [l('Total repairs', 'අලුත්වැඩියා වියදම'), money(repairTotal(a.id))],
                                      [l('Next service', 'ඊළඟ සේවාව'), displayDate(a.next_service)],
                                    ]
                                  : []),
                              ].map(([title, value]) => (
                                <div key={title}>
                                  <dt className="text-xs text-gray-500">{title}</dt>
                                  <dd className="mt-1 font-semibold">{value}</dd>
                                </div>
                              ))}
                            </dl>
                          </section>
                          <ToolSticker tool={a} si={language === 'si'} />
                          {data?.service && (
                            <>
                              <details
                                name={'actions-' + a.id}
                                className="rounded-lg border border-gray-200 p-3"
                              >
                                <summary className="cursor-pointer font-semibold">
                                  {l('Edit details', 'විස්තර සංස්කරණය')}
                                </summary>
                                <form
                                  data-edit="true"
                                  onSubmit={submit}
                                  className="grid gap-3 sm:grid-cols-2 mt-3"
                                >
                                  <label>
                                    {l('Tool name', 'උපකරණය')}
                                    <input
                                      className={field}
                                      name="name"
                                      required
                                      maxLength={120}
                                      defaultValue={a.name}
                                    />
                                  </label>
                                  <label>
                                    {t('Category')}
                                    <select
                                      className={field}
                                      name="category_id"
                                      defaultValue={a.category_id}
                                    >
                                      {categories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.name}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  {(
                                    [
                                      'brand',
                                      'model',
                                      'serial_number',
                                      'location',
                                      'description',
                                      'purchase_date',
                                      'purchase_price',
                                    ] as const
                                  ).map((k, i) => (
                                    <label key={k}>
                                      {
                                        [
                                          'Brand',
                                          'Model',
                                          'Serial number',
                                          'Location',
                                          'Description',
                                          'Purchase date',
                                          'Purchase price (LKR)',
                                        ][i]
                                      }
                                      {k === 'description' ? (
                                        <textarea name={k} className={field} defaultValue={a[k] ?? ''} />
                                      ) : (
                                        <input
                                          className={field}
                                          name={k}
                                          type={
                                            k === 'purchase_date'
                                              ? 'date'
                                              : k === 'purchase_price'
                                                ? 'number'
                                                : 'text'
                                          }
                                          min={k === 'purchase_price' ? 0 : undefined}
                                          max={k === 'purchase_date' ? today : undefined}
                                          step="0.01"
                                          defaultValue={a[k] ?? ''}
                                        />
                                      )}
                                    </label>
                                  ))}
                                  {nextService(a)}
                                  <label>
                                    {l('Replace photo', 'ඡායාරූපය වෙනස් කරන්න')}
                                    <input type="file" name="image" accept="image/*" className={field} />
                                  </label>
                                  <button className={primary} disabled={busy}>
                                    {l('Save details', 'විස්තර සුරකින්න')}
                                  </button>
                                </form>
                              </details>
                            </>
                          )}
                          {a.status !== 'RETIRED' && (
                            <details
                              name={'actions-' + a.id}
                              className="rounded-lg border border-gray-200 p-3 open:[&>summary]:mb-3"
                            >
                              <summary className="cursor-pointer font-semibold">
                                {l('Change status', 'තත්ත්වය වෙනස් කරන්න')}
                              </summary>
                              {movement}
                            </details>
                          )}
                        </>
                      )}
                    </article>
                  ))
                : events.slice(page * size, (page + 1) * size).map((m) => (
                    <article key={m.id} className={panel + ' wrap-anywhere'}>
                      <strong>
                        {byId.get(m.tool_id)?.code} · {byId.get(m.tool_id)?.name} · {m.action.toUpperCase()}
                      </strong>
                      <p>
                        {m.event_date} · {m.actor_name} · {m.prior_status && label(m.prior_status) + ' → '}
                        {label(m.status)}
                      </p>
                      <p>
                        {m.prior_condition && m.prior_condition + ' → '}
                        {m.condition} · {m.holder} {m.expected_return && ' · ' + m.expected_return}
                      </p>
                      <p>{m.notes}</p>
                      {m.repair_cost != null && (
                        <p>
                          {l('Repair cost', 'අලුත්වැඩියා වියදම')} · LKR {m.repair_cost}
                        </p>
                      )}
                      {m.next_service && (
                        <p>
                          {l('Next service', 'ඊළඟ සේවාව')} · {m.next_service}
                        </p>
                      )}
                      {m.has_damage_photo && (
                        <button className={button} onClick={() => viewDamage(m.id)}>
                          {l('Damage photo', 'හානියේ ඡායාරූපය')}
                        </button>
                      )}
                      {damage?.id === m.id && (
                        <Image unoptimized src={damage.image} alt="Damage" width={400} height={300} />
                      )}
                    </article>
                  ))}
              {!(listing ? filtered : events).length && (
                <p>{l('No matching records', 'ගැළපෙන සටහන් නැහැ')}</p>
              )}
              {pager((listing ? filtered : events).length)}
            </>
          )}
        </>
      )}
    </div>
  )
}
