'use client'
import { useState } from 'react'
import Image from 'next/image'
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Search,
  Truck,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import {
  checkedOut,
  toolStates,
  type Tool,
  type ToolData,
  type Movement,
  type ToolState,
} from '@/lib/tools'
import { useLanguage } from '../i18n/language'
import { CategoryPicture } from './ToolCategoryGuide'

type Props = {
  data: ToolData
  today: string
  last: (tool: Tool) => Movement | undefined
  label: (state: ToolState) => string
  go: (section: string, asset?: Tool) => void
  details: (asset: Tool) => void
  list: (state: ToolState | '') => void
}
const box = 'rounded-2xl border border-(--brand-line) bg-white shadow-sm'
const secondary =
  'rounded-lg border border-(--brand-line) px-3 py-2 text-xs font-semibold text-(--brand-brown) hover:bg-stone-50'
const colors = [
  'bg-emerald-600',
  'bg-sky-600',
  'bg-indigo-500',
  'bg-amber-500',
  'bg-red-600',
  'bg-stone-700',
  'bg-stone-300',
]
const dayGap = (date: string, today: string) =>
  Math.round((Date.parse(date) - Date.parse(today)) / 86400000)
function Photo({ tool, category }: { tool: Tool; category?: ToolData['categories'][number] }) {
  const [missing, setMissing] = useState(false)
  return missing ? (
    <CategoryPicture category={category ?? { id: '', name: '' }} />
  ) : (
    <Image
      unoptimized
      width={80}
      height={80}
      className="size-16 shrink-0 rounded-xl border border-stone-100 bg-white object-contain p-1"
      alt=""
      src={'/api/tools?photo=' + tool.id + '&thumbnail=1&v=' + tool.version}
      onError={() => setMissing(true)}
    />
  )
}
export default function ToolDashboard({ data, today, last, label, go, details, list }: Props) {
  const { language, t } = useLanguage()
  const si = language === 'si'
  const l = (a: string, b: string) => (si ? b : a)
  const [selected, select] = useState<string | null>(null)
  const [categoryId, filterCategory] = useState('')
  const [search, setSearch] = useState('')
  const format = (date: string) =>
    new Date(date + 'T12:00:00Z').toLocaleDateString(si ? 'si-LK' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Colombo',
    })
  const dueText = (gap: number) =>
    gap === 0
      ? l('Due today', 'අද නියමිතයි')
      : gap < 0
        ? l(-gap + (gap === -1 ? ' day overdue' : ' days overdue'), 'දින ' + -gap + 'ක් ප්‍රමාදයි')
        : l('In ' + gap + (gap === 1 ? ' day' : ' days'), 'තව දින ' + gap + 'කින්')
  const money = (n: number) =>
    'LKR ' + n.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const history = [...data.history].sort((a, b) => b.event_date.localeCompare(a.event_date) || b.id - a.id)
  const actions: Record<Movement['action'], string> = {
    register: l('Registered', 'ලියාපදිංචි කළා'),
    edit: l('Details edited', 'විස්තර වෙනස් කළා'),
    issue: l('Issued', 'නිකුත් කළා'),
    return: l('Returned', 'ආපසු ලැබුණා'),
    status: l('Status updated', 'තත්ත්වය වෙනස් කළා'),
  }
  const toolById = new Map(data.tools.map((tool) => [tool.id, tool]))
  const stats = new Map<string, { issues: number; repairs: number; issued?: Movement; latest?: Movement }>()
  const month = history.filter((m) => m.event_date.startsWith(today.slice(0, 7)) && m.event_date <= today)
  for (const record of history) {
    const row = stats.get(record.tool_id) ?? { issues: 0, repairs: 0, latest: record, issued: undefined }
    if (record.action === 'issue') {
      row.issues++
      row.issued ??= record
    }
    row.repairs += Math.round(Number(record.repair_cost ?? 0) * 100)
    stats.set(record.tool_id, row)
  }
  const monthlyCost = month.reduce((sum, m) => sum + Math.round(Number(m.repair_cost ?? 0) * 100), 0) / 100
  const priced = data.tools.filter((a) => a.purchase_price != null)
  const purchase = priced.reduce((sum, a) => sum + Math.round(Number(a.purchase_price) * 100), 0) / 100
  const rows = data.tools.map((tool) => {
    const out = checkedOut(tool)
    const holder = out ? last(tool)?.holder : null
    const returnedBy = out ? last(tool)?.expected_return : null
    const service = data.service && tool.status !== 'RETIRED' ? tool.next_service : null
    const serviceDays = service ? dayGap(service, today) : Infinity
    const returnDays = returnedBy ? dayGap(returnedBy, today) : Infinity
    const problem = ['DAMAGED', 'LOST', 'UNDER_MAINTENANCE'].includes(tool.status)
    const category = data.categories.find((c) => c.id === tool.category_id)
    return {
      tool,
      usage: stats.get(tool.id),
      out,
      category,
      holder,
      returnedBy,
      service,
      serviceDays,
      returnDays,
      attention: problem || serviceDays <= 7 || returnDays <= 0,
    }
  })
  const deadlines = rows
    .flatMap((row) => [
      ...(row.service && row.serviceDays <= 30
        ? [{ tool: row.tool, day: row.service, gap: row.serviceDays, kind: 'service' }]
        : []),
      ...(row.returnedBy && row.returnDays <= 30
        ? [{ tool: row.tool, day: row.returnedBy, gap: row.returnDays, kind: 'return' }]
        : []),
    ])
    .sort((a, b) => a.gap - b.gap)
  const attention = rows.filter((r) => r.attention)
  const serviceCount = rows.filter((r) => r.serviceDays <= 7).length
  const lateReturns = rows.filter((r) => r.returnDays < 0).length
  const available = rows.filter((r) => r.tool.status === 'AVAILABLE')
  const out = rows.filter((r) => r.out)
  const active = selected ?? 'all'
  const tiles: [string, string, number, string, LucideIcon][] = [
    [
      'attention',
      l('Needs attention', 'අවධානය අවශ්‍යයි'),
      attention.length,
      l('Service, returns & issues', 'සේවා, ආපසු භාරදීම් සහ ගැටලු'),
      CalendarClock,
    ],
    ['available', t('Available'), available.length, l('Not issued', 'නිකුත් කර නැත'), CheckCircle2],
    ['out', l('Checked out', 'නිකුත් කළ'), out.length, l('Issued or at worksite', 'නිකුත් කළ හෝ වැඩබිමේ'), Truck],
    ['all', t('All tools'), rows.length, l('Includes retired tools', 'භාවිතයෙන් ඉවත් කළ ඒවා ඇතුළුව'), Wrench],
  ]
  const filtered = rows
    .filter(
      (r) =>
        (!categoryId || r.tool.category_id === categoryId) &&
        (active === 'all' ||
          (active === 'attention'
            ? r.attention
            : active === 'out'
              ? r.out
              : r.tool.status === 'AVAILABLE')) &&
        [
          r.tool.name,
          r.tool.code,
          r.holder,
          r.tool.location,
          r.category?.name,
          r.tool.brand,
          r.tool.model,
          r.tool.serial_number,
        ]
          .join(' ')
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Math.min(a.returnDays, a.serviceDays) - Math.min(b.returnDays, b.serviceDays) ||
        a.tool.name.localeCompare(b.tool.name),
    )
  return (
    <div className="space-y-4 [&_button]:cursor-pointer">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {tiles.map(([id, title, count, desc, Icon]) => (
          <button
            key={id}
            aria-pressed={active === id}
            onClick={() => {
              select(id)
              filterCategory('')
              setSearch('')
            }}
            className={
              box +
              ' flex flex-col gap-1 p-4 text-left hover:border-(--brand-brown) aria-pressed:border-(--brand-brown) aria-pressed:bg-(--brand-charcoal) aria-pressed:text-white'
            }
          >
            <span className="flex w-full items-center justify-between gap-1 font-semibold">
              {title}
              <Icon size={18} className={active === id ? 'text-orange-200' : 'text-(--brand-brown)'} />
            </span>
            <strong className="text-3xl tabular-nums">{count}</strong>
            <span className={'text-xs ' + (active === id ? 'text-stone-300' : 'text-stone-500')}>
              {desc}
            </span>
          </button>
        ))}
      </div>
      <section className={box + ' grid grid-cols-2 gap-3 p-4 lg:grid-cols-4'}>
        {[
          [l('Issued this month', 'මාසයේ නිකුත් කිරීම්'), month.filter((m) => m.action === 'issue').length],
          [l('Returned this month', 'මාසයේ ආපසු ලැබීම්'), month.filter((m) => m.action === 'return').length],
          [l('Repairs this month', 'මාසයේ අලුත්වැඩියා වියදම'), data.service ? money(monthlyCost) : '—'],
          [l('Recorded purchase cost', 'සටහන් කළ මිලදී ගැනීම්'), priced.length ? money(purchase) : '—'],
        ].map(([title, value], i) => (
          <div key={title} className="min-w-0 border-l-2 border-(--brand-line) pl-3">
            <p className="text-xs text-stone-600">{title}</p>
            <strong className="mt-1 block wrap-anywhere text-lg tabular-nums">{value}</strong>
            {i === 3 && priced.length < rows.length && (
              <small className="text-amber-800">
                {rows.length - priced.length} {l('without a price', 'මිල සඳහන් නැත')}
              </small>
            )}
          </div>
        ))}
      </section>
      {!data.service && (
        <p role="alert">
          {l('Service dates unavailable. Check the Tool Service migration.', 'සේවා දින ලබාගත නොහැක.')}
        </p>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)]">
        <section className={box + ' overflow-hidden'}>
          <header
            id="tool-dashboard-results"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-(--brand-sand) p-4"
          >
            <div>
              <h2 className="text-base font-bold">
                {tiles.find((x) => x[0] === active)?.[1]} · {filtered.length}
              </h2>
              <p className="mt-1 text-xs text-stone-600">{format(today)}</p>
            </div>
            <select
              aria-label={t('Category')}
              className="min-w-0 max-w-full rounded-lg border border-(--brand-line) bg-white p-2"
              value={categoryId}
              onChange={(e) => filterCategory(e.target.value)}
            >
              <option value="">{l('All categories', 'සියලු වර්ග')}</option>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="flex min-w-0 items-center gap-2 rounded-lg border border-(--brand-line) p-2 focus-within:ring-1 focus-within:ring-(--brand-brown)">
              <Search size={16} />
              <input
                aria-label={t('Search')}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="min-w-0 outline-none"
                placeholder={l('Tool, code or holder', 'උපකරණය, අංකය හෝ භාරකරු')}
              />
            </label>
          </header>
          <div key={active + categoryId} className="max-h-[80vh] divide-y divide-stone-100 overflow-y-auto">
            {!filtered.length && (
              <p className="p-6 text-stone-600">
                {!rows.length
                  ? l('Register your first tool.', 'පළමු උපකරණය ලියාපදිංචි කරන්න.')
                  : active === 'attention' && !search && !categoryId
                    ? l('No tools need attention today.', 'අද අවධානය අවශ්‍ය උපකරණ නැත.')
                    : l('No matching tools.', 'ගැළපෙන උපකරණ නැත.')}
              </p>
            )}
            {filtered.map(
              ({ tool, usage, holder, service, serviceDays, returnedBy, returnDays, out, category }) => (
                <article key={tool.id} className="space-y-3 p-4">
                  <div className="flex items-center gap-3">
                    <Photo tool={tool} category={category} />
                    <div className="min-w-0 flex-1 wrap-anywhere">
                      <button
                        onClick={() => details(tool)}
                        className="text-left text-base font-bold hover:underline"
                      >
                        {tool.name}
                      </button>
                      <p className="text-xs text-stone-600">
                        {tool.code} · {category?.name}
                      </p>
                      <p className="mt-1 text-xs">
                        {out ? l('Held by', 'භාරකරු') + ' · ' + (holder || '—') : tool.location || '—'} ·{' '}
                        {tool.condition}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-stone-100 px-3 py-1 font-medium">
                      {l('Status', 'තත්ත්වය')} · {label(tool.status)}
                    </span>
                    {service && (
                      <span
                        className={
                          'rounded-lg px-3 py-2 font-medium ' +
                          (serviceDays < 0
                            ? 'bg-red-50 text-red-800'
                            : serviceDays <= 7
                              ? 'bg-amber-50 text-amber-900'
                              : 'bg-stone-50')
                        }
                      >
                        {l('Service', 'සේවාව')} · {format(service)}
                        {serviceDays <= 7 && ' · ' + dueText(serviceDays)}
                      </span>
                    )}
                    {out && (
                      <span
                        className={
                          'rounded-lg px-3 py-2 ' +
                          (returnDays < 0 ? 'bg-red-50 text-red-800' : 'bg-stone-100')
                        }
                      >
                        {l('Return', 'ආපසු භාරදීම')} ·{' '}
                        {returnedBy
                          ? format(returnedBy) + ' · ' + dueText(returnDays)
                          : l('No date set', 'දිනයක් නැත')}
                      </span>
                    )}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-stone-50 p-3 sm:grid-cols-3">
                    {[
                      [
                        l('Brand / model', 'වෙළෙඳ නාමය / මාදිලිය'),
                        [tool.brand, tool.model].filter(Boolean).join(' ') || '—',
                      ],
                      [l('Serial number', 'අනුක්‍රමික අංකය'), tool.serial_number || '—'],
                      [l('Location', 'ස්ථානය'), tool.location || '—'],
                      [
                        out ? l('Issued on', 'නිකුත් කළ දිනය') : l('Last issued', 'අවසන් නිකුතුව'),
                        usage?.issued ? format(usage.issued.event_date) : '—',
                      ],
                      [l('Total issues', 'මුළු නිකුත් කිරීම්'), usage?.issues ?? 0],
                      [
                        l('Total repairs', 'මුළු අලුත්වැඩියා වියදම'),
                        data.service ? money((usage?.repairs ?? 0) / 100) : '—',
                      ],
                    ].map(([title, value]) => (
                      <div key={title} className="min-w-0">
                        <dt className="text-xs text-stone-500">{title}</dt>
                        <dd className="mt-1 wrap-anywhere text-sm font-semibold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <details className="text-sm">
                    <summary className="cursor-pointer font-semibold text-(--brand-brown)">
                      {l('Purchase details & latest update', 'මිලදී ගැනීම සහ අවසන් වෙනස')}
                    </summary>
                    <div className="mt-2 space-y-1 wrap-anywhere">
                      <p>
                        {l('Purchased', 'මිලදී ගත් දිනය')} ·{' '}
                        {tool.purchase_date ? format(tool.purchase_date) : '—'} ·{' '}
                        {tool.purchase_price == null ? '—' : money(Number(tool.purchase_price))}
                      </p>
                      {tool.description && <p>{tool.description}</p>}
                      {usage?.latest && (
                        <p>
                          {actions[usage.latest.action]} · {format(usage.latest.event_date)} ·{' '}
                          {usage.latest.actor_name}
                        </p>
                      )}
                    </div>
                  </details>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="rounded-lg bg-(--brand-brown) px-3 py-2 text-xs font-semibold text-white"
                      onClick={() => details(tool)}
                    >
                      {serviceDays <= 7 ? l('Review service', 'සේවා විස්තර බලන්න') : t('Details')}
                    </button>
                    {out && (
                      <button className={secondary} onClick={() => go('tools-return', tool)}>
                        {t('Return tool')}
                      </button>
                    )}
                    {tool.status === 'AVAILABLE' && (
                      <button className={secondary} onClick={() => go('tools-issue', tool)}>
                        {t('Issue tool')}
                      </button>
                    )}
                  </div>
                </article>
              ),
            )}
          </div>
        </section>
        <div className="min-w-0 space-y-4">
          {!!deadlines.length && (
            <section className={box + ' overflow-hidden'}>
              <header className="border-b border-stone-100 p-4">
                <h2 className="flex items-center gap-2 font-bold">
                  <CalendarClock size={17} className="text-(--brand-brown)" />
                  {l('Service & returns', 'සේවා සහ ආපසු භාරදීම්')}
                </h2>
                <p className="mt-1 text-xs text-stone-500">
                  {l('Overdue and next 30 days', 'ප්‍රමාද හා ඉදිරි දින 30')}
                </p>
              </header>
              <div className="max-h-60 divide-y divide-stone-100 overflow-y-auto">
                {deadlines.map(({ tool, day, gap, kind }) => (
                  <button
                    key={tool.id + kind}
                    className="block w-full p-4 text-left hover:bg-stone-50"
                    onClick={() => (kind === 'return' ? go('tools-return', tool) : details(tool))}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="font-semibold">
                        {kind === 'return' ? l('Return', 'භාරදීම') : l('Service', 'සේවාව')}
                      </span>
                      <span
                        className={
                          'rounded-full px-2 py-1 font-semibold ' +
                          (gap < 0
                            ? 'bg-red-50 text-red-800'
                            : gap <= 7
                              ? 'bg-amber-50 text-amber-900'
                              : 'bg-stone-100')
                        }
                      >
                        {dueText(gap)}
                      </span>
                    </span>
                    <strong className="mt-1 block wrap-anywhere">{tool.name}</strong>
                    <small className="text-stone-600">
                      {format(day)} · {tool.code}
                    </small>
                  </button>
                ))}
              </div>
            </section>
          )}
          <aside className={box + ' p-5'}>
            <h2 className="font-bold">{l('Tool status', 'උපකරණ තත්ත්වය')}</h2>
            <div className="my-4 flex h-2 overflow-hidden rounded-full bg-stone-100">
              {toolStates.map((s, i) => (
                <span
                  key={s}
                  className={colors[i]}
                  style={{ flex: rows.filter((r) => r.tool.status === s).length }}
                />
              ))}
            </div>
            {toolStates.map((s, i) => (
              <button
                key={s}
                onClick={() => list(s)}
                className="flex w-full items-center gap-2 rounded-lg px-1 py-2 text-left hover:bg-stone-50"
              >
                <span className={'size-2 rounded-full ' + colors[i]} />
                {label(s)}
                <b className="ml-auto">{rows.filter((r) => r.tool.status === s).length}</b>
                <ArrowUpRight size={14} />
              </button>
            ))}
            <div className="mt-3 space-y-2 border-t border-stone-200 pt-4 text-xs">
              <p className="flex justify-between gap-1">
                {l('Overdue returns', 'ප්‍රමාද භාරදීම්')}
                <b>{lateReturns}</b>
              </p>
              <p className="flex justify-between gap-1">
                {l('Service overdue or due within 7 days', 'සේවාව ප්‍රමාද හෝ දින 7 ඇතුළත')}
                <b>{data.service ? serviceCount : '—'}</b>
              </p>
              <p className="leading-5 text-stone-500">
                {l(
                  'Available means the tool is not checked out. Check service dates separately before issuing.',
                  'ලබාගත හැකි උපකරණ නිකුත් කිරීමට පෙර සේවා දිනය වෙනම බලන්න.',
                )}
              </p>
            </div>
            <button
              className={secondary + ' mt-4 w-full'}
              onClick={() => go(data.categories.length ? 'tools-register' : 'tools-categories')}
            >
              {data.categories.length ? t('Register tool') : t('Tool categories')} →
            </button>
          </aside>
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className={box + ' overflow-hidden'}>
          <header className="flex items-center justify-between gap-2 border-b border-stone-100 p-4">
            <h2 className="font-bold">{l('Recent tool activity', 'මෑත උපකරණ ක්‍රියාකාරකම්')}</h2>
            <button className={secondary} onClick={() => go('tools-history')}>
              {t('Tool history')} →
            </button>
          </header>
          {!history.length && (
            <p className="p-4 text-sm text-stone-500">{l('No activity recorded.', 'ක්‍රියාකාරකම් නැත.')}</p>
          )}
          {history.slice(0, 6).map((item) => {
            const tool = toolById.get(item.tool_id)
            return (
              <button
                key={item.id}
                disabled={!tool}
                onClick={() => tool && details(tool)}
                className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-stone-100 p-4 text-left last:border-0 hover:bg-stone-50"
              >
                <span className="min-w-0 flex-1 basis-40 wrap-anywhere">
                  <b>{tool?.name || '—'}</b>
                  <small className="block text-stone-600">
                    {tool?.code} · {format(item.event_date)} · {item.actor_name}
                  </small>
                  {item.holder && (
                    <small className="block">
                      {l('Holder', 'භාරකරු')} · {item.holder}
                    </small>
                  )}
                </span>
                <span className="text-right text-xs font-semibold text-(--brand-brown)">
                  {actions[item.action]}
                  {Number(item.repair_cost) > 0 && (
                    <span className="block">{money(Number(item.repair_cost))}</span>
                  )}
                </span>
              </button>
            )
          })}
        </section>
        <section className={box + ' p-5'}>
          <h2 className="font-bold">{l('Tools by category', 'වර්ග අනුව උපකරණ')}</h2>
          <p className="mt-1 text-xs text-stone-600">
            {l(
              'Available / registered · Select a category to see its tools.',
              'ලබාගත හැකි / ලියාපදිංචි කළ · වර්ගය තෝරා බලන්න.',
            )}
          </p>
          {!rows.length && <p className="mt-3">{l('No tools registered.', 'ලියාපදිංචි කළ උපකරණ නැත.')}</p>}
          {data.categories.map((c) => {
            const group = rows.filter((r) => r.tool.category_id === c.id)
            if (!group.length) return null
            const count = group.filter((r) => r.tool.status === 'AVAILABLE').length
            return (
              <button
                key={c.id}
                className="mt-2 flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-stone-50"
                onClick={() => {
                  select('all')
                  setSearch('')
                  filterCategory(c.id)
                  document.getElementById('tool-dashboard-results')?.scrollIntoView({ block: 'center' })
                }}
              >
                <CategoryPicture category={c} />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2 text-xs font-semibold">
                    <span className="wrap-anywhere">{c.name}</span>
                    <span className="shrink-0">
                      {count} / {group.length}
                    </span>
                  </span>
                  <span className="mt-2 block h-2 overflow-hidden rounded-full bg-(--brand-sand)">
                    <span
                      className="block h-full bg-(--brand-brown)"
                      style={{ width: (count / group.length) * 100 + '%' }}
                    />
                  </span>
                </span>
              </button>
            )
          })}
        </section>
      </div>
    </div>
  )
}
