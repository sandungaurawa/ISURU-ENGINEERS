'use client'

import { useState, useEffect } from 'react'
import { Bell, SlidersHorizontal, ClipboardList } from 'lucide-react'
import { useLanguage } from '../i18n/language'

const options = [
  ['staff_requests', 'Staff workshop requests', 'සේවක ඉල්ලීම්'],
  ['job_progress', 'Job progress', 'වැඩ ප්‍රගතිය'],
  ['materials', 'Material use and returns', 'ද්‍රව්‍ය භාවිතය සහ ආපසු දීම්'],
  ['scrap', 'Scrap recording', 'අබලි සටහන්'],
  ['tools', 'Tool issue and return', 'උපකරණ නිකුත් කිරීම සහ ආපසු ගැනීම'],
  ['damage', 'Tool damage reports', 'උපකරණ හානි වාර්තා'],
  ['admin_alerts', 'Admin notifications', 'පරිපාලක දැනුම්දීම්'],
  ['manager_alerts', 'Manager notifications', 'කළමනාකරුගේ දැනුම්දීම්'],
] as const
type Option = (typeof options)[number]
type Values = Record<Option[0], boolean> & { revision: number }
const api = '/api/workshop-access'

export default function WorkshopPreferences() {
  const { language } = useLanguage()
  const si = language === 'si'
  const [saved, setSaved] = useState<Values>()
  const [draft, setDraft] = useState<Values>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [success, done] = useState(false)
  const [reload, retry] = useState(0)
  useEffect(() => {
    const c = new AbortController()
    fetch(api + '?view=preferences', { cache: 'no-store', signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error()
        const data = await r.json()
        if (!c.signal.aborted) {
          setSaved(data)
          setDraft(data)
          setError('')
        }
      })
      .catch(() => {
        if (!c.signal.aborted) setError('load')
      })
    return () => c.abort()
  }, [reload])
  const changed = options.some(([id]) => saved?.[id] !== draft?.[id])
  async function save() {
    if (!changed || busy) return
    setBusy(true)
    setError('')
    try {
      const r = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, action: 'preferences' }),
      })
      if (!r.ok) {
        setError(r.status === 409 ? 'conflict' : 'save')
        return
      }
      const data = await r.json()
      setDraft(data)
      setSaved(data)
      done(true)
      window.dispatchEvent(new Event('workshop-reviewed'))
    } catch {
      setError('save')
    } finally {
      setBusy(false)
    }
  }
  function toggle([key, en, local]: Option) {
    if (!draft) return null
    const child = key !== 'staff_requests' && !key.endsWith('_alerts')
    return (
      <button
        key={key}
        type="button"
        role="switch"
        aria-checked={draft[key]}
        disabled={busy || (child && !draft.staff_requests)}
        onClick={() => {
          setDraft({ ...draft, [key]: !draft[key] })
          done(false)
        }}
        className="flex w-full items-center justify-between gap-3 py-3 text-left text-sm disabled:opacity-50"
      >
        <span className={child ? 'pl-3' : 'font-semibold'}>{si ? local : en}</span>
        <span
          className={
            'flex h-6 w-11 shrink-0 rounded-full p-1 ' +
            (draft[key] ? 'bg-(--brand-brown)' : 'bg-stone-400')
          }
        >
          <span
            className={
              'size-4 rounded-full bg-white transition-transform ' + (draft[key] ? 'translate-x-5' : '')
            }
          />
        </span>
      </button>
    )
  }
  return (
    <section className="rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <SlidersHorizontal size={20} className="text-(--brand-brown)" />
        {si ? 'වැඩපළ සැකසුම්' : 'Workshop Preferences'}
      </h2>
      <p className="my-2 text-sm text-stone-600">
        {si
          ? 'මෙම සැකසුම් මුළු වැඩපළටම අදාළයි. පරිපාලක හා කළමනාකරුට ඉල්ලීමක් නැතිව දත්ත ඇතුළත් කළ හැකියි.'
          : 'These settings apply across the workshop. Admins and managers can always enter work directly.'}
      </p>
      {draft ? (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="divide-y divide-stone-100">
            <h3 className="flex items-center gap-2 py-3 font-semibold">
              <ClipboardList size={17} />
              {si ? 'සේවකයන්ට යැවිය හැකි ඉල්ලීම්' : 'What staff can submit'}
            </h3>
            {options.slice(0, 6).map(toggle)}
            {!draft.staff_requests && (
              <p className="pt-2 text-sm text-stone-600">
                {si
                  ? 'නව ඉල්ලීම් නවතයි. පෙර ඉල්ලීම් සහ තේරීම් සුරැකේ.'
                  : 'New submissions are paused. Past requests and category choices are kept.'}
              </p>
            )}
          </div>
          <div>
            <h3 className="flex items-center gap-2 py-3 font-semibold">
              <Bell size={17} />
              {si ? 'පද්ධතිය තුළ දැනුම්දීම්' : 'In-app notifications'}
            </h3>
            <div className="divide-y divide-stone-100 border-t border-stone-100">
              {options.slice(6).map(toggle)}
            </div>
            <p className="rounded-lg bg-stone-50 p-3 text-sm leading-6 text-stone-600">
              {si
                ? 'සීනුව සහ ඉල්ලීම් ගණන පමණක් පාලනය කරයි. ඉල්ලීම් ලැයිස්තුව හැමවිටම බලන්න පුළුවන්.'
                : 'Controls the bell and pending badge for each role. Requests remain available in the menu.'}
            </p>
          </div>
        </div>
      ) : (
        !error && <p role="status">…</p>
      )}
      {error && (
        <div role="alert" className="my-3 text-sm text-red-800">
          {error === 'conflict'
            ? si
              ? 'වෙනත් අයෙක් සැකසුම් වෙනස් කර ඇත.'
              : 'Settings changed elsewhere.'
            : si
              ? 'සැකසුම් ලබා ගැනීමට හෝ සුරැකීමට නොහැක.'
              : 'Could not load or save workshop preferences.'}
          <button className="ml-2 underline" onClick={() => retry((n) => n + 1)}>
            {si ? 'නැවත ලබාගන්න' : 'Reload saved settings'}
          </button>
        </div>
      )}
      {draft && (
        <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-(--brand-line) pt-4 text-sm">
          {success && (
            <span role="status" className="mr-auto text-green-800">
              {si ? 'සුරකින ලදී' : 'Preferences saved'}
            </span>
          )}
          <button
            disabled={!changed || busy}
            onClick={() => {
              setDraft(saved)
              setError('')
            }}
            className="p-2 disabled:opacity-40"
          >
            {si ? 'අවලංගු කරන්න' : 'Discard changes'}
          </button>
          <button
            onClick={save}
            disabled={!changed || busy}
            className="rounded-lg bg-(--brand-brown) px-4 py-2.5 font-semibold text-white disabled:opacity-50"
          >
            {busy ? '…' : si ? 'සැකසුම් සුරකින්න' : 'Save preferences'}
          </button>
        </div>
      )}
    </section>
  )
}
