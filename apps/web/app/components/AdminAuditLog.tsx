'use client'

import { useEffect, useRef, useState } from 'react'
import {
  History,
  RefreshCw,
  Search,
  ShieldCheck,
  Wrench,
  Boxes,
  BriefcaseBusiness,
  UserRound,
  ChevronDown,
  X,
  ArrowRight,
} from 'lucide-react'
import { useLanguage } from '../i18n/language'

const actions = {
  tool_category: 'Tool category created',
  tool_register: 'Tool registered',
  tool_issue: 'Tool issued',
  tool_return: 'Tool returned',
  tool_status: 'Tool status changed',
  tool_edit: 'Tool details updated',
  login: 'User login',
  change_password: 'Password changed',
  reset_password: 'Password reset',
  delete_account: 'Account deleted',
  material_created: 'Material created',
  material_updated: 'Material edited',
  material_deactivated: 'Material deactivated',
  material_reactivated: 'Material reactivated',
  material_deleted: 'Material deleted',
  stock_adjustment: 'Stock adjustment',
  stock_movement: 'Stock movement',
  worker_link: 'Worker linked',
  worker_unlink: 'Worker unlinked',
  workshop_request: 'Workshop request submitted',
  workshop_preferences: 'Workshop preferences updated',
  request_review: 'Workshop request reviewed',
  job_created: 'Job created',
}

type Values = Record<string, string | number | boolean | null>
type AuditEntry = {
  id: number
  occurred_at: string
  actor_username: string
  target_username: string | null
  target_id: string
  target_label: string | null
  action: keyof typeof actions
  old_values: Values | null
  new_values: Values | null
}

function Changes({ entry }: { entry: AuditEntry }) {
  const { t } = useLanguage()
  const fields = Object.keys({ ...entry.old_values, ...entry.new_values })
  const display = (values: Values | null, key: string) => {
    if (!values || !(key in values)) return '—'
    if (values[key] === null) return t('Not set')
    return String(values[key])
  }
  if (!fields.length) return null
  return (
    <details className="group mt-3 text-sm">
      <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-(--brand-line) bg-white px-3 font-semibold text-(--brand-brown) hover:bg-(--brand-sand)">
        <ChevronDown size={16} className="group-open:rotate-180" />
        {t('View details')}
      </summary>
      <table className="mt-2 w-full table-fixed text-left text-xs sm:text-sm [overflow-wrap:anywhere]">
        <thead className="bg-(--brand-sand)">
          <tr>
            {['Field', 'Old value', 'New value'].map((label) => (
              <th key={label} className="p-2">
                {t(label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {fields.map((key) => (
            <tr key={key} className="border-t border-(--brand-line)">
              <th className="p-2 font-medium capitalize">{key.replaceAll('_', ' ')}</th>
              <td className="whitespace-pre-wrap bg-stone-50 p-2 text-stone-600">
                {display(entry.old_values, key)}
              </td>
              <td className="whitespace-pre-wrap bg-emerald-50 p-2 font-medium text-emerald-900">
                {display(entry.new_values, key)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

export default function AdminAuditLog() {
  const { t, language } = useLanguage()
  const l = (en: string, si: string) => (language === 'si' ? si : en)
  const [actor, setActor] = useState('')
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(true)
  const [problem, setProblem] = useState('')
  const [events, setEvents] = useState<AuditEntry[]>([])
  const [more, setMore] = useState(false)
  const [action, setAction] = useState('')
  const [legacy, setLegacy] = useState(false)
  const [loaded, setLoaded] = useState('')
  const pending = useRef<AbortController | null>(null)

  async function readAudit(filter = '', before?: number, username = '', day = '') {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    if (!before) {
      setEvents([])
      setMore(false)
    }
    setBusy(true)
    setProblem('')
    try {
      const params = new URLSearchParams({ view: 'audit', action: filter })
      if (username) params.set('actor', username)
      if (day) params.set('date', day)
      if (before) params.set('before', String(before))
      const response = await fetch('/api/admin/users?' + params, { signal: controller.signal })
      const data = await response.json()
      if (controller.signal.aborted) return
      if (!response.ok) {
        setProblem(data.error)
        if (response.status === 403) {
          setEvents([])
          setMore(false)
        }
        return
      }
      setLoaded(JSON.stringify([filter, username, day]))
      setLegacy(Boolean(data.legacy))
      setEvents((previous) => (before ? [...previous, ...data.entries] : data.entries))
      setMore(data.more)
    } catch {
      if (!controller.signal.aborted) setProblem('Could not load the audit log. Please try again.')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => void readAudit(action, undefined, actor, date), actor ? 300 : 0)
    return () => {
      clearTimeout(timer)
      pending.current?.abort()
    }
  }, [action, actor, date])

  const field =
    'mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-(--brand-line) bg-white px-3 text-sm font-normal focus:outline-(--brand-brown)'
  const filtered = Boolean(action || actor || date)
  const username = actor
  const current = loaded === JSON.stringify([action, actor, date])
  const clear = () => {
    setAction('')
    setDate('')
    setActor('')
  }
  const zone = { timeZone: 'Asia/Colombo' }
  const dayFormat = new Intl.DateTimeFormat(l('en-GB', 'si-LK'), {
    ...zone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const clock = new Intl.DateTimeFormat('en-GB', {
    ...zone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('Audit Log')}</h1>
          <p className="mt-1 text-sm text-stone-600">
            {l(
              'Review sign-ins and changes to accounts, materials, stock, jobs and tools.',
              'පිවිසීම් සහ ගිණුම්, ද්‍රව්‍ය, තොග, වැඩ සහ උපකරණවල වෙනස්කම් බලන්න.',
            )}
          </p>
        </div>
        <button
          disabled={busy}
          onClick={() => readAudit(action, undefined, username, date)}
          className="flex min-h-11 items-center gap-2 rounded-lg bg-(--brand-brown) px-4 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-60"
        >
          <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
          {t('Refresh')}
        </button>
      </header>
      <div className="grid items-end gap-4 rounded-2xl border border-(--brand-line) bg-white p-5 text-sm font-semibold shadow-sm sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto]">
        <label className="min-w-0">
          {t('Performed by')}
          <span className="relative block">
            <Search size={16} className="absolute left-3 top-3.5 text-stone-500" />
            <input
              className={field + ' pl-10'}
              type="search"
              placeholder={l('Exact username', 'නිවැරදි පරිශීලක නම')}
              value={actor}
              onChange={(e) => setActor(e.target.value.replace(/^@/, ''))}
            />
          </span>
        </label>
        <label className="min-w-0">
          {t('Action')}
          <select className={field} value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">{t('All actions')}</option>
            {Object.entries(actions).map(([key, label]) => (
              <option value={key} key={key}>
                {t(label)}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          {t('Date')} · {l('Sri Lanka', 'ශ්‍රී ලංකාව')}
          <input
            type="date"
            className={field}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <button
          disabled={!filtered}
          onClick={clear}
          className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-(--brand-line) px-4 text-(--brand-brown) hover:bg-(--brand-sand) disabled:opacity-50"
        >
          <X size={16} />
          {l('Clear filters', 'පෙරහන් ඉවත් කරන්න')}
        </button>
      </div>
      {legacy && (
        <p className="rounded-xl bg-amber-50 p-4 text-amber-800">
          {t('Apply the workshop audit migration first.')}
        </p>
      )}
      {problem && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
          {t(problem)}
        </p>
      )}
      <div className="overflow-hidden rounded-2xl border border-(--brand-line) bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--brand-line) bg-stone-50 px-5 py-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <History size={19} className="text-(--brand-brown)" />
            {l('Activity history', 'ක්‍රියාකාරකම් ඉතිහාසය')}
          </h2>
          <span className="flex items-center gap-2 text-xs font-semibold text-stone-600">
            <ShieldCheck size={16} />
            {l('Admin only · Read only', 'පරිපාලකයන්ට පමණි · කියවීමට පමණි')}
          </span>
        </div>
        <ol className="divide-y divide-(--brand-sand)">
          {current &&
            events.map((entry) => {
              const when = new Date(entry.occurred_at)
              const Icon = entry.action.startsWith('tool_')
                ? Wrench
                : entry.action.startsWith('job_')
                  ? BriefcaseBusiness
                  : /^(material|stock)_/.test(entry.action)
                    ? Boxes
                    : UserRound
              const tone = /deleted|delete_|deactivated/.test(entry.action)
                ? 'bg-red-50 text-red-800'
                : /password|adjustment/.test(entry.action)
                  ? 'bg-amber-50 text-amber-900'
                  : 'bg-(--brand-sand) text-(--brand-brown-dark)'
              return (
                <li key={entry.id} className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5">
                  <span className={'rounded-xl p-2.5 ' + tone}>
                    <Icon size={19} />
                  </span>
                  <div className="min-w-0 flex-1 text-sm wrap-anywhere">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold text-stone-900">
                        {t(actions[entry.action] ?? entry.action)}
                      </h3>
                      <time
                        title={t('Time (Sri Lanka)')}
                        dateTime={entry.occurred_at}
                        className="text-xs tabular-nums text-stone-600"
                      >
                        {dayFormat.format(when)} · {clock.format(when)} SLST
                      </time>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-stone-600">
                      <span>
                        {t('Performed by')}{' '}
                        <button
                          className="font-semibold text-(--brand-brown) underline-offset-4 hover:underline"
                          title={l('Filter by this user', 'මෙම පරිශීලකයා අනුව පෙරන්න')}
                          onClick={() => setActor(entry.actor_username)}
                        >
                          @{entry.actor_username}
                        </button>
                      </span>
                      <ArrowRight aria-hidden size={14} className="hidden sm:block" />
                      <span>
                        {t('Affected record')}{' '}
                        <strong className="font-medium text-stone-900">
                          {entry.target_username
                            ? '@' + entry.target_username
                            : entry.target_label || entry.target_id}
                        </strong>
                      </span>
                    </div>
                    <Changes entry={entry} />
                  </div>
                </li>
              )
            })}
        </ol>
        {busy && (
          <p role="status" className="p-6 text-center text-stone-600">
            {t('Loading...')}
          </p>
        )}
        {!busy && !problem && !events.length && (
          <p role="status" className="py-12 text-center text-stone-600">
            {t('No matching events.')}
          </p>
        )}
        {current && events.length > 0 && (
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-(--brand-line) p-4 text-sm text-stone-600">
            <span>
              {l('Events shown', 'පෙන්වන සිදුවීම්')} · {events.length}
            </span>
            {more && (
              <button
                disabled={busy}
                className="flex min-h-11 items-center gap-2 rounded-lg border border-(--brand-line) px-4 font-semibold text-(--brand-brown) hover:bg-(--brand-sand)"
                onClick={() => readAudit(action, events[events.length - 1].id, username, date)}
              >
                {t('Load older entries')}
                <ChevronDown size={16} />
              </button>
            )}
          </footer>
        )}
      </div>
    </section>
  )
}
