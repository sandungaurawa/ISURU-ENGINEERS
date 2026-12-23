'use client'
import { useEffect, useState, type ReactNode } from 'react'
import {
  Phone,
  FileText,
  BriefcaseBusiness,
  Layers,
  Users,
  UserPlus,
  Search,
  ArrowUpRight,
  RefreshCw,
  Boxes,
  PackagePlus,
  Scissors,
  Recycle,
  Receipt,
  Wallet,
  HardHat,
  Landmark,
  CalendarClock,
  Warehouse,
  type LucideIcon,
} from 'lucide-react'
import { useLanguage } from '../i18n/language'
import { formatLength } from '@/lib/length'
import { StaffDrawing } from './JobDrawing'
import type { CustomerSummary, MaterialsSummary, FinanceSummary } from '@/lib/sectionSummary'

type Props = {
  kind: 'materials' | 'finance' | 'customers'
  admin: boolean
  go: (section: string, code?: string, action?: string) => void
}
type Link = [string, LucideIcon, () => void]
type Metric = [string, string | number | null, string, () => void, boolean?]
const card = 'min-w-0 rounded-2xl border border-(--brand-line) bg-white shadow-sm'
const row = 'flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-stone-50'
const money = (n?: number | null) =>
  n == null
    ? '—'
    : 'LKR ' + Number(n).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function Panel({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <section className={card + ' overflow-hidden'}>
      <h2 className="flex items-center gap-2 border-b border-(--brand-line) px-4 py-4 font-semibold">
        <Icon className="text-(--brand-brown)" size={18} />
        {title}
      </h2>
      <div className="max-h-96 divide-y divide-stone-100 overflow-auto">{children}</div>
    </section>
  )
}
function Intro({ metrics, links }: { metrics: Metric[]; links: Link[] }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map(([title, value, hint, click, warn], i) => (
          <button
            key={title}
            onClick={click}
            className={
              card +
              ' flex flex-col items-start gap-2 p-4 text-left hover:border-(--brand-brown) ' +
              (i === 0 ? '!bg-(--brand-charcoal) text-white' : '')
            }
          >
            <span className="flex w-full items-center justify-between gap-2 text-xs font-medium">
              {title}
              <ArrowUpRight size={16} />
            </span>
            <strong
              className={
                'text-xl wrap-anywhere tabular-nums ' +
                (warn ? (i ? 'text-red-700' : 'text-orange-200') : '')
              }
            >
              {value ?? '—'}
            </strong>
            <span className={'text-xs ' + (i ? 'text-stone-600' : 'text-stone-300')}>{hint}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {links.map(([title, Icon, click], i) => (
          <button
            key={title}
            onClick={click}
            className={
              'flex items-center gap-2 rounded-lg border border-(--brand-line) px-3 py-2 font-medium ' +
              (i ? 'bg-white hover:bg-stone-100' : 'bg-(--brand-brown) text-white')
            }
          >
            <Icon size={16} />
            {title}
          </button>
        ))}
      </div>
    </>
  )
}
export default function SectionSummary({ kind, admin, go }: Props) {
  const { language, t } = useLanguage()
  const l = (en: string, si: string) => (language === 'si' ? si : en)
  const [version, refresh] = useState(0)
  const [result, set] = useState<{
    customers?: CustomerSummary
    stock?: MaterialsSummary
    finance?: FinanceSummary
    at: Date
  }>()
  const [error, fail] = useState(false)
  const [busy, loading] = useState(true)
  useEffect(() => {
    const c = new AbortController()
    async function load() {
      try {
        const res = await fetch('/api/dashboard?section=' + kind, { cache: 'no-store', signal: c.signal })
        if (!res.ok) throw Error()
        const body = await res.json()
        if (!c.signal.aborted) {
          set({ [kind === 'materials' ? 'stock' : kind]: body, at: new Date() })
          fail(false)
        }
      } catch {
        if (!c.signal.aborted) fail(true)
      } finally {
        if (!c.signal.aborted) loading(false)
      }
    }
    void load()
    const interval = setInterval(load, 120000)
    return () => {
      clearInterval(interval)
      c.abort()
    }
  }, [kind, version])
  const stock = result?.stock,
    f = result?.finance,
    m = f?.month
  const unavailable = l('Data unavailable', 'දත්ත නොමැත')
  const empty = (msg = unavailable) => <p className="p-5 text-stone-500">{msg}</p>
  const date = (v: string) =>
    new Date(v.length === 10 ? v + 'T12:00:00Z' : v).toLocaleDateString(
      language === 'si' ? 'si-LK' : 'en-GB',
      { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo' },
    )
  const columns = 'grid items-start gap-4 xl:grid-cols-[1.3fr_1fr]'
  const jump = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  return (
    <div className="space-y-4 text-sm text-(--brand-charcoal) [&_button]:cursor-pointer">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {t(
            kind === 'customers'
              ? 'Customers & jobs dashboard'
              : kind === 'materials'
                ? 'Inventory dashboard'
                : 'Finance dashboard',
          )}
        </h1>
        <button
          disabled={busy}
          onClick={() => {
            loading(true)
            refresh((v) => v + 1)
          }}
          className="flex items-center gap-2 rounded-lg border border-(--brand-line) bg-white px-3 py-2"
        >
          <RefreshCw size={15} className={busy ? 'animate-spin' : ''} />
          {t('Refresh')}{' '}
          {result?.at.toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Asia/Colombo',
          })}
        </button>
      </header>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">
          {l('Could not refresh. Figures may be outdated.', 'යාවත්කාලීන කළ නොහැක. දත්ත පැරණි විය හැක.')}
        </p>
      )}
      {!result && busy && (
        <div role="status" className="h-40 animate-pulse rounded-xl bg-white">
          {t('Loading...')}
        </div>
      )}
      {result?.customers && (
        <CustomerOverview data={result.customers} go={go} reload={() => refresh((v) => v + 1)} />
      )}
      {stock && (
        <>
          <Intro
            metrics={[
              [
                l('To reorder', 'නැවත මිලදී ගැනීමට'),
                stock.reorder.length,
                l(
                  stock.empty + ' out of stock · ' + (stock.reorder.length - stock.empty) + ' low',
                  stock.empty + ' අවසන් · ' + (stock.reorder.length - stock.empty) + ' අඩුයි',
                ),
                () => go('inventory', '', 'reorder'),
                !!stock.reorder.length,
              ],
              [
                l('Original pieces', 'මුල් කැබලි'),
                stock.originals,
                l('Available · excludes offcuts', 'ඉතිරි කැබලි හැර'),
                () => go('inventory'),
              ],
              [
                l('Reusable offcuts', 'නැවත භාවිත කළ හැකි කැබලි'),
                stock.cuts?.length ?? null,
                l('View sizes & racks', 'මිනුම් සහ රාක්ක බලන්න'),
                () => jump('offcuts'),
              ],
              [
                l('Unsold scrap', 'විකිණීමට ඇති ඉවතලන ද්‍රව්‍ය'),
                stock.scrap == null ? null : Number(stock.scrap.toFixed(3)) + ' kg',
                t('Scrap Management'),
                () => go('scrap'),
              ],
            ]}
            links={[
              [t('Add Stock'), PackagePlus, () => go('material-receipts')],
              [t('Use Materials'), Scissors, () => go('use-materials')],
              [t('My Stock'), Warehouse, () => go('inventory')],
              [t('Scrap Management'), Recycle, () => go('scrap')],
            ]}
          />
          <div className={columns}>
            <Panel
              icon={PackagePlus}
              title={l('Purchase list', 'මිලදී ගැනීම් ලැයිස්තුව') + ' · ' + stock.reorder.length}
            >
              {!stock.reorder.length &&
                empty(
                  stock.total
                    ? l('All materials above reorder level.', 'අඩු තොග නැත.')
                    : l('No active materials.', 'සක්‍රිය ද්‍රව්‍ය නැත.'),
                )}
              {stock.reorder.map((item) => (
                <div key={item.id} className={row}>
                  <button
                    onClick={() => go('inventory', item.sku)}
                    className="min-w-0 flex-1 basis-36 wrap-anywhere text-left hover:underline"
                  >
                    <b>{item.name}</b>
                    <small className="block text-stone-600">
                      {item.sku} · {l('Reorder at', 'නැවත ගන්න')} {item.threshold} {item.unit}
                    </small>
                  </button>
                  <b className={item.qty <= 0 ? 'text-red-700' : 'text-amber-800'}>
                    {item.qty} {item.unit}
                  </b>
                  <button
                    className="rounded-lg border border-(--brand-line) px-3 py-2 text-xs font-semibold text-(--brand-brown)"
                    onClick={() => go('material-receipts', item.id)}
                  >
                    + {t('Add Stock')}
                  </button>
                </div>
              ))}
            </Panel>
            <Panel icon={Boxes} title={l('Active materials', 'සක්‍රිය ද්‍රව්‍ය') + ' · ' + stock.total}>
              {admin && (
                <p className="bg-stone-50 p-4">
                  {l('Estimated stock value', 'ඇස්තමේන්තුගත තොග වටිනාකම')}{' '}
                  <b className="block text-lg">{money(stock.valuation?.value)}</b>
                  {!!stock.valuation?.unpriced && (
                    <small>
                      {stock.valuation.unpriced}{' '}
                      {l('materials excluded · check costs', 'වර්ග බැහැර කර ඇත · මිල පරීක්ෂා කරන්න')}
                    </small>
                  )}
                </p>
              )}
              {stock.groups.map((g) => (
                <div key={g.name} className="p-4">
                  <div className="flex justify-between gap-2 text-xs">
                    <b>
                      {g.name} · {g.count}
                    </b>
                    <span>
                      {l('To reorder', 'නැවත ගන්න')} · {g.low}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-(--brand-sand)">
                    <div
                      className="h-full bg-(--brand-brown)"
                      style={{ width: (g.low / g.count) * 100 + '%' }}
                    />
                  </div>
                </div>
              ))}
            </Panel>
            <div id="offcuts">
              <Panel title={l('Available offcuts · feet & inches', 'ඉතිරි කැබලි · අඩි සහ අඟල්')} icon={Scissors}>
                {!stock.cuts
                  ? empty()
                  : !stock.cuts.length
                    ? empty(l('No offcuts in stock.', 'ඉතිරි කැබලි නැත.'))
                    : stock.cuts.map((c) => (
                        <button key={c.code} className={row} onClick={() => go('inventory', c.sku)}>
                          <span className="flex-1 basis-40 wrap-anywhere">
                            <b>{c.name}</b>
                            <small className="block">
                              {c.code} · {c.location || l('No rack set', 'රාක්කය සඳහන් නැත')}
                            </small>
                          </span>
                          <b className="text-(--brand-brown)">
                            {c.length == null ? '—' : formatLength(c.length, c.unit)}
                          </b>
                        </button>
                      ))}
              </Panel>
            </div>
            <Panel icon={CalendarClock} title={l('Recent stock movements', 'මෑත තොග ගනුදෙනු')}>
              {!stock.transactions
                ? empty()
                : !stock.transactions.length
                  ? empty(l('No posted movements.', 'ගනුදෙනු නැත.'))
                  : stock.transactions.map((r) => (
                      <button
                        key={r.transaction_code}
                        className={row}
                        onClick={() => go('material-history')}
                      >
                        <span>
                          <b>{r.transaction_type.replaceAll('_', ' ')}</b>
                          <small className="block">{r.transaction_code}</small>
                        </span>
                        {date(r.transaction_date)}
                      </button>
                    ))}
            </Panel>
          </div>
        </>
      )}
      {f && (
        <>
          <Intro
            metrics={[
              [
                l('Outstanding invoices', 'හිඟ ඉන්වොයිසි'),
                admin ? money(f.outstanding?.total) : (f.outstanding?.count ?? null),
                f.outstanding ? f.outstanding.lateCount + ' ' + l('overdue', 'ප්‍රමාදයි') : unavailable,
                () => go('invoices', '', 'payment'),
                !!f.outstanding?.lateCount,
              ],
              admin
                ? [
                    l('Received this month', 'මාසයේ ලැබීම්'),
                    money(m && m.advances != null ? Number(m.paid) + Number(m.advances) : null),
                    l('Payments + advances', 'ගෙවීම් හා අත්තිකාරම්'),
                    () => jump('receipts'),
                  ]
                : [
                    l('To invoice', 'බිල් කිරීමට'),
                    f.billing?.count ?? null,
                    l('Completed jobs', 'අවසන් කළ වැඩ'),
                    () => jump('billing'),
                  ],
              [
                l('Unpaid expenses', 'ගෙවිය යුතු වියදම්'),
                admin ? money(f.expenses?.due) : (f.expenses?.count ?? null),
                l('Includes partial payments', 'අර්ධ ගෙවීම් ඇතුළුව'),
                () => go('expenses'),
              ],
              [
                l('Payroll due', 'ගෙවිය යුතු වැටුප්'),
                admin ? money(f.payroll?.due) : (f.payroll?.count ?? null),
                l('Open & partially paid runs', 'විවෘත හා අර්ධ ගෙවූ වැටුප්'),
                () => go('labour', '', 'payroll'),
              ],
            ]}
            links={[
              [l('Create invoice', 'බිල් කරන්න'), Receipt, () => go('invoices', '', 'new')],
              [l('Receive payment', 'ගෙවීමක් ලබාගන්න'), Wallet, () => go('invoices', '', 'payment')],
              [t('Expenses'), Wallet, () => go('expenses')],
              [l('Attendance', 'පැමිණීම'), HardHat, () => go('labour', '', 'attendance')],
              [t('Bank Accounts'), Landmark, () => go('bank-accounts')],
            ]}
          />
          <div className={columns}>
            <Panel icon={Wallet} title={l('Payment follow-ups', 'ගෙවීම් පසු විපරම්')}>
              {!f.outstanding
                ? empty()
                : !f.outstanding.count
                  ? empty(l('No outstanding invoices.', 'හිඟ මුදල් නැත.'))
                  : f.outstanding.rows.map((r) => (
                      <button key={r.code} className={row} onClick={() => go('invoices', r.code)}>
                        <span className="min-w-0 flex-1 basis-32 wrap-anywhere">
                          <b>{r.customer || r.code}</b>
                          <small className="block">{r.code}</small>
                        </span>
                        <span className="text-right">
                          {admin && <b>{money(r.balance)}</b>}
                          <small
                            className={
                              'block ' + (r.due && r.due < f.today ? 'text-red-700' : 'text-stone-600')
                            }
                          >
                            {r.due
                              ? (r.due < f.today ? l('Overdue', 'ප්‍රමාදයි') : l('Due', 'නියමිත')) +
                                ' · ' +
                                date(r.due)
                              : l('No due date', 'දිනයක් නැත')}
                          </small>
                        </span>
                      </button>
                    ))}
              <button
                className={row + ' font-semibold text-(--brand-brown)'}
                onClick={() => go('invoices', '', 'overdue')}
              >
                {l('All overdue invoices', 'ප්‍රමාද වූ ඉන්වොයිසි')} {admin && money(f.outstanding?.late)}
                <ArrowUpRight size={16} />
              </button>
            </Panel>
            <div id="billing">
              <Panel
                icon={Receipt}
                title={l('Completed · to invoice', 'අවසන් කළ · බිල් කිරීමට') + ' · ' + (f.billing?.count ?? '—')}
              >
                {!f.billing
                  ? empty()
                  : !f.billing.rows.length
                    ? empty(l('No jobs waiting for billing.', 'බිල් කිරීමට වැඩ නැත.'))
                    : f.billing.rows.map((j) => (
                        <button
                          className={row}
                          key={j.code}
                          onClick={() => go('invoices', j.draft || j.code, j.draft ? undefined : 'bill')}
                        >
                          <span>
                            <b>{j.title}</b>
                            <small className="block">
                              {j.customer} · {j.code}
                            </small>
                          </span>
                          <span className="font-semibold text-(--brand-brown)">
                            {j.draft ? l('Open draft', 'කෙටුම්පත') : l('Create invoice', 'බිල් කරන්න')} →
                          </span>
                        </button>
                      ))}
                {(f.billing?.count ?? 0) > 20 && empty(l('Oldest 20 shown', 'පැරණිම 20 පෙන්වයි'))}
              </Panel>
            </div>
            {admin && (
              <Panel icon={Landmark} title={l('This month through ', 'මේ මාසයේ · ') + date(f.today)}>
                {!m
                  ? empty()
                  : [
                      [t('Invoiced'), m.invoiced],
                      [l('Invoice payments', 'ඉන්වොයිස් ගෙවීම්'), m.paid],
                      [l('Customer advances', 'අත්තිකාරම්'), m.advances],
                      [t('Expenses incurred'), m.expenses],
                      [l('Wages earned', 'උපයාගත් වැටුප්'), m.labour],
                    ].map(([label, n]) => (
                      <div key={label} className={row}>
                        <span>{label}</span>
                        <b>{money(n)}</b>
                      </div>
                    ))}
                <button
                  className={row + ' font-semibold text-(--brand-brown)'}
                  onClick={() => go('reports')}
                >
                  {t('Reports')}
                  <ArrowUpRight size={16} />
                </button>
              </Panel>
            )}
            <Panel icon={HardHat} title={l('Attendance today', 'අද පැමිණීම')}>
              {!f.team ? (
                empty()
              ) : (
                <div className="space-y-2 p-4">
                  <b className="text-2xl">
                    {f.team.total - f.team.missing.length} / {f.team.total}
                  </b>
                  <p>
                    {l('Not recorded', 'සටහන් කර නැත')} · {f.team.missing.join(', ') || '—'}
                  </p>
                  <button
                    className="font-semibold text-(--brand-brown)"
                    onClick={() => go('labour', '', 'attendance')}
                  >
                    {l('Record attendance', 'පැමිණීම සටහන් කරන්න')} →
                  </button>
                </div>
              )}
            </Panel>
            {admin && (
              <div id="receipts" className="xl:col-span-2">
                <Panel icon={CalendarClock} title={l('Recent payments & advances', 'මෑත ගෙවීම් හා අත්තිකාරම්')}>
                  {!f.recent
                    ? empty()
                    : !f.recent.length
                      ? empty(l('No payments recorded.', 'ගෙවීම් නැත.'))
                      : f.recent.map((r) => (
                          <button
                            key={r.time + r.code}
                            className={row}
                            onClick={() => go(r.section, r.code)}
                          >
                            <span>
                              {date(r.day)} ·{' '}
                              {r.section === 'jobs' ? l('Advance', 'අත්තිකාරම') : l('Payment', 'ගෙවීම')} ·{' '}
                              {r.code}
                            </span>
                            <b>{money(r.amount)}</b>
                          </button>
                        ))}
                </Panel>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function CustomerOverview({
  data,
  go,
  reload,
}: {
  data: CustomerSummary
  go: Props['go']
  reload: () => void
}) {
  const { language, t } = useLanguage()
  const l = (en: string, si: string) => (language === 'si' ? si : en)
  const format = (s: string) =>
    new Date(s.length === 10 ? s + 'T12:00:00Z' : s).toLocaleDateString(
      language === 'si' ? 'si-LK' : 'en-GB',
      { timeZone: 'Asia/Colombo', month: 'short', day: 'numeric', year: 'numeric' },
    )
  const { jobs, quotes, billing, today } = data
  const [filter, select] = useState('all')
  const [stage, choose] = useState<string>()
  const [query, search] = useState('')
  const matches = (...fields: (string | null | undefined)[]) =>
    fields.join(' ').toLowerCase().includes(query.trim().toLowerCase())
  const late = jobs?.filter((j) => j.due_date && j.due_date < today).length
  const due = jobs?.filter((j) => j.due_date === today).length
  const approved = quotes?.filter((q) => q.status === 'APPROVED').length
  const sent = quotes?.filter((q) => q.status === 'SENT').length
  const active = stage ?? (approved ? 'APPROVED' : sent ? 'SENT' : 'DRAFT')
  const visibleQuotes = quotes?.filter(
    (q) => q.status === active && matches(q.title, q.customer, q.person, q.code, q.ref, q.phone),
  )
  const visibleJobs = jobs?.filter(
    (j) =>
      matches(j.title, j.job_code, j.type, j.customer, j.code, j.phone, j.person) &&
      (filter === 'all' ||
        filter === j.status ||
        (filter === 'late' && j.due_date && j.due_date < today) ||
        (filter === 'today' && j.due_date === today) ||
        (filter === 'drawing' && j.drawing === 'review')),
  )
  const jump = (id: string) => {
    search('')
    document.getElementById(id)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
  const small =
    'rounded-lg border border-(--brand-line) px-3 py-2 text-xs font-semibold text-(--brand-brown) hover:bg-stone-50 aria-pressed:bg-(--brand-brown) aria-pressed:text-white'
  const empty = (ok: boolean) => (
    <p className="p-5 text-sm text-stone-500">
      {ok
        ? l('No matching records.', 'ගැළපෙන වාර්තා නැත.')
        : l('Data unavailable. Try refreshing.', 'දත්ත නොමැත. නැවත උත්සාහ කරන්න.')}
    </p>
  )
  function contact(c: { customer?: string | null; phone?: string | null; person?: string | null }) {
    const tel = c.phone?.replace(/[^0-9+]/g, '')
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600">
        <span className="wrap-anywhere">
          {c.customer || l('Quick quote', 'ක්ෂණික මිල ගණන')}
          {c.person && c.person !== c.customer ? ' · ' + c.person : ''}
        </span>
        {tel && (
          <a
            href={'tel:' + tel}
            className="inline-flex items-center gap-1 font-medium text-(--brand-brown) hover:underline"
          >
            <Phone size={13} />
            {c.phone}
          </a>
        )}
      </div>
    )
  }
  const tab = (
    id: string,
    label: string,
    count: number | undefined,
    current: string,
    change: (s: string) => void,
  ) => (
    <button key={id} className={small} aria-pressed={current === id} onClick={() => change(id)}>
      {label} · {count ?? '—'}
    </button>
  )
  return (
    <>
      <Intro
        metrics={[
          [
            l('Jobs overdue', 'ප්‍රමාද වැඩ'),
            late ?? null,
            l((due ?? '—') + ' due today', 'අද අවසන් කළ යුතු ' + (due ?? '—')),
            () => {
              select(late ? 'late' : 'today')
              jump('job-board')
            },
            !!late,
          ],
          [
            l('Open jobs', 'විවෘත වැඩ'),
            jobs?.length ?? null,
            l(
              (jobs?.filter((j) => j.status === 'IN_PROGRESS').length ?? '—') + ' in fabrication',
              'නිෂ්පාදනයේ ' + (jobs?.filter((j) => j.status === 'IN_PROGRESS').length ?? '—'),
            ),
            () => {
              select('all')
              jump('job-board')
            },
          ],
          [
            l('Approved quotes', 'අනුමත මිල ගණන්'),
            approved ?? null,
            l('Ready to create jobs', 'වැඩ ඇරඹීමට සූදානම්'),
            () => {
              choose('APPROVED')
              jump('quote-board')
            },
          ],
          [
            l('To invoice', 'බිල් කිරීමට'),
            billing?.count ?? null,
            l('Completed jobs without issued invoices', 'බිල් නිකුත් නොකළ නිම කළ වැඩ'),
            () => jump('customer-billing'),
            !!billing?.count,
          ],
        ]}
        links={[
          [l('New quotation', 'නව මිල ගණන'), FileText, () => go('quotations', '', 'new')],
          [l('Add customer', 'පාරිභෝගිකයෙක් එක් කරන්න'), UserPlus, () => go('customers', '', 'new')],
          [l('Direct job', 'සෘජු වැඩය'), BriefcaseBusiness, () => go('jobs', '', 'new')],
          [t('Job Types'), Layers, () => go('job-types')],
          [t('Invoices & Payments'), Receipt, () => go('invoices')],
        ]}
      />
      <label
        className={
          card + ' flex items-center gap-3 px-4 py-3 focus-within:ring-1 focus-within:ring-(--brand-brown)'
        }
      >
        <Search size={17} className="text-(--brand-brown)" />
        <input
          className="min-w-0 flex-1 outline-none"
          type="search"
          aria-label={t('Search')}
          placeholder={l(
            'Search open jobs and quotations by customer, phone, title or code',
            'විවෘත වැඩ හා මිල ගණන් නම, දුරකථනය හෝ අංකයෙන් සොයන්න',
          )}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="grid items-start gap-4 xl:grid-cols-[1.15fr_1fr]">
        <div id="job-board" className="min-w-0">
          <Panel title={l('Fabrication schedule', 'නිෂ්පාදන කාලසටහන')} icon={CalendarClock}>
            <div className="flex flex-wrap gap-1 p-3">
              {tab('all', l('All', 'සියල්ල'), jobs?.length, filter, select)}
              {tab('late', l('Overdue', 'ප්‍රමාදයි'), late, filter, select)}
              {tab('today', l('Today', 'අද'), due, filter, select)}
              {tab(
                'drawing',
                l('Review drawing', 'සැලසුම් පරීක්ෂා'),
                jobs?.filter((j) => j.drawing === 'review').length,
                filter,
                select,
              )}
            </div>
            {!visibleJobs?.length && empty(!!jobs)}
            {visibleJobs?.map((j) => (
              <article key={j.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button
                    className="min-w-0 flex-1 basis-40 text-left hover:underline"
                    onClick={() => go('jobs', j.job_code)}
                  >
                    <strong className="block wrap-anywhere">{j.title}</strong>
                    <small className="text-stone-500">
                      {j.job_code} · {j.type}
                    </small>
                  </button>
                  <span
                    className={
                      'rounded-lg px-2 py-1 text-xs font-semibold ' +
                      (!j.due_date
                        ? 'bg-stone-100'
                        : j.due_date < today
                          ? 'bg-red-50 text-red-700'
                          : j.due_date === today
                            ? 'bg-amber-50 text-amber-900'
                            : 'bg-stone-100')
                    }
                  >
                    {!j.due_date
                      ? l('No deadline', 'දිනයක් නැත')
                      : j.due_date === today
                        ? l('Due today', 'අද අවසන්')
                        : (j.due_date < today ? l('Overdue · ', 'ප්‍රමාදයි · ') : '') + format(j.due_date)}
                  </span>
                </div>
                {contact(j)}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium">
                    {j.status === 'ON_HOLD'
                      ? l('On hold', 'අත්හිටුවා ඇත')
                      : j.status === 'PLANNED'
                        ? l('Planned', 'සැලසුම් කළ')
                        : l('In progress', 'කරමින් පවතී')}
                  </span>
                  <StaffDrawing
                    job={j}
                    label={
                      j.drawing === 'review'
                        ? l('Review revision', 'සංශෝධනය බලන්න')
                        : j.drawing === 'missing'
                          ? l('Add drawing', 'සැලැස්ම එක් කරන්න')
                          : undefined
                    }
                    onDismiss={reload}
                  />
                </div>
              </article>
            ))}
          </Panel>
        </div>
        <div id="quote-board" className="min-w-0">
          <Panel title={l('Quotation follow-ups', 'මිල ගණන් පසු විපරම')} icon={FileText}>
            <div className="flex flex-wrap gap-1 p-3">
              {tab('APPROVED', l('Approved', 'අනුමත'), approved, active, choose)}
              {tab('SENT', l('Sent', 'යැවූ'), sent, active, choose)}
              {tab(
                'DRAFT',
                l('Draft', 'කෙටුම්පත්'),
                quotes?.filter((q) => q.status === 'DRAFT').length,
                active,
                choose,
              )}
            </div>
            {!visibleQuotes?.length && empty(!!quotes)}
            {visibleQuotes?.map((q) => (
              <article key={q.ref} className="space-y-2 p-4">
                <div>
                  <b className="block wrap-anywhere">{q.title}</b>
                  <small className="text-stone-500">
                    {q.ref} · {format(q.created)}
                  </small>
                </div>
                {contact(q)}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={
                      'text-xs ' + (q.until && q.until < today ? 'text-red-700' : 'text-stone-600')
                    }
                  >
                    {q.until
                      ? (q.until < today ? l('Validity ended', 'කල් ඉකුත්') : l('Valid until', 'වලංගු දිනය')) +
                        ' · ' +
                        format(q.until)
                      : l('No expiry set', 'අවසන් දිනයක් නැත')}
                  </span>
                  <button className={small} onClick={() => go('quotations', q.ref)}>
                    {q.status === 'APPROVED'
                      ? l('Review & create job', 'බලා වැඩය අරඹන්න')
                      : l('Open quotation', 'මිල ගණන බලන්න')}{' '}
                    →
                  </button>
                </div>
              </article>
            ))}
          </Panel>
        </div>
        <div id="customer-billing">
          <Panel title={l('Completed · awaiting invoice', 'අවසන් කළ · බිල් කිරීමට')} icon={Receipt}>
            {!billing?.rows.length && empty(!!billing)}
            {billing?.rows.map((j) => (
              <button
                key={j.code}
                className={row}
                onClick={() => go('invoices', j.draft || j.code, j.draft ? undefined : 'bill')}
              >
                <span className="min-w-0 flex-1 basis-40 wrap-anywhere">
                  <b>{j.title}</b>
                  <small className="block text-stone-500">
                    {j.customer} · {j.code}
                  </small>
                </span>
                <strong className="text-xs text-(--brand-brown)">
                  {j.draft ? l('Open draft', 'කෙටුම්පත') : l('Create invoice', 'බිල් කරන්න')} →
                </strong>
              </button>
            ))}
            {(billing?.count ?? 0) > 20 && (
              <p className="p-3 text-xs">{l('Oldest 20 shown', 'පැරණිම 20 පෙන්වයි')}</p>
            )}
          </Panel>
        </div>
        <Panel title={l('Latest customers', 'නවතම පාරිභෝගිකයන්')} icon={Users}>
          {!data.recent?.length && empty(!!data.recent)}
          {data.recent?.map((c) => (
            <div className={row} key={c.id}>
              <div className="min-w-0 flex-1 basis-36">
                {contact(c)}
                <small className="text-stone-500">
                  {c.code} · {format(c.created)}
                </small>
              </div>
              <button className={small} onClick={() => go('customers', c.code || c.customer)}>
                {l('View', 'බලන්න')} →
              </button>
            </div>
          ))}
          <button className={row + ' font-semibold text-(--brand-brown)'} onClick={() => go('customers')}>
            {l('Active customers', 'සක්‍රිය පාරිභෝගිකයන්')} · {data.customerCount ?? '—'}
            <ArrowUpRight size={15} />
          </button>
        </Panel>
        <section className={card + ' p-5 xl:col-span-2'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{l('Job progress', 'වැඩ ප්‍රගතිය')}</h2>
            <span className="text-xs font-semibold text-emerald-800">
              {l('Completed this month', 'මාසයේ අවසන් කළ')} · {data.completed ?? '—'}
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              ['PLANNED', l('Planned', 'සැලසුම් කළ'), 'bg-stone-400'],
              ['IN_PROGRESS', l('In progress', 'කරමින් පවතී'), 'bg-(--brand-brown)'],
              ['ON_HOLD', l('On hold', 'අත්හිටුවූ'), 'bg-amber-500'],
            ].map(([id, title, color]) => {
              const n = jobs?.filter((j) => j.status === id).length
              return (
                <button
                  key={id}
                  aria-pressed={filter === id}
                  onClick={() => {
                    select(id)
                    jump('job-board')
                  }}
                  className="rounded-lg border border-(--brand-line) p-3 text-left hover:bg-stone-50 aria-pressed:bg-(--brand-sand)"
                >
                  <span className="flex justify-between text-xs">
                    {title}
                    <b>{n ?? '—'}</b>
                  </span>
                  <span className="mt-2 block h-2 rounded-full bg-stone-100">
                    <span
                      className={'block h-full rounded-full ' + color}
                      style={{ width: ((n ?? 0) / (jobs?.length || 1)) * 100 + '%' }}
                    />
                  </span>
                </button>
              )
            })}
          </div>
          {!!data.top?.length && (
            <p className="mt-4 text-xs text-stone-600">
              {l('Top job types by completions this month', 'මාසයේ වැඩිපුර නිම කළ වර්ග')} ·{' '}
              {data.top.map(([type, n]) => type + ' (' + n + ')').join(' · ')}
            </p>
          )}
        </section>
      </div>
    </>
  )
}
