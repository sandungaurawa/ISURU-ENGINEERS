'use client'
import { StaffDrawing } from './JobDrawing'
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
import type { Activity } from '@/lib/dashboardActivity'
import type { Overview } from '@/lib/workshopOverview'

type Props = {
  name: string
  role: string
  navigate: (id: string, code?: string, shortcut?: string) => void
}
const surface = 'min-w-0 rounded-2xl border border-(--brand-line) bg-white shadow-sm'
const action = 'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium'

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
  const owner = role === 'admin'
  const [extra, setExtra] = useState<Activity>()
  const [pending, setPending] = useState<number | null>(null)
  useEffect(() => {
    const c = new AbortController()
    async function load(url: string) {
      const r = await fetch(url, { signal: c.signal, cache: 'no-store' })
      if (!r.ok) throw Error()
      return r.json()
    }
    load('/api/dashboard?activity=1')
      .then((v) => {
        if (!c.signal.aborted) setExtra(v)
      })
      .catch(() => {
        if (!c.signal.aborted) setExtra(undefined)
      })
    load('/api/workshop-access?view=attention')
      .then((v) => {
        if (!c.signal.aborted) setPending(v.count ?? null)
      })
      .catch(() => {
        if (!c.signal.aborted) setPending(null)
      })
    return () => c.abort()
  }, [revision])
  const details = extra?.owner,
    month = details?.month
  const alerts: [string, number | null | undefined, string, string][] = [
    [l('Overdue jobs', 'ප්‍රමාද වැඩ'), jobs?.late, 'jobs', l('Review deadlines', 'දින පරීක්ෂා කරන්න')],
    [l('Pending requests', 'බලාපොරොත්තු වන ඉල්ලීම්'), pending, 'attention', l('Review requests', 'ඉල්ලීම් බලන්න')],
    [
      l('Low stock', 'අඩු තොග'),
      stock?.count,
      'inventory',
      (stock?.empty ?? '—') + ' ' + l('out of stock', 'තොග අවසන්'),
    ],
    owner
      ? [
          l('Overdue payments', 'ප්‍රමාද ගෙවීම්'),
          finance?.lateCount,
          'invoices',
          finance ? money(finance.late) : unavailable,
        ]
      : [
          l('Tool service', 'මෙවලම් සේවා'),
          tools?.due,
          'tools-reports',
          l('Due or overdue in 7 days', 'දින 7 තුළ හෝ ප්‍රමාදයි'),
        ],
  ]
  const valuation = stock?.valuation
  const amount = (n: number | null | undefined) => (n == null ? '—' : money(n))
  const kpis: [LucideIcon, string, string | number | null | undefined, string, string][] = [
    [
      BriefcaseBusiness,
      l('Open jobs', 'විවෘත වැඩ'),
      data?.openJobs,
      'jobs',
      jobs ? jobs.active + ' ' + l('in progress', 'කරමින් පවතී') : unavailable,
    ],
    [
      CalendarDays,
      l('Due today', 'අද අවසන් කළ යුතු'),
      jobs?.today,
      'jobs',
      jobs ? jobs.week + ' ' + l('due today through Sunday', 'අද සිට ඉරිදා දක්වා') : unavailable,
    ],
    [
      HardHat,
      l('Attendance today', 'අද පැමිණීම'),
      team ? team.recorded + ' / ' + team.total : '—',
      'labour',
      l('Workers recorded', 'පැමිණීම සටහන් කළ සේවකයින්'),
    ],
  ]
  if (owner)
    kpis.push(
      [
        Wallet,
        l('Outstanding', 'ලැබිය යුතු මුදල'),
        amount(finance?.total),
        'invoices',
        l('All unpaid balances', 'සියලු හිඟ මුදල්'),
      ],
      [
        ChartColumn,
        l('Received this month', 'මාසයේ ලැබීම්'),
        amount(month && month.advances != null ? Number(month.paid) + Number(month.advances) : null),
        'reports',
        l('Payments + advances', 'ගෙවීම් සහ අත්තිකාරම්'),
      ],
      [
        Boxes,
        l('Est. stock value', 'තොග වටිනාකම (ඇස්ත.)'),
        valuation ? amount(valuation.value) : '—',
        'inventory',
        valuation?.unpriced
          ? valuation.unpriced + ' ' + l('materials excluded · check costs', 'වර්ග බැහැර කර ඇත · මිල බලන්න')
          : l('Active stock · piece and bulk costs', 'සක්‍රිය තොගයේ පිරිවැය'),
      ],
    )
  else
    kpis.push(
      [
        Boxes,
        l('Materials', 'ද්‍රව්‍ය'),
        data?.activeMaterials,
        'inventory',
        l('Active catalogue', 'සක්‍රිය නාමාවලිය'),
      ],
      [
        FileText,
        l('Approved quotes', 'අනුමත මිල ගණන්'),
        quotes?.approved,
        'quotations',
        l('Ready for jobs', 'වැඩ ඇරඹීමට'),
      ],
      [
        Wrench,
        l('Tools available', 'ඇති මෙවලම්'),
        tools?.available,
        'tools',
        l('Ready to use', 'භාවිතයට සූදානම්'),
      ],
    )
  const quick: [string, string, LucideIcon, string][] = [
    ['quotations', l('Quotation', 'මිල ගණන'), FileText, 'new'],
    ['jobs', l('Direct job', 'සෘජු වැඩය'), BriefcaseBusiness, 'new'],
    ['labour', l('Attendance', 'පැමිණීම'), HardHat, 'attendance'],
    ['material-receipts', t('Add Stock'), PackagePlus, ''],
    ['invoices', l('Invoice', 'ඉන්වොයිසිය'), Wallet, 'new'],
    ['invoices', l('Payment', 'ගෙවීම'), Wallet, 'payment'],
    ['customers', l('Customer', 'පාරිභෝගිකයා'), Users, 'new'],
    ['use-materials', t('Use Materials'), Scissors, ''],
  ]
  const [follow, setFollow] = useState<'payments' | 'quotes' | null>(null)
  const payments = owner && (follow ? follow === 'payments' : !!finance?.lateCount || !quotes?.sent)
  const [queue, setQueue] = useState<'start' | 'billing' | 'review' | null>(null)
  const approved = quotes?.rows.filter((q) => q.status === 'APPROVED') ?? []
  const drawings = new Map(extra?.drawings?.map((item) => [item.id, item.status]))
  const review = jobs?.rows.filter((j) => drawings.get(j.id) === 'review') ?? []
  const activeQueue = queue ?? (review.length ? 'review' : extra?.billing?.count ? 'billing' : 'start')
  const [period, periodChange] = useState('all')
  function schedule(mode: string) {
    periodChange(mode)
    document.getElementById('schedule-tabs')?.scrollIntoView({ block: 'center' })
  }
  const scheduled = jobs?.rows.filter(
    (j) =>
      period === 'all' ||
      (j.due_date &&
        data &&
        (period === 'today'
          ? j.due_date === data.today
          : period === 'late'
            ? j.due_date < data.today
            : j.due_date >= data.today && j.due_date <= jobs.sunday)),
  )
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
    <div className="space-y-5 text-sm text-(--brand-charcoal) [&_button]:cursor-pointer">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {owner ? l('Business overview', 'ව්‍යාපාරයේ තත්ත්වය') : l('Workshop today', 'අද වැඩපොළ')}
          </h1>
          <p className="mt-1 text-stone-600">
            {name} · {data ? date(data.today, true) : 'ISURU ENGINEERS'}
          </p>
        </div>
        <button
          className={action + ' border border-(--brand-line) bg-white'}
          disabled={busy}
          onClick={() => {
            loading(true)
            refresh((v) => v + 1)
          }}
        >
          <RefreshCw size={15} className={busy ? 'animate-spin' : ''} />
          {t('Refresh')}{' '}
          {data &&
            new Date(data.updatedAt).toLocaleTimeString('en-GB', {
              timeZone: 'Asia/Colombo',
              hour: '2-digit',
              minute: '2-digit',
            })}
        </button>
      </header>
      {error && (
        <p role="alert" className="text-red-800">
          {l('Refresh failed. Figures may be out of date.', 'යාවත්කාලීන කළ නොහැක.')}
        </p>
      )}
      {!data && busy && <div role="status" className="h-48 animate-pulse rounded-xl bg-white" />}
      {data && (
        <>
          <section className="rounded-2xl bg-(--brand-charcoal) p-4 text-white shadow-sm sm:p-5">
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
              <ClipboardList size={17} className="text-orange-200" />
              {l('Requires attention', 'අවධානය අවශ්‍යයි')}
            </h2>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {alerts.map(([title, count, to, hint]) => (
                <button
                  key={to}
                  className="rounded-xl border border-white/10 bg-white/5 p-3 text-left hover:bg-white/10"
                  onClick={() =>
                    to === 'jobs' && jobs?.rows.length
                      ? schedule('late')
                      : navigate(
                          to,
                          undefined,
                          to === 'invoices' ? 'overdue' : to === 'inventory' ? 'reorder' : undefined,
                        )
                  }
                >
                  <span className="flex justify-between gap-1 text-xs text-stone-200">
                    {title}
                    <ArrowUpRight size={15} />
                  </span>
                  <strong className={'my-1 block text-2xl ' + (count ? 'text-orange-200' : 'text-white')}>
                    {count ?? '—'}
                  </strong>
                  <span className="block text-xs text-stone-300">{count == null ? unavailable : hint}</span>
                </button>
              ))}
            </div>
            {owner && !!details?.security && (
              <button
                className="mt-3 text-xs text-orange-200 hover:underline"
                onClick={() => navigate('audit-log')}
              >
                {l('Account security changes today', 'අද ගිණුම් ආරක්ෂණ වෙනස්කම්')} · {details.security} ·{' '}
                {details.latestSecurity?.action.replaceAll('_', ' ')} →
              </button>
            )}
          </section>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {kpis.map(([Icon, title, value, to, hint]) => (
              <button
                key={title}
                className={
                  surface + ' flex flex-col items-start gap-2 p-4 text-left hover:border-(--brand-brown)'
                }
                onClick={() =>
                  to === 'jobs' && jobs?.rows.length
                    ? schedule(Icon === CalendarDays ? 'today' : 'all')
                    : navigate(to)
                }
              >
                <span className="flex w-full items-center justify-between gap-1 text-xs font-medium text-stone-600">
                  {title}
                  <Icon size={16} className="shrink-0 text-(--brand-brown)" />
                </span>
                <strong className="wrap-anywhere text-base tabular-nums">{value ?? '—'}</strong>
                <small className="text-stone-500">
                  {value == null || value === '—' ? unavailable : hint}
                </small>
              </button>
            ))}
          </div>
          <nav aria-label={l('Quick actions', 'ඉක්මන් ක්‍රියා')} className="flex flex-wrap gap-2">
            {quick.map(([id, label, Icon, mode], i) => (
              <button
                key={label}
                className={
                  action +
                  (i === 0
                    ? ' bg-(--brand-brown) text-white'
                    : ' border border-(--brand-line) bg-white hover:bg-(--brand-sand)')
                }
                onClick={() => navigate(id, undefined, mode)}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </nav>
          <div className="grid items-start gap-4 xl:grid-cols-[1.4fr_1fr]">
            <Panel
              icon={ClipboardList}
              title={l('Fabrication schedule', 'නිෂ්පාදන කාලසටහන')}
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
                  <div id="schedule-tabs" className="flex flex-wrap gap-1 px-4 pt-3">
                    {[
                      ['all', l('All', 'සියල්ල')],
                      ['late', l('Overdue', 'ප්‍රමාදයි')],
                      ['today', l('Today', 'අද')],
                      ['week', l('By Sunday', 'ඉරිදා දක්වා')],
                    ].map(([key, label]) => (
                      <button
                        key={key}
                        aria-pressed={period === key}
                        onClick={() => periodChange(key)}
                        className="rounded-lg border border-(--brand-line) px-3 py-2 text-xs aria-pressed:bg-(--brand-brown) aria-pressed:text-white"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {!scheduled?.length && empty(l('No jobs for this period.', 'මෙම කාලයට වැඩ නොමැත.'))}
                  <div key={period} className="max-h-96 overflow-y-auto">
                    {scheduled?.map((j) => {
                      const status = statuses.find((s) => s.key === j.status)!
                      const late = j.due_date && j.due_date < data.today
                      return (
                        <article
                          key={j.job_code}
                          className="border-b border-stone-100 px-4 py-3 last:border-0 sm:px-5"
                        >
                          <button
                            onClick={() => navigate('jobs', j.job_code)}
                            className="flex w-full items-center gap-3 text-left hover:text-(--brand-brown)"
                          >
                            <span className="min-w-0 flex-1">
                              <strong className="block wrap-anywhere">{j.title}</strong>
                              <span className="block wrap-anywhere text-xs text-stone-500">
                                {j.customers?.business_name || j.customers?.name} {j.customers && '·'}{' '}
                                {j.job_code}
                              </span>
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
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <StaffDrawing
                              job={j}
                              label={
                                drawings.get(j.id) === 'review'
                                  ? l('Review revision', 'සංශෝධනය බලන්න')
                                  : drawings.get(j.id) === 'missing'
                                    ? l('Add drawing', 'සැලැස්ම එක් කරන්න')
                                    : undefined
                              }
                              onDismiss={() => refresh((v) => v + 1)}
                            />
                            {!j.due_date && (
                              <small className="text-amber-800">
                                {l('No deadline set', 'අවසන් දිනයක් නැත')}
                              </small>
                            )}
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </>
              )}
            </Panel>
            <div className="min-w-0 space-y-4">
              <section className={surface + ' overflow-hidden'}>
                <h2 className="px-5 pt-4 text-base font-semibold">
                  {l('From quotation to invoice', 'මිල ගණනේ සිට ඉන්වොයිසිය දක්වා')}
                </h2>
                <div className="grid grid-cols-3 gap-1 p-3">
                  {(
                    [
                      ['start', l('Approved quotes', 'අනුමත මිල ගණන්'), quotes?.approved],
                      [
                        'review',
                        l('Drawing reviews', 'සැලසුම් පරීක්ෂා'),
                        extra?.drawings ? review.length : null,
                      ],
                      ['billing', l('To invoice', 'බිල් කිරීමට'), extra?.billing?.count],
                    ] as const
                  ).map(([id, title, count]) => (
                    <button
                      key={id}
                      aria-pressed={id === activeQueue}
                      onClick={() => setQueue(id)}
                      className="flex flex-col items-start gap-1 rounded-xl bg-stone-50 p-3 text-left text-xs font-medium aria-pressed:bg-(--brand-brown) aria-pressed:text-white"
                    >
                      <strong className="text-xl">{count ?? '—'}</strong>
                      {title}
                    </button>
                  ))}
                </div>
                {activeQueue === 'billing' && (extra?.billing?.count ?? 0) > 20 && (
                  <p className="px-4 text-xs">{l('Showing the oldest 20 jobs', 'පැරණිම වැඩ 20 පෙන්වයි')}</p>
                )}
                <div className="max-h-72 overflow-auto">
                  {activeQueue === 'billing'
                    ? !extra?.billing
                      ? empty(extra ? unavailable : '…')
                      : !extra.billing.rows.length
                        ? empty(l('No completed jobs awaiting invoices.', 'බිල් කිරීමට වැඩ නැත.'))
                        : extra.billing.rows.map((row) => (
                            <button
                              key={row.code}
                              onClick={() =>
                                navigate('invoices', row.draft || row.code, row.draft ? undefined : 'bill')
                              }
                              className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3 text-left hover:bg-stone-50"
                            >
                              <span className="min-w-0 flex-1 basis-32 wrap-anywhere">
                                <b>{row.title}</b>
                                <small className="block text-stone-500">
                                  {row.customer} · {row.code}
                                </small>
                              </span>
                              <b className="text-xs text-(--brand-brown)">
                                {row.draft
                                  ? l('Open draft', 'කෙටුම්පත බලන්න')
                                  : l('Create invoice', 'බිල් කරන්න')}{' '}
                                →
                              </b>
                            </button>
                          ))
                    : activeQueue === 'review'
                      ? !extra?.drawings
                        ? empty(extra ? unavailable : '…')
                        : !review.length
                          ? empty(l('No drawings awaiting approval.', 'අනුමත කිරීමට සැලසුම් නැත.'))
                          : review.map((job) => (
                              <div
                                key={job.id}
                                className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3"
                              >
                                <div>
                                  <b>{job.title}</b>
                                  <small className="block text-stone-500">{job.job_code}</small>
                                </div>
                                <StaffDrawing job={job} onDismiss={() => refresh((v) => v + 1)} />
                              </div>
                            ))
                      : !quotes
                        ? empty(unavailable)
                        : !approved.length
                          ? empty(
                              l(
                                'No approved quotations waiting for a job.',
                                'වැඩ ආරම්භ කිරීමට අනුමත මිල ගණන් නැත.',
                              ),
                            )
                          : approved.map((q) => (
                              <button
                                key={q.quotation_number}
                                onClick={() => navigate('quotations', q.quotation_number)}
                                className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3 text-left hover:bg-stone-50"
                              >
                                <span>
                                  <b>{q.title}</b>
                                  <small className="block text-stone-500">{q.quotation_number}</small>
                                </span>
                                <b className="text-xs text-(--brand-brown)">
                                  {l('Open quotation', 'මිල ගණන බලන්න')} →
                                </b>
                              </button>
                            ))}
                </div>
                <div className="flex flex-wrap justify-between gap-2 border-t border-(--brand-line) p-4 font-semibold">
                  <span>{l('Completed this month', 'මාසයේ අවසන් කළ')}</span>
                  {extra?.completed ?? '—'}
                </div>
                {!!extra?.top?.length && (
                  <div className="px-5 pb-4 text-xs">
                    <b>{l('Most jobs completed this month', 'මාසයේ වැඩිපුර අවසන් කළ වර්ග')}</b>
                    {extra.top.map(([category, n]) => (
                      <div key={category} className="mt-2 flex justify-between">
                        {category}
                        <b>{n}</b>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              {owner && jobs?.rows.length ? <JobCosts jobs={jobs.rows} si={si} /> : null}
            </div>
          </div>
          {owner && (
            <div className="grid gap-4 xl:grid-cols-2">
              <Panel
                title={l('This month · LKR', 'මෙම මාසය · රුපියල්')}
                icon={Wallet}
                onClick={() => navigate('reports')}
              >
                {month ? (
                  <div className="space-y-2 p-5">
                    {[
                      [t('Invoiced'), month.invoiced],
                      [l('Outstanding now · all dates', 'දැනට හිඟ මුදල · සියලු දින'), finance?.total],
                      [l('Invoice payments received', 'ලැබුණු ඉන්වොයිස් ගෙවීම්'), month.paid],
                      [l('Customer advances received', 'ලැබුණු අත්තිකාරම්'), month.advances],
                      [l('Material usage', 'ද්‍රව්‍ය භාවිතය'), month.usage],
                      [l('Cut material cost', 'කැපූ ද්‍රව්‍ය පිරිවැය'), month.cuts],
                      [l('Labour earned', 'උපයාගත් වැටුප්'), month.labour],
                      [t('Expenses incurred'), month.expenses],
                    ].map(([label, n]) => (
                      <div
                        className="flex flex-wrap justify-between gap-1 border-b border-stone-100 pb-2"
                        key={label}
                      >
                        <span>{label}</span>
                        <b>{amount(n)}</b>
                      </div>
                    ))}
                    <p className="text-xs text-stone-500">
                      {l(
                        'Payments exclude advances. Monthly costs can include unfinished jobs. Gross and net profit are not calculated.',
                        'ගෙවීම්වලට අත්තිකාරම් ඇතුළත් නැත. නිම නොකළ වැඩවල වියදම් ද ඇති බැවින් ලාභය ගණනය කර නැත.',
                      )}
                    </p>
                  </div>
                ) : (
                  empty(extra ? unavailable : '…')
                )}
              </Panel>
              <MonthlyGraph today={data.today} revision={revision} open={() => navigate('reports')} />
            </div>
          )}
          <div className="grid items-start gap-4 xl:grid-cols-2">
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
            <section className={surface + ' overflow-hidden'}>
              <h2 className="flex items-center gap-2 px-5 pt-4 text-base font-semibold">
                <Clock3 size={18} className="text-(--brand-brown)" />
                {l('Follow up', 'පසු විපරම්')}
              </h2>
              <div className="mx-4 my-3 flex rounded-xl bg-stone-100 p-1">
                {(owner ? (['payments', 'quotes'] as const) : (['quotes'] as const)).map((id) => (
                  <button
                    key={id}
                    aria-pressed={payments === (id === 'payments')}
                    onClick={() => setFollow(id)}
                    className="flex-1 rounded-lg px-2 py-2 text-xs font-semibold text-stone-600 aria-pressed:bg-white aria-pressed:text-(--brand-brown) aria-pressed:shadow-sm"
                  >
                    {id === 'payments' ? l('Payments', 'ගෙවීම්') : t('Quotations')} ·{' '}
                    {id === 'payments' ? (finance?.count ?? '—') : quotes ? quotes.sent : '—'}
                  </button>
                ))}
              </div>
              {payments
                ? !finance
                  ? empty(unavailable)
                  : !finance.rows.length
                    ? empty(l('No outstanding invoices.', 'හිඟ ඉන්වොයිසි නැත.'))
                    : finance.rows.map((row) => (
                        <button
                          key={row.code}
                          onClick={() => navigate('invoices', row.code)}
                          className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3 text-left hover:bg-stone-50"
                        >
                          <span className="min-w-0 flex-1 basis-32 wrap-anywhere">
                            <b>{row.customer || row.code}</b>
                            {row.customer && <small className="block text-stone-500">{row.code}</small>}
                          </span>
                          <span className="text-right text-xs">
                            <b>{money(row.balance)}</b>
                            <span
                              className={
                                'mt-1 block ' +
                                (row.due && row.due < data.today ? 'text-red-700' : 'text-stone-600')
                              }
                            >
                              {!row.due
                                ? l('No due date', 'දිනයක් නැත')
                                : row.due === data.today
                                  ? l('Due today', 'අද ගෙවිය යුතුයි')
                                  : (row.due < data.today ? l('Overdue', 'ප්‍රමාදයි') : l('Due', 'නියමිත')) +
                                    ' · ' +
                                    date(row.due)}
                            </span>
                          </span>
                        </button>
                      ))
                : !quotes
                  ? empty(unavailable)
                  : !quotes.sent
                    ? empty(l('No sent quotations awaiting a response.', 'යැවූ මිල ගණන් නැත.'))
                    : quotes.rows
                        .filter((q) => q.status === 'SENT')
                        .slice(0, 5)
                        .map((q) => (
                          <button
                            key={q.quotation_number}
                            onClick={() => navigate('quotations', q.quotation_number)}
                            className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3 text-left hover:bg-stone-50"
                          >
                            <span className="min-w-0 flex-1 basis-36 wrap-anywhere">
                              <b>{q.title}</b>
                              <small className="block text-stone-500">{q.quotation_number}</small>
                            </span>
                            <span
                              className={
                                'rounded-lg px-2 py-1 text-xs font-medium ' +
                                (q.status === 'APPROVED'
                                  ? 'bg-emerald-50 text-emerald-800'
                                  : q.valid_until && q.valid_until < data.today
                                    ? 'bg-red-50 text-red-700'
                                    : 'bg-amber-50 text-amber-900')
                              }
                            >
                              {q.status === 'APPROVED'
                                ? l('Approved · Create job', 'අනුමතයි · වැඩය අරඹන්න')
                                : q.valid_until
                                  ? (q.valid_until < data.today
                                      ? l('Expired', 'කල් ඉකුත්')
                                      : l('Valid until', 'වලංගු දිනය')) +
                                    ' · ' +
                                    date(q.valid_until)
                                  : l('Sent', 'යැවූ')}
                            </span>
                          </button>
                        ))}
              <button
                className="flex w-full items-center justify-between border-t border-(--brand-sand) px-5 py-3 text-xs font-semibold text-(--brand-brown) hover:bg-stone-50"
                onClick={() => navigate(payments ? 'invoices' : 'quotations')}
              >
                {payments ? l('All invoices', 'සියලු ඉන්වොයිසි') : l('All quotations', 'සියලු මිල ගණන්')}
                <ChevronRight size={16} />
              </button>
            </section>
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
            <Panel title={t('Labour & Workers')} icon={HardHat} onClick={() => navigate('labour')}>
              <p className="p-5">
                {team
                  ? l(
                      team.recorded +
                        ' attendance records · ' +
                        (team.total - team.recorded) +
                        ' workers not recorded today',
                      'අද පැමිණීම ' + team.recorded + ' · සටහන් නැති ' + (team.total - team.recorded),
                    )
                  : unavailable}
              </p>
            </Panel>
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
                      {l('Service due or overdue within 7 days', 'කල් පසු වූ හෝ දින 7 තුළ සේවාව අවශ්‍ය')} ·{' '}
                      {tools.due}
                      {tools.next && <small className="block text-stone-600">{tools.next}</small>}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                </div>
              ) : (
                empty(unavailable)
              )}
            </Panel>
            <Panel title={t('Active customers')} icon={Users} onClick={() => navigate('customers')}>
              <div className="p-5 text-2xl font-bold">{data.activeCustomers ?? '—'}</div>
            </Panel>
          </div>
          {owner && (
            <Panel
              title={l('Recent transactions', 'මෑත ගනුදෙනු')}
              icon={Clock3}
              onClick={() => navigate('reports')}
            >
              {!details?.recent
                ? empty(extra ? unavailable : '…')
                : !details.recent.length
                  ? empty(l('No payments recorded.', 'ගෙවීම් නැත.'))
                  : details.recent.map((r, i) => (
                      <button
                        className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3 text-left hover:bg-stone-50"
                        key={i}
                        onClick={() => navigate(r.section, r.code)}
                      >
                        <span>
                          {date(r.day)} ·{' '}
                          {r.section === 'jobs' ? l('Advance', 'අත්තිකාරම') : l('Payment', 'ගෙවීම')} · {r.code}
                        </span>
                        <b>{money(r.amount)}</b>
                      </button>
                    ))}
            </Panel>
          )}
        </>
      )}
    </div>
  )
}
function JobCosts({ jobs, si }: { jobs: NonNullable<Overview['jobs']>['rows']; si: boolean }) {
  const [id, choose] = useState('')
  const [result, set] = useState<{ id: string; cost: number; estimatedCost: number | null } | null>(null)
  const [failed, fail] = useState('')
  useEffect(() => {
    if (!id) return
    const c = new AbortController()
    fetch('/api/jobs/details?id=' + id, { signal: c.signal, cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json()
      })
      .then((d) => {
        if (!c.signal.aborted) set({ id, cost: d.cost, estimatedCost: d.estimatedCost })
      })
      .catch(() => {
        if (!c.signal.aborted) fail(id)
      })
    return () => c.abort()
  }, [id])
  return (
    <div className={surface + ' space-y-3 p-4'}>
      <label className="block font-semibold">
        {si ? 'වැඩයේ පිරිවැය' : 'Job cost vs estimate'}
        <select
          className="mt-2 w-full rounded-lg border border-(--brand-line) p-2 text-sm font-normal"
          value={id}
          onChange={(e) => {
            fail('')
            set(null)
            choose(e.target.value)
          }}
        >
          <option value="">{si ? 'වැඩයක් තෝරන්න' : 'Select a scheduled job'}</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title} · {j.job_code}
            </option>
          ))}
        </select>
      </label>
      {id &&
        jobs.some((j) => j.id === id) &&
        (failed === id ? (
          si ? (
            'දත්ත නැත'
          ) : (
            'Data unavailable'
          )
        ) : result?.id !== id ? (
          '…'
        ) : (
          <div className="space-y-1">
            <p>
              {si ? 'සටහන් කළ වියදම' : 'Recorded cost'} · {money(result.cost)}
            </p>
            {result.estimatedCost == null ? (
              <p>{si ? 'අභ්‍යන්තර ඇස්තමේන්තුව නැත' : 'No internal cost estimate'}</p>
            ) : (
              <>
                <p>
                  {si ? 'ඇස්තමේන්තුව' : 'Estimated cost'} · {money(result.estimatedCost)}
                </p>
                <b className={result.cost > result.estimatedCost ? 'text-red-700' : 'text-emerald-800'}>
                  {result.cost > result.estimatedCost
                    ? si
                      ? 'ඉක්මවා ඇත'
                      : 'Over estimate'
                    : si
                      ? 'ඉතිරිය'
                      : 'Remaining'}{' '}
                  · {money(Math.abs(result.cost - result.estimatedCost))}
                </b>
              </>
            )}
          </div>
        ))}
    </div>
  )
}
type Month = { month: string; invoiced: number; expenses: number }

function MonthlyGraph({ today, revision, open }: { today: string; revision: number; open: () => void }) {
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
                      <span className="block truncate py-2">{short.format(new Date(row.month))}</span>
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
