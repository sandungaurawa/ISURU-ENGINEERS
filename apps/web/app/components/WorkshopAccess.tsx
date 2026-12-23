'use client'

import {StaffDrawing} from './JobDrawing'
import Image from 'next/image'
import { useEffect, useState } from 'react'
import { formatLength } from '@/lib/length'
import { useLanguage } from '../i18n/language'

type Data = {
  today?:string
  count?: number
  types?: { name: string }[]
  sizes?: {
    size_name: string
    suggested_sku: string
    subcategories?: { name: string; categories?: { name: string } }
  }[]
  history?: { tool_id: string; action: string; event_date: string }[]
  jobs?: {
    id: string
    title: string
    job_code: string
    status: string
    description: string
    due_date: string
    job_types: { name: string }
  }[]
  products?: {
    id: string
    name: string
    unit: string
    sku: string
    stock_rack: string
    tracking_method: string
  }[]
  pieces?: {
    product_id: string
    inventory_code: string
    item_type: string
    current_length: number
    length_unit: string
    location: string
  }[]
  balances?: { product_id: string; quantity: number }[]
  tools?: {
    id: string
    name: string
    code: string
    condition: string
    status: string
    location: string
    next_service: string
    mine?: { expected_return: string }
  }[]
  days?: { work_date: string; paid_days: number; daily_rate: number }[]
  advances?: { advance_date: string; amount: number }[]
  pay?: {
    net_amount: number
    paid_amount: number
    payroll_runs: { period_start: string; period_end: string }
  }[]
  users?: { id: string; username: string }[]
  workers?: { id: string; worker_code: string; full_name: string }[]
  links?: { user_id: string; worker_id: string }[]
  kinds?: string[]
  requests?: {
    id: string
    kind: string
    detail: string
    author_name: string
    created_at: string
    decision: string
  }[]
}
const card = 'rounded-xl border border-(--brand-line) bg-white p-4 shadow-sm space-y-3 wrap-anywhere'
const button =
  'rounded-lg border border-(--brand-line) bg-white px-3 py-2 text-sm font-semibold text-(--brand-brown) hover:bg-stone-50 disabled:opacity-50'
const primary =
  'rounded-lg bg-(--brand-brown) px-4 py-2 text-sm font-semibold text-white disabled:opacity-50'
const api = '/api/workshop-access'

function Picture({ query, label }: { query: string; label: string }) {
  const [image, setImage] = useState('')
  const [message, setMessage] = useState('')
  return (
    <div>
      <button
        className={button}
        onClick={async () => {
          if (image) {
            setImage('')
            return
          }
          try {
            const res = await fetch(api + '?' + query, { cache: 'no-store' })
            const data = await res.json()
            if (!res.ok) {
              setMessage(data.error)
              return
            }
            setMessage('')
            setImage(data.image)
          } catch {
            setMessage('Unable to load image')
          }
        }}
      >
        {image ? 'Close' : label}
      </button>
      {message && (
        <span role="status" className="ml-2">
          {message}
        </span>
      )}
      {image && (
        <Image
          unoptimized
          width={600}
          height={400}
          className="mt-3 max-h-96 object-contain"
          src={image}
          alt={label}
        />
      )}
    </div>
  )
}

export default function WorkshopAccess({
  section,
  role,
  go,
}: {
  section: string
  role: string
  go: (id: string) => void
}) {
  const { language, t } = useLanguage()
  const si = language === 'si'
  const [data, setData] = useState<Data>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, refresh] = useState(0)
  const [search, filter] = useState('')
  const office = role === 'admin' || role === 'manager'
  const view = section === 'equipment' ? 'tools' : section
  const titles: Record<string, string> = {
    work: 'Active jobs',
    dashboard: si?'මට පැවරූ වැඩ':'My assigned jobs',
    stock: 'My Stock',
    catalogue: 'Material Catalogue',
    tools: 'Tools',
    records: 'My records',
    requests: 'Workshop requests',
    attention: si ? 'අවධානය අවශ්‍ය ඉල්ලීම්' : 'Requests needing attention',
  }
  useEffect(() => {
    const c = new AbortController()
    const reload = () => refresh(n=>n+1)
    if(view==='attention')window.addEventListener('reload-attention',reload)
    fetch(api + '?view=' + view, { signal: c.signal, cache: 'no-store' })
      .then(async (r) => {
        const result = await r.json()
        if (!r.ok) throw Error(result.error)
        if (!c.signal.aborted) setData(result)
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message)
      })
    return () => {c.abort();window.removeEventListener('reload-attention',reload)}
  }, [view, version])
  async function save(body: Record<string, unknown>, form?: HTMLFormElement) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const r = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!r.ok) throw Error((await r.json()).error)
      if(body.action==='review')window.dispatchEvent(new Event('workshop-reviewed'))
      form?.reset()
      refresh((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please retry')
    } finally {
      setBusy(false)
    }
  }
  const matches = (text: string) => text.toLowerCase().includes(search.trim().toLowerCase())
  return (
    <section className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t(titles[view])}</h1>
        <button
          className={button}
          onClick={() => {
            setError('')
            refresh((n) => n + 1)
          }}
        >
          {t('Refresh')}
        </button>
      </div>
      {office && (view==='requests'||view==='attention') && (
        <div className="flex flex-wrap gap-2">
          <button className={view==='attention'?primary:button} onClick={()=>go('attention')}>{si?'අවධානය අවශ්‍යයි':'Needs attention'}</button>
          <button className={view==='requests'?primary:button} onClick={()=>go('requests')}>{si?'සියලු ඉල්ලීම්':'All requests'}</button>
        </div>
      )}
      {!office && (
        <nav className="flex flex-wrap gap-2">
          {['work', 'stock', 'catalogue', 'equipment', 'records', 'requests'].map((id) => (
            <button key={id} className={section === id ? primary : button} onClick={() => go(id)}>
              {t(titles[id === 'equipment' ? 'tools' : id])}
            </button>
          ))}
        </nav>
      )}
      {view==='dashboard'&&data?.jobs&&<section className={card}>
      <h2 className="text-lg font-semibold">{si?'අද කළ යුතු වැඩ':'Today’s tasks'}</h2>
      <p>{si?'අද අවසන් කළ යුතු':'Due today'} · {data.jobs.filter(j=>j.due_date===data.today).length}  |  {si?'ප්‍රමාදයි':'Overdue'} · {data.jobs.filter(j=>j.due_date&&data.today&&j.due_date<data.today).length}</p>
      {!!data.kinds?.length&&<button className={primary} onClick={()=>go('requests')}>{si?'ඉල්ලීම් සහ ප්‍රගතිය':'Requests & progress'} · {data.kinds.join(' · ')}</button>}
      </section>}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
          {error}
        </p>
      )}
      {!data && !error && <p>…</p>}
      {data && (
        <>
          {(data.jobs || data.products || data.tools || data.sizes) && (
            <>
              <p>
                {si
                  ? 'වැඩ විස්තර කළමනාකරුට දන්වන්න හෝ පහසුකම සක්‍රිය නම් වැඩපළ ඉල්ලීම් භාවිත කරන්න.'
                  : 'Report work to your manager or use Workshop requests when enabled.'}
              </p>
              <input
                className="w-full rounded-lg border border-(--brand-line) bg-white p-3"
                type="search"
                aria-label={t('Search')}
                placeholder={si ? 'නම හෝ අංකය' : 'Name or code'}
                value={search}
                onChange={(e) => filter(e.target.value)}
              />
            </>
          )}
          {data.types && (
            <details className={card}>
              <summary className="cursor-pointer font-semibold">{t('Job Types')}</summary>
              {data.types.map((j) => (
                <p key={j.name}>{j.name}</p>
              ))}
            </details>
          )}
          {data.history && (
            <details className={card}>
              <summary className="cursor-pointer font-semibold">
                {si ? 'මගේ උපකරණ ඉතිහාසය' : 'My tool history'}
              </summary>
              {data.history.map((h, i) => (
                <p key={i}>
                  {h.event_date} · {data.tools?.find((x) => x.id === h.tool_id)?.code || '—'} · {h.action}
                </p>
              ))}
            </details>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {data.sizes
              ?.filter((s) =>
                matches(
                  [
                    s.size_name,
                    s.suggested_sku,
                    s.subcategories?.name,
                    s.subcategories?.categories?.name,
                  ].join(' '),
                ),
              )
              .map((s, i) => (
                <article key={i} className={card}>
                  <p>
                    {s.subcategories?.categories?.name} · {s.subcategories?.name}
                  </p>
                  <strong>
                    {s.size_name} {s.suggested_sku}
                  </strong>
                </article>
              ))}
            {data.jobs
              ?.filter((j) => matches(j.title + j.job_code))
              .map((j) => (
                <article key={j.id} className={card}>
                  <p className="text-(--brand-brown)">
                    {j.job_code} · {j.status.replaceAll('_', ' ')}
                  </p>
                  <h2 className="text-lg font-semibold">{j.title}</h2>
                  <p>
                    {j.job_types?.name} · {t('Due date')} {j.due_date || '—'}
                  </p>
                  <p className="whitespace-pre-wrap">{j.description}</p>
                  <StaffDrawing job={j}/>
                </article>
              ))}
            {data.jobs?.length === 0 && <p>{t('No jobs found')}</p>}
            {data.products
              ?.filter((p) => matches(p.name + p.sku))
              .map((p) => {
                const items = data.pieces?.filter((x) => x.product_id === p.id) || []
                return (
                  <details key={p.id} className={card}>
                    <summary className="cursor-pointer font-semibold">
                      {p.name} · {p.sku} ·{' '}
                      {p.tracking_method === 'INDIVIDUAL'
                        ? items.length
                        : data.balances?.find((x) => x.product_id === p.id)?.quantity || 0}{' '}
                      {p.unit}
                    </summary>
                    {p.stock_rack && <p>Rack · {p.stock_rack}</p>}
                    {items.map((i) => (
                      <p key={i.inventory_code}>
                        {i.inventory_code} · {i.item_type} ·{' '}
                        {i.current_length ? formatLength(i.current_length, i.length_unit) : '—'}{' '}
                        {i.location}
                      </p>
                    ))}
                  </details>
                )
              })}
            {data.tools
              ?.filter((x) => matches(x.name + x.code))
              .map((x) => (
                <article key={x.id} className={card}>
                  <h2 className="font-semibold">
                    {x.code} · {x.name}
                  </h2>
                  <p>
                    {x.status} · {x.condition} · {x.location}
                  </p>
                  {x.mine && (
                    <p className="font-semibold text-(--brand-brown)">
                      Issued to me · {x.mine.expected_return}
                    </p>
                  )}
                  {x.next_service && <p>Next service · {x.next_service}</p>}
                  <Picture query={'view=photo&tool=' + x.id} label={si ? 'ඡායාරූපය' : 'View photo'} />
                </article>
              ))}
          </div>
          {data.days && (
            <div className="grid gap-3 md:grid-cols-3">
              <article className={card}>
                <h2 className="font-bold">{si ? 'පැමිණීම' : 'Attendance'}</h2>
                {data.days.map((d) => (
                  <p key={d.work_date}>
                    {d.work_date} · {d.paid_days} × LKR {d.daily_rate}
                  </p>
                ))}
              </article>
              <article className={card}>
                <h2 className="font-bold">{si ? 'අත්තිකාරම්' : 'Advances'}</h2>
                {data.advances?.map((a, i) => (
                  <p key={i}>
                    {a.advance_date} · LKR {a.amount}
                  </p>
                ))}
              </article>
              <article className={card}>
                <h2 className="font-bold">{si ? 'වැටුප්' : 'Payroll'}</h2>
                {data.pay?.map((p, i) => (
                  <p key={i}>
                    {p.payroll_runs?.period_start} – {p.payroll_runs?.period_end}
                    <br />
                    Net LKR {p.net_amount} · Paid LKR {p.paid_amount}
                  </p>
                ))}
              </article>
            </div>
          )}
          {data.users && (
            <details className={card}>
              <summary className="cursor-pointer font-bold">Staff accounts · Worker links</summary>
              <p>Verify identity before linking. This grants access to personal pay and attendance.</p>
              {data.users.length === 0 && <p>No approved staff accounts.</p>}
              {data.users.map((u) => {
                const link = data.links?.find((x) => x.user_id === u.id)
                return (
                  <form
                    key={u.id + (link?.worker_id || '')}
                    className="flex flex-wrap items-center gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const worker = link?.worker_id || new FormData(e.currentTarget).get('worker')
                      const name = data.workers?.find((w) => w.id === worker)?.full_name
                      if (
                        confirm(
                          (link ? 'Unlink ' : 'Link ') +
                            u.username +
                            ' · ' +
                            (name || 'Inactive worker') +
                            '?',
                        )
                      )
                        void save({ action: link ? 'unlink' : 'link', user: u.id, worker })
                    }}
                  >
                    <strong>{u.username}</strong>
                    <select
                      className={button}
                      aria-label={'Worker for ' + u.username}
                      name="worker"
                      required
                      disabled={!!link}
                      defaultValue={link?.worker_id || ''}
                    >
                      <option value="">{link ? 'Inactive worker' : 'Select worker'}</option>
                      {data.workers?.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.worker_code} · {w.full_name}
                        </option>
                      ))}
                    </select>
                    <button disabled={busy} className={button}>
                      {link ? 'Unlink' : 'Link'}
                    </button>
                  </form>
                )
              })}
            </details>
          )}
          {!office && view==='requests' && data.kinds?.length===0 && (
            <p className={card}>{si?'නව ඉල්ලීම් දැනට ලබා නොගනී. වැඩ විස්තර කළමනාකරුට දන්වන්න.':'New requests are unavailable. Report work directly to your manager.'}</p>
          )}
          {!!data.kinds?.length && (
            <form
              className={card}
              onSubmit={(e) => {
                e.preventDefault()
                void save(
                  { action: 'request', ...Object.fromEntries(new FormData(e.currentTarget)) },
                  e.currentTarget,
                )
              }}
            >
              <select className={button} aria-label="Request type" name="kind">
                {data.kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <textarea
                className="block w-full rounded-lg border border-(--brand-line) p-3"
                aria-label="Request details"
                name="detail"
                required
                maxLength={600}
                placeholder={si ? 'අංකය, ප්‍රමාණය හා විස්තරය' : 'Code, quantity and details'}
              />
              <button className={primary} disabled={busy}>
                {si ? 'ඉල්ලීම යවන්න' : 'Submit request'}
              </button>
            </form>
          )}
          {view==='attention' && data.count===0 && <p className={card}>{si?'දැනට අවධානය අවශ්‍ය ඉල්ලීම් නැහැ.':'No urgent requests pending.'}</p>}
          {view==='attention' && (data.count??0)>100 && <p>Showing the oldest 100 of {data.count} pending requests.</p>}
          {!!data.requests?.length && (
            <p>
              {si ? 'ඉල්ලීම් මඟින් ගනුදෙනු ස්වයංක්‍රීයව සිදු නොවේ.' : 'Requests do not post transactions.'}{' '}
              {office && (si ? 'Done කිරීමට පෙර අදාළ අංශයේ ක්‍රියාව අවසන් කරන්න.' : 'Complete the action in its module before marking done.')}
            </p>
          )}
          {data.requests?.map((r) => (
            <article className={card} key={r.id}>
              <h2 className="font-bold">
                {r.kind} · {r.author_name} · {r.decision || 'Pending'}
              </h2>
              <p>{new Date(r.created_at).toLocaleString()}</p>
              <p className="whitespace-pre-wrap">{r.detail}</p>
              {!r.decision && office && !data.kinds?.includes(r.kind) && (
                <div className="flex gap-2">
                  {['DONE', 'DECLINED'].map((decision) => (
                    <button
                      key={decision}
                      className={button}
                      disabled={busy}
                      onClick={() => void save({ action: 'review', id: r.id, decision })}
                    >
                      {decision}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </>
      )}
    </section>
  )
}
