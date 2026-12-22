'use client'
import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  ChartColumn,
  Boxes,
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  FileText,
  HardHat,
  PackagePlus,
  RefreshCw,
  Scissors,
  Users,
  Wrench,
  Wallet,
  ClipboardList,
  Clock3,
  type LucideIcon,
} from 'lucide-react'
import { useLanguage } from '../i18n/language'
import type { Overview } from '@/lib/workshopOverview'

type Props = { name: string; role: string; navigate: (id: string, code?: string) => void }
const surface = 'min-w-0 rounded-2xl border border-(--brand-line) bg-white shadow-sm'
const action =
  'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium'
const number = (n: number) => n.toLocaleString('en-LK')
const money = (n: number) =>
  'LKR ' + n.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function Panel({
  icon: Icon,
  title,
  onClick,
  children,
}: {
  icon: LucideIcon
  title: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <section className={surface + ' overflow-hidden'}>
      <h2>
        <button
          onClick={onClick}
          className="flex w-full items-center gap-2.5 border-b border-gray-100 px-5 py-4 text-left text-base font-semibold hover:bg-stone-50"
        >
          <Icon className="text-(--brand-brown)" size={19} />
          {title}
          <ArrowUpRight className="ml-auto text-stone-500" size={16} />
        </button>
      </h2>
      {children}
    </section>
  )
}
export default function WorkshopDashboard({ name, role, navigate }: Props) {
  const { language, t } = useLanguage()
  const si = language === 'si'
  const l = (en: string, sinhala: string) => (si ? sinhala : en)
  const manager = ['admin', 'manager'].includes(role)
  const [data, set] = useState<Overview>()
  const [error, fail] = useState(false)
  const [busy, loading] = useState(true)
  const [revision, refresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    async function request() {
      try {
        const response = await fetch('/api/dashboard?overview=1', {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) throw Error()
        const result = await response.json()
        if (!controller.signal.aborted) {
          set(result)
          fail(false)
        }
      } catch {
        if (!controller.signal.aborted) fail(true)
      } finally {
        if (!controller.signal.aborted) loading(false)
      }
    }
    void request()
    const timer = setTimeout(() => refresh((v) => v + 1), 120000)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [revision])
  const { jobs, stock, quotes, finance, team, tools } = data ?? {}
  const unavailable = l('Data unavailable', 'දත්ත ලබාගත නොහැක')
  const date = (day: string, full = false) =>
    new Date(day + 'T12:00:00Z').toLocaleDateString(si ? 'si-LK' : 'en-GB', {
      timeZone: 'Asia/Colombo',
      day: 'numeric',
      month: full ? 'long' : 'short',
      ...(full ? { weekday: 'long', year: 'numeric' } : {}),
    })
  const tiles: {
    title: string
    value?: number | null
    hint: string
    icon: LucideIcon
    to: string
    alert?: boolean
  }[] = [
    {
      title: l('Open jobs', 'විවෘත වැඩ'),
      icon: BriefcaseBusiness,
      to: 'jobs',
      value: data?.openJobs,
      hint: jobs
        ? l(
            jobs.late + ' overdue · ' + jobs.today + ' due today',
            'ප්‍රමාද ' + jobs.late + ' · අද ' + jobs.today,
          )
        : unavailable,
      alert: !!jobs?.late,
    },
    {
      title: l('Stock to reorder', 'නැවත ගත යුතු ද්‍රව්‍ය'),
      icon: Boxes,
      to: 'inventory',
      value: stock?.count,
      hint: stock
        ? l(
            stock.empty + ' out of stock · ' + data?.activeMaterials + ' materials',
            'අවසන් වූ ' + stock.empty + ' · මුළු වර්ග ' + data?.activeMaterials,
          )
        : unavailable,
      alert: !!stock?.empty,
    },
    {
      title: t('Active customers'),
      icon: Users,
      to: 'customers',
      value: data?.activeCustomers,
      hint: l('Customer directory', 'පාරිභෝගික ලැයිස්තුව'),
    },
    ...(manager
      ? [
          {
            title: l('Attendance today', 'අද පැමිණීම'),
            icon: HardHat,
            to: 'labour',
            value: team?.recorded,
            hint: team
              ? l('Of ' + team.total + ' active workers', 'සේවකයන් ' + team.total + ' දෙනාගෙන්')
              : unavailable,
          },
        ]
      : [
          {
            title: t('Quotations'),
            icon: FileText,
            to: 'quotations',
            value: quotes ? quotes.sent + quotes.approved + quotes.draft : null,
            hint: l('Open quotations', 'විවෘත මිල ගණන්'),
          },
        ]),
  ]
  const quick: [string, string, LucideIcon][] = [
    role === 'admin' ? ['reports', 'Reports', BriefcaseBusiness] : ['jobs', 'Jobs / Projects', BriefcaseBusiness],
    role === 'admin' ? ['jobs','Jobs / Projects',BriefcaseBusiness] : ['labour','Labour & Workers',BriefcaseBusiness],
    ['requests','Workshop requests',FileText],
    ['quotations', 'Quotations', FileText],
    ...(manager
      ? ([
          ['material-receipts', 'Add Stock', PackagePlus],
          ['use-materials', 'Use Materials', Scissors],
        ] as [string, string, LucideIcon][])
      : []),
  ]
  const statuses = [
    {
      key: 'IN_PROGRESS',
      label: l('In progress', 'කරමින් පවතී'),
      value: jobs?.active,
      bar: 'bg-(--brand-brown)',
      tone: 'bg-emerald-50 text-emerald-800',
    },
    {
      key: 'PLANNED',
      label: l('Planned', 'සැලසුම් කළ'),
      value: jobs?.planned,
      bar: 'bg-stone-400',
      tone: 'bg-stone-100 text-stone-700',
    },
    {
      key: 'ON_HOLD',
      label: l('On hold', 'අත්හිටුවූ'),
      value: jobs?.held,
      bar: 'bg-amber-400',
      tone: 'bg-amber-50 text-amber-800',
    },
  ]
  const empty = (msg: string) => <p className="p-5 text-sm text-stone-500">{msg}</p>
  return (
    <div className="space-y-5 text-sm text-(--brand-charcoal)">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-(--brand-brown)">
            <CalendarDays size={15} />
            {data ? date(data.today, true) : 'ISURU ENGINEERS'}
          </p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {role === 'admin' ? l('Business overview','ව්‍යාපාරයේ තත්ත්වය') : l('Workshop overview', 'වැඩපොළේ තත්ත්වය')}
          </h1>
          <p className="mt-1 text-stone-600">
            {l('Welcome', 'ආයුබෝවන්')}, {name}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {data && (
            <span className="text-xs text-stone-500">
              {l('Updated', 'යාවත්කාලීන කළේ')}{' '}
              {new Date(data.updatedAt).toLocaleTimeString('en-GB', {
                timeZone: 'Asia/Colombo',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
          <button
            disabled={busy}
            onClick={() => {
              loading(true)
              refresh((x) => x + 1)
            }}
            className={action + ' border border-(--brand-line) bg-white hover:bg-(--brand-sand)'}
          >
            <RefreshCw size={15} className={busy ? 'animate-spin' : ''} />
            {t('Refresh')}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
          {l('Refresh failed. Figures may be out of date.', 'යාවත්කාලීන කළ නොහැක. නැවත උත්සාහ කරන්න.')}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {quick.map(([id, label, Icon], i) => (
          <button
            key={id}
            onClick={() => navigate(id)}
            className={
              action +
              (i === 0
                ? ' bg-(--brand-brown) text-white hover:bg-(--brand-brown-dark)'
                : ' border border-(--brand-line) bg-white hover:bg-(--brand-sand)')
            }
          >
            <Icon size={16} />
            {t(label)}
          </button>
        ))}
      </div>
      {!data && busy && (
        <div role="status" className="grid animate-pulse grid-cols-2 gap-4 lg:grid-cols-4">
          <span className="sr-only">Loading</span>
          {tiles.map((x) => (
            <div key={x.to} className={surface + ' h-32'} />
          ))}
        </div>
      )}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {tiles.map(({ title, value, hint, icon: Icon, to, alert }) => (
              <button
                key={to}
                className={
                  surface +
                  ' flex flex-col items-start gap-2 p-4 text-left transition hover:border-(--brand-brown) sm:p-5'
                }
                onClick={() => navigate(to)}
              >
                <span className="flex w-full items-center justify-between gap-1 font-medium text-stone-600">
                  {title}
                  <Icon className="shrink-0 text-(--brand-brown)" size={19} />
                </span>
                <span className="text-3xl font-semibold tabular-nums">
                  {value == null ? '—' : number(value)}
                </span>
                <span
                  className={'text-xs ' + (alert ? 'font-medium text-red-700' : 'text-stone-500')}
                >
                  {value == null ? unavailable : hint}
                </span>
              </button>
            ))}
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-5">
              <Panel
                icon={ClipboardList}
                title={l('Job schedule', 'වැඩ කාලසටහන')}
                onClick={() => navigate('jobs')}
              >
                {!jobs ? (
                  empty(unavailable)
                ) : !jobs.rows.length ? (
                  empty(l('No open jobs.', 'විවෘත වැඩ නැහැ.'))
                ) : (
                  <>
                    <div className="space-y-3 border-b border-gray-100 px-5 py-4">
                      <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full">
                        {statuses.map((s) => (
                          <div key={s.key} className={s.bar} style={{ flex: s.value }} />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
                        {statuses.map((s) => (
                          <span key={s.key} className="flex items-center gap-2">
                            <i className={'size-2 rounded-full ' + s.bar} />
                            {s.label} <b>{s.value}</b>
                          </span>
                        ))}
                      </div>
                    </div>
                    {jobs.rows.map((j) => {
                      const status = statuses.find((s) => s.key === j.status)!
                      const late = j.due_date && j.due_date < data.today
                      return (
                        <button
                          key={j.job_code}
                          onClick={() => navigate('jobs', j.job_code)}
                          className="flex w-full items-center gap-3 border-b border-gray-100 p-4 text-left last:border-0 hover:bg-stone-50 sm:px-5"
                        >
                          <span className="min-w-0 flex-1">
                            <strong className="block wrap-anywhere">{j.title}</strong>
                            <span className="text-xs text-stone-500">{j.job_code}</span>
                          </span>
                          <span className="flex flex-col items-end gap-2 text-xs sm:flex-row sm:items-center sm:gap-4">
                            <span className={'rounded-full px-2.5 py-1 font-medium ' + status.tone}>
                              {status.label}
                            </span>
                            <span
                              className={
                                'text-right sm:w-24 ' +
                                (late ? 'font-semibold text-red-700' : 'text-stone-600')
                              }
                            >
                              {late && <span className="block">{l('Overdue', 'ප්‍රමාදයි')}</span>}
                              {!j.due_date
                                ? l('No due date', 'දිනයක් නැත')
                                : j.due_date === data.today
                                  ? l('Due today', 'අද')
                                  : date(j.due_date)}
                            </span>
                          </span>
                          <ChevronRight size={15} className="text-stone-400" />
                        </button>
                      )
                    })}
                  </>
                )}
              </Panel>
              <Panel
                title={l('Materials to reorder', 'මිලදී ගත යුතු ද්‍රව්‍ය')}
                icon={Boxes}
                onClick={() => navigate('inventory')}
              >
                {!stock
                  ? empty(unavailable)
                  : !stock.count
                    ? empty(l('No materials at or below reorder level.', 'අඩු තොග නැහැ.'))
                    : stock.rows.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => navigate('inventory', m.sku)}
                          className="flex w-full items-center justify-between gap-2 border-b border-gray-100 px-5 py-3 text-left last:border-0 hover:bg-stone-50"
                        >
                          <span className="min-w-0 wrap-anywhere">
                            <strong className="block">{m.name}</strong>
                            <span className="text-xs text-stone-500">
                              {m.sku} · {l('Reorder at', 'නැවත ගන්න')} {m.reorder_level}
                            </span>
                          </span>
                          <span
                            className={
                              'shrink-0 rounded-lg px-2 py-1 text-xs font-semibold ' +
                              (m.qty <= 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800')
                            }
                          >
                            {m.qty <= 0
                              ? l('Out of stock', 'තොග නැත')
                              : m.qty + ' ' + (m.tracking_method === 'INDIVIDUAL' ? 'pcs' : m.unit)}
                          </span>
                        </button>
                      ))}
              </Panel>
            </div>

            <div className="min-w-0 space-y-5">
              {manager && (
                <button
                  onClick={() => navigate('invoices')}
                  className="block w-full rounded-2xl border border-(--brand-charcoal) bg-(--brand-charcoal) p-5 text-left text-white shadow-sm hover:border-(--brand-brown)"
                >
                  <span className="flex items-center gap-2 font-medium text-(--brand-sand)">
                    <Wallet size={18} />
                    {l('Outstanding invoices', 'ඉන්වොයිසිවල ලැබිය යුතු මුදල')}
                    <ArrowUpRight size={16} className="ml-auto" />
                  </span>
                  {finance ? (
                    <>
                      <strong className="my-4 block wrap-anywhere text-2xl font-semibold tabular-nums">
                        {money(finance.total)}
                      </strong>
                      <span className="flex flex-wrap justify-between gap-2 border-t border-white/15 pt-3 text-xs text-stone-300">
                        <span>
                          {finance.count} {l('unpaid or partial', 'නොගෙවූ හෝ අර්ධ ගෙවීම්')}
                        </span>
                        <span className="text-orange-200">
                          {finance.lateCount} {l('overdue', 'ප්‍රමාදයි')} · {money(finance.late)}
                        </span>
                      </span>
                    </>
                  ) : (
                    <span className="mt-3 block">{unavailable}</span>
                  )}
                </button>
              )}
              {manager && (
                <MonthlyGraph
                  today={data.today}
                  revision={revision}
                  open={() => navigate('reports')}
                />
              )}
              <Panel icon={FileText} title={t('Quotations')} onClick={() => navigate('quotations')}>
                {quotes ? (
                  <div className="space-y-4 p-5">
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        [l('Draft', 'කෙටුම්පත්'), quotes.draft],
                        [l('Sent', 'යැවූ'), quotes.sent],
                        [l('Approved', 'අනුමත'), quotes.approved],
                      ].map(([label, n]) => (
                        <div key={label} className="border-l-2 border-(--brand-line) pl-3">
                          <span className="text-xs text-stone-600">{label}</span>
                          <strong className="block text-xl">{n}</strong>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 rounded-lg bg-(--brand-sand) px-3 py-2 text-xs">
                      <Clock3 size={15} />
                      {l('Sent quotes expiring within 7 days', 'දින 7 ඇතුළත කල් ඉකුත් වන මිල ගණන්')}
                      <strong className="ml-auto">{quotes.expiring}</strong>
                    </div>
                  </div>
                ) : (
                  empty(unavailable)
                )}
              </Panel>
              {manager && (
                <Panel title={t('Tool Management')} icon={Wrench} onClick={() => navigate('tools')}>
                  {tools ? (
                    <div className="space-y-3 p-5">
                      {[
                        [l('Available', 'ලබාගත හැකි'), tools.available],
                        [l('Issued or at worksite', 'නිකුත් කළ හෝ වැඩබිමේ'), tools.out],
                        [l('Maintenance or damaged', 'අලුත්වැඩියා හෝ හානි වූ'), tools.repair],
                        [l('Overdue returns', 'ආපසු දීම ප්‍රමාද වූ'), tools.late ?? '—'],
                      ].map(([label, n]) => (
                        <div key={label} className="flex justify-between gap-2 text-stone-600">
                          {label}
                          <strong className="text-stone-900">{n}</strong>
                        </div>
                      ))}
                      <button
                        className="flex w-full items-center justify-between gap-2 border-t border-gray-100 pt-3 text-left font-medium text-(--brand-brown)"
                        onClick={() => navigate('tools-reports')}
                      >
                        <span>
                          {l(
                            'Service due or overdue within 7 days',
                            'කල් පසු වූ හෝ දින 7 තුළ සේවාව අවශ්‍ය',
                          )}{' '}
                          · {tools.due}
                          {tools.next && (
                            <small className="block text-stone-600">{tools.next}</small>
                          )}
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  ) : (
                    empty(unavailable)
                  )}
                </Panel>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

type Month = { month: string; invoiced: number; expenses: number }

function MonthlyGraph({
  today,
  revision,
  open,
}: {
  today: string
  revision: number
  open: () => void
}) {
  const { language, t } = useLanguage()
  const si = language === 'si'
  const [rows, setRows] = useState<Month[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [selection, select] = useState('')
  const [year, month] = today.split('-').map(Number)
  const dates = Array.from({ length: 6 }, (_, i) =>
    new Date(Date.UTC(year, month - 6 + i, 1)).toISOString().slice(0, 10),
  )
  const from = dates[0]
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch('/api/reports?' + new URLSearchParams({ from, to: today }), {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) throw Error()
        const list = (await response.json()).report?.monthly_activity
        if (
          !Array.isArray(list) ||
          !list.every(
            (row) =>
              typeof row.month === 'string' &&
              Number.isFinite(row.invoiced) &&
              Number.isFinite(row.expenses),
          )
        )
          throw Error()
        if (!controller.signal.aborted) {
          setRows(list)
          setFailed(false)
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    void load()
    return () => controller.abort()
  }, [from, today, revision])
  const months = dates.map(
    (date) => rows?.find((row) => row.month === date) ?? { month: date, invoiced: 0, expenses: 0 },
  )
  const active = months.find((row) => row.month === selection) ?? months[5]
  const peak = Math.max(...months.flatMap((row) => [row.invoiced, row.expenses]))
  const short = new Intl.DateTimeFormat(si ? 'si-LK' : 'en-GB', { month: 'short', timeZone: 'UTC' })
  const full = new Intl.DateTimeFormat(si ? 'si-LK' : 'en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const series = [
    ['invoiced', t('Invoiced'), 'bg-(--brand-brown)'],
    ['expenses', t('Expenses incurred'), 'bg-[#39766e]'],
  ] as const
  const scale = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
  return (
    <Panel icon={ChartColumn} title={si ? 'මාසික සැසඳීම' : 'Monthly comparison'} onClick={open}>
      <div className="p-4 sm:p-5">
        {failed ? (
          <p role="alert" className="text-sm text-red-700">
            {t('Unable to load business reports.')}
          </p>
        ) : !rows ? (
          <div role="status" className="h-48 animate-pulse rounded-xl bg-stone-100">
            {t('Loading reports...')}
          </div>
        ) : (
          <>
            <div aria-live="polite">
              <div className="flex flex-wrap justify-between gap-1 text-sm font-semibold">
                {full.format(new Date(active.month))}
                <span className="text-xs font-normal text-stone-500">
                  {active === months[5] ? (si ? 'අද දක්වා' : 'Month to date') : ''}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {series.map(([key, label, color]) => (
                  <div key={key}>
                    <div className="flex items-center gap-1.5 text-xs text-stone-600">
                      <span className={'size-2.5 shrink-0 rounded-sm ' + color} />
                      {label}
                    </div>
                    <p className="mt-1 text-sm font-bold tabular-nums wrap-anywhere">
                      {money(active[key])}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            {peak > 0 ? (
              <div className="mt-5 flex gap-1">
                <div
                  aria-hidden
                  className="flex h-36 flex-col justify-between text-right text-[10px] tabular-nums text-stone-500"
                >
                  {[peak, peak / 2, 0].map((n) => (
                    <span key={n}>{scale.format(n)}</span>
                  ))}
                </div>
                <div className="relative grid min-w-0 flex-1 grid-cols-6">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-0 flex h-36 flex-col justify-between"
                  >
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="border-t border-dashed border-stone-200" />
                    ))}
                  </div>
                  {months.map((row) => (
                    <button
                      key={row.month}
                      type="button"
                      aria-pressed={active === row}
                      aria-label={[
                        full.format(new Date(row.month)),
                        ...series.map(([key, label]) => label + ' ' + money(row[key])),
                      ].join(', ')}
                      onClick={() => select(row.month)}
                      className="relative min-w-0 rounded-lg text-xs text-stone-600 hover:bg-stone-100/60 focus-visible:outline-(--brand-brown) aria-pressed:bg-[#8a4a3a0d] aria-pressed:font-bold aria-pressed:text-(--brand-brown)"
                    >
                      <span className="flex h-36 items-end justify-center gap-0.5">
                        {series.map(([key, , color]) => (
                          <span
                            key={key}
                            className={'w-1/4 max-w-4 rounded-t-sm ' + color}
                            style={{
                              height: (row[key] / peak) * 100 + '%',
                              minHeight: row[key] > 0 ? 2 : 0,
                            }}
                          />
                        ))}
                      </span>
                      <span className="block truncate py-2">
                        {short.format(new Date(row.month))}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-4 rounded-lg bg-stone-50 p-4 text-sm">
                {si
                  ? 'පසුගිය මාස හය තුළ ඉන්වොයිසි හෝ වියදම් නැත.'
                  : 'No invoices or expenses in the last six months.'}
              </p>
            )}
            {peak > 0 && (
              <p className="mt-3 text-xs text-stone-500">
                {si ? 'අගයන් බැලීමට මාසයක් තෝරන්න.' : 'Select a month to see amounts in LKR.'}
              </p>
            )}
          </>
        )}
      </div>
    </Panel>
  )
}
