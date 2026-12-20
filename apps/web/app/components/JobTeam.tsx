'use client'

import { useEffect, useState } from 'react'
import { useLanguage } from '../i18n/language'

type Team = {
  pending: boolean
  people: { key:string; name:string; role:string }[]
  members: { id:string; key:string; duty:string }[]
}

export default function JobTeam({ jobId }: { jobId:string }) {
  const { language } = useLanguage()
  const l = (en:string, si:string) => language === 'si' ? si : en
  const duties: Record<string,string> = {
    fabrication:l('Fabrication','නිෂ්පාදනය'),
    design:l('Fabrication design','සැලසුම් නිර්මාණය'),
    management:l('Management','කළමනාකරණය'),
    installation:l('Installation','සවි කිරීම'),
    support:l('Support','සහාය')
  }
  const url = '/api/jobs/team?id=' + jobId
  const [team,setTeam] = useState<Team>()
  const [selected,setSelected] = useState<Record<string,string>>({})
  const [busy,setBusy] = useState(true)
  const [failed,setFailed] = useState(false)
  const [version,refresh] = useState(0)
  const [open,setOpen] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetch(url, {signal:controller.signal})
      .then(r => {
        if (!r.ok) throw new Error()
        return r.json()
      })
      .then(data => { if (!controller.signal.aborted) setTeam(data) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
      .finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [url,version])

  function reload() {
    setBusy(true)
    setFailed(false)
    setSelected({})
    refresh(n => n+1)
  }

  async function save(member?:string) {
    if (member && !window.confirm(l('Remove this person from this job only?', 'මෙම වැඩ කණ්ඩායමෙන් පමණක් ඉවත් කරන්නද?'))) return
    setBusy(true)
    try {
      const response = member
        ? await fetch(url + '&member=' + member, {method:'DELETE'})
        : await fetch(url, {
            method:'POST', headers:{'Content-Type':'application/json'},
            body:JSON.stringify(Object.entries(selected).map(([key,duty])=>({key,duty})))
          })
      if (!response.ok) throw new Error()
      if (!member) setOpen(false)
      reload()
    } catch {
      setBusy(false)
      setFailed(true)
    }
  }

  const available = team?.people.filter(p=>!team.members.some(m=>m.key===p.key)) ?? []
  const button = 'rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold hover:bg-gray-50 disabled:opacity-50'
  return <section className="space-y-3 rounded-xl border border-gray-200 p-4 text-sm" aria-busy={busy}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">{l('Job team','වැඩ කණ්ඩායම')} {team && !team.pending && '· '+team.members.length}</h3>
      {available.length > 0 && <button type="button" className={button} aria-expanded={open}
        onClick={()=>setOpen(!open)}>{open ? l('Close list','ලැයිස්තුව වසන්න') : l('+ Add people','+ සාමාජිකයන් එක් කරන්න')}</button>}
    </div>
    {busy && <p role="status">{l('Loading…','ලබාගනිමින්…')}</p>}
    {(failed || team?.pending) && <div role="alert" className="text-amber-700">
      {team?.pending ? l('Apply the Job Team migration to save assignments.','කණ්ඩායම සුරැකීමට Job Team SQL ක්‍රියාත්මක කරන්න.') :
        l('Could not confirm the team. Reload to check.','කණ්ඩායම තහවුරු කළ නොහැක. නැවත බලන්න.')}
      <button type="button" disabled={busy} onClick={reload} className="ml-2 underline">{l('Reload','නැවත බලන්න')}</button>
    </div>}
    {team?.members.map(m=>{
      const person = team.people.find(p=>p.key===m.key)
      return <div key={m.id} className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2">
        <span className="mr-auto wrap-anywhere">{person?.name ?? l('Inactive member','අක්‍රිය සාමාජිකයා')} · {person?.role}</span>
        <strong className="text-xs text-(--brand-brown)">{duties[m.duty]}</strong>
        <button type="button" disabled={busy || failed} className={button} onClick={()=>save(m.id)}>{l('Remove','ඉවත් කරන්න')}</button>
      </div>
    })}
    {open && <fieldset disabled={busy || failed} className="space-y-2">
      {available.map(p=><div key={p.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 p-3">
        <label className="flex min-w-0 items-center gap-2 wrap-anywhere">
          <input type="checkbox" checked={!!selected[p.key]} onChange={e=>{
            const next = {...selected}
            if (e.target.checked) next[p.key] = p.key.startsWith('worker/') ? 'fabrication' : 'management'
            else delete next[p.key]
            setSelected(next)
          }}/>
          {p.name} · {p.role}
        </label>
        {selected[p.key] && <select aria-label={p.name+' '+l('duty','වගකීම')} className="max-w-full rounded-lg border border-gray-200 bg-white p-2"
          value={selected[p.key]} onChange={e=>setSelected({...selected,[p.key]:e.target.value})}>
          {Object.entries(duties).map(([key,name])=><option key={key} value={key}>{name}</option>)}
        </select>}
      </div>)}
      <button type="button" disabled={team?.pending || !Object.keys(selected).length} onClick={()=>save()}
        className="rounded-lg bg-(--brand-brown) px-4 py-2 font-semibold text-white disabled:opacity-50">
        {l('Add to team','කණ්ඩායමට එක් කරන්න')} ({Object.keys(selected).length})
      </button>
    </fieldset>}
    <p className="text-xs text-gray-500">{l('Record attendance separately in Labour to calculate wages. Team duties do not change account permissions.',
      'වැටුප් ගණනයට Labour තුළ පැමිණීම වෙනම සටහන් කරන්න. වගකීම් තේරීමෙන් ගිණුම් අවසර වෙනස් නොවේ.')}</p>
  </section>
}
