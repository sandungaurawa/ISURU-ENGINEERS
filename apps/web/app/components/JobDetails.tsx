'use client'

import JobDrawing from './JobDrawing'
import JobText from './JobText'
import { formatLength } from '@/lib/length'
import { useEffect, useRef, useState } from 'react'
import type { JobDetailsData } from '../api/jobs/details/route'
import type { Job } from './JobsManagement'
import { useLanguage } from '../i18n/language'
import JobTeam from './JobTeam'

const money = (n: number) => 'LKR ' + n.toLocaleString('en-GB', {minimumFractionDigits:2, maximumFractionDigits:2})
const date = (value: string) => new Date(value).toLocaleDateString('en-GB', {
  timeZone:'Asia/Colombo', day:'2-digit', month:'short', year:'numeric'
})

// Supabase's untyped client infers arrays even for many-to-one joins.
function one<T>(value: T | T[]) {
  return Array.isArray(value) ? value[0] : value
}

export default function JobDetails({job, close,drawingFirst}: {drawingFirst:boolean;job: Job; close: () => void}) {
  const { language, t } = useLanguage()
  const l = (en: string, si: string) => language === 'si' ? si : en
  const dialog = useRef<HTMLDialogElement>(null)
  const [data, setData] = useState<JobDetailsData>()
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)
  const [page,setPage]=useState(drawingFirst?1:0)
  const pages=[l('Overview','සාරාංශය'),l('Drawing & measurements','සැලැස්ම සහ මිනුම්'),l('Materials','ද්‍රව්‍ය'),l('Labour & tools','ශ්‍රමය සහ මෙවලම්'),l('Financials','මූල්‍ය'),l('Activity history','ඉතිහාසය')]
  const [filter, setFilter] = useState(0)

  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/jobs/details?id=' + job.id, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error()
        return response.json()
      })
      .then(result => { if (!controller.signal.aborted) setData(result) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [job.id, version])

  const tabs = [l('All activity','සියලු සටහන්'), l('Quotation','මිල ගණන්'), l('Materials','ද්‍රව්‍ය'),
    l('Cutting','කැපීම්'), l('Labour','වැටුප්'), l('Expenses','වියදම්'), l('Billing & payments','බිල් සහ ගෙවීම්')]
  const events: {group:number; when:string; title:string; detail:string; amount?:number}[] = []
  function add(group:number, when:string, title:string, detail:string, amount?:number) {
    events.push({group,when,title,detail,amount})
  }
  if (data) {
    for (const q of data.quotes) add(1,q.created_at,q.quotation_number + ' · ' + q.status,
      q.quotation_items.map(i => i.description + ' × ' + i.quantity + ' ' + i.unit + ' · ' + money(i.line_total)).join('\n'),q.total_amount)
    for (const r of data.reservations) add(2,r.created_at,r.reservation_code,r.status)
    for (const s of data.stock) add(2,s.transaction_date,s.transaction_type + ' · ' + s.transaction_code,
      s.inventory_transaction_items.map(i => one(i.products)?.name + ' × ' + i.quantity + ' ' + one(i.products)?.unit).join('\n'))
    for (const u of data.usage) for (const i of u.material_usage_items) add(2,u.usage_date,u.usage_code,
      one(i.products)?.name + ' × ' + i.quantity + ' ' + one(i.products)?.unit,i.total_cost)
    for (const c of data.cuts) {
      const lines = c.inventory_cut_details.slice().sort((a,b) => a.sequence_number-b.sequence_number)
      add(3,c.created_at,c.source_length + ' ' + c.length_unit + ' → ' + lines.map(i=>i.cut_length).join(' + ') + ' ' + c.length_unit,
        l('Offcut','ඉතිරිය') + ' · ' + formatLength(c.remaining_length,c.length_unit),lines.reduce((s,i)=>s+Number(i.line_cost),0))
    }
    for (const w of data.work) add(4,w.work_date,one(w.workshop_workers)?.full_name,
      w.paid_days + ' × ' + money(w.daily_rate),w.paid_days*w.daily_rate)
    for (const e of data.expenses) add(5,e.expense_date,e.description,e.expense_number + ' · ' + e.category + ' · ' + e.payment_status + ' · ' + l('Paid','ගෙවූ') + ' ' + money(e.paid_amount),e.amount)
    for (const i of data.invoices) {
      add(6,i.invoice_date,i.invoice_number,i.status + ' · ' + l('Paid','ගෙවූ') + ' ' + money(i.paid_amount),i.total_amount)
      for (const p of i.invoice_payments) add(6,p.payment_date,p.payment_method.replaceAll('_',' '),[i.invoice_number,p.reference_number].filter(Boolean).join(' · '),p.amount)
    }
    for (const a of data.advances) add(6,a.payment_date,l('Advance','අත්තිකාරම') + ' #' + a.receipt_no,
      a.payment_method + ' · ' + l('Applied','හිලව් කළ') + ' ' + money(a.applied),a.amount)
  }
  const rows = events.filter(e=>page===2?[2,3].includes(e.group):page===3?e.group===4:page===4?[1,5,6].includes(e.group):!filter || e.group===filter).sort((a,b)=>Date.parse(b.when)-Date.parse(a.when))

  return <dialog ref={dialog} aria-labelledby="job-heading" onCancel={close}
    className="m-auto w-[96vw] max-w-5xl rounded-2xl bg-white text-gray-900 shadow-xl backdrop:bg-black/60">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-gray-200 bg-white p-4 sm:px-7">
      <div className="min-w-0 wrap-anywhere">
        <p className="text-xs font-semibold text-(--brand-brown)">{job.job_code} · {job.status.replaceAll('_',' ')}</p>
        <h2 id="job-heading" className="my-1 text-xl font-bold">{job.title}</h2>
        <p className="text-sm text-gray-500">{job.customer_name} · {job.job_type_name}</p>
      </div>
      <button type="button" className="rounded-lg border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50" onClick={close}>{t('Close')} ×</button>
    </header>
    <section className="space-y-5 p-4 sm:p-7">
      <nav className="flex flex-wrap gap-1 rounded-xl border border-(--brand-line) p-1">{pages.map((name,i)=><button type="button" key={i} aria-pressed={page===i} className={"cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold "+(page===i?"bg-(--brand-brown) text-white":"hover:bg-stone-100")} onClick={()=>setPage(i)}>{name}</button>)}</nav>
      {page===1&&<JobDrawing job={job}/>}
      {page===0&&<><div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span>{l('Estimate','ඇස්තමේන්තුව')} · {money(Number(job.estimated_amount))}</span>
        {job.start_date && <span>{l('Start','ආරම්භය')} · {date(job.start_date)}</span>}
        {job.due_date && <span>{l('Due','නියමිත දිනය')} · {date(job.due_date)}</span>}
        {job.completed_at && <span>{l('Completed','අවසන් කළ දිනය')} · {date(job.completed_at)}</span>}
      </div>
      <JobText description={job.description} notes={job.notes} />
      </>}
      {page===3&&<><JobTeam jobId={job.id} /><p className="text-sm text-stone-600">{l("Tool issues are tracked separately under Tool Management → Tool history.","මෙවලම් නිකුත් කිරීම් Tool Management → Tool history තුළ බලන්න.")}</p></>}
      {page!==1&&(failed ? <button type="button" role="alert" onClick={()=>{setFailed(false);setVersion(v=>v+1)}}>{l('Could not load history. Retry','විස්තර ලබාගත නොහැක. නැවත උත්සාහ කරන්න')}</button>
        : !data ? <p role="status">{l('Loading job history…','විස්තර ලබාගනිමින්…')}</p> : <>
        {(page===0||page===4)&&<><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[[l('Invoiced','බිල් කළ මුදල'),data.revenue],[l('Paid on invoices','බිල්වලට ගෙවූ මුදල'),data.paid],
            [l('Balance due','ගෙවිය යුතු මුදල'),data.revenue-data.paid],[l('Estimated profit','ඇස්තමේන්තුගත ලාභය'),data.profit]
          ].map(([label,amount])=><div key={label} className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <p className="text-xs text-gray-600">{label}</p>
            <p className={'mt-2 font-bold tabular-nums ' + (Number(amount)<0?'text-red-600':'')}>{amount===null?'—':money(Number(amount))}</p>
          </div>)}
        </div>
        <div className="rounded-xl border border-gray-200 p-4 text-sm">
          {data.estimatedCost!=null && <div className="rounded-lg bg-stone-50 p-3 text-sm"><p>{l('Quotation cost estimate','ඇස්තමේන්තු කළ වියදම')} · {money(data.estimatedCost)}</p><p>{l('Recorded cost minus estimate','සටහන් කළ වියදම හා ඇස්තමේන්තුව අතර වෙනස')} · {money(data.cost-data.estimatedCost)}</p></div>}
          <div className="flex justify-between gap-2 font-semibold"><span>{l('Recorded job costs','සටහන් කළ වැඩ වියදම')}</span>{money(data.cost)}</div>
          <div className="my-3 grid grid-cols-2 gap-3 border-t border-gray-200 pt-3 sm:grid-cols-4">
            {[data.materials,data.cutting,data.labour,data.other].map((n,i)=><div key={i}><p className="text-xs text-gray-500">{tabs[i+2]}</p>{money(n)}</div>)}
          </div>
          <p className="text-xs text-gray-500">{l('Issued invoices less material usage, cut portions, attendance wages and linked expenses. Excludes unassigned overhead. Check expenses for duplicate material or wage costs.',
            'නිකුත් කළ බිල්වලින් භාවිත කළ ද්‍රව්‍ය, කැපූ කොටස්, පැමිණීම් අනුව වැටුප් සහ සම්බන්ධ වියදම් අඩු කර ඇත. පොදු වියදම් ඇතුළත් නැහැ. ද්‍රව්‍ය හෝ වැටුප් නැවත වියදම් ලෙස සටහන් කර ඇත්ද බලන්න.')}</p>
        </div>
        {data.credit===null ? <p className="text-sm text-amber-700">{l('Customer advance records unavailable','පාරිභෝගික අත්තිකාරම් සටහන් ලබාගත නොහැක')}</p> :
          <p className="text-sm">{l('Unapplied advance','හිලව් නොකළ අත්තිකාරම්')} · {money(data.credit)}</p>}
        </>}
        {page===5&&<div className="flex flex-wrap gap-2">{tabs.map((tab,i)=><button type="button" key={tab} aria-pressed={filter===i}
          className={'rounded-lg border px-3 py-2 text-xs font-semibold '+(filter===i?'border-transparent bg-(--brand-brown) text-white':'border-gray-200 hover:bg-gray-50')}
          onClick={()=>setFilter(i)}>{tab}</button>)}</div>}
        {page!==0&&<ul className="divide-y divide-gray-100">
          {rows.map((e,i)=><li key={i} className="grid gap-1 py-3 text-sm sm:grid-cols-[8rem_1fr_auto]">
            <p className="text-xs text-gray-500">{date(e.when)}<br/>{tabs[e.group]}</p>
            <div className="wrap-anywhere"><strong>{e.title}</strong><p className="whitespace-pre-line text-gray-600">{e.detail}</p></div>
            {e.amount!=null && <span className="font-medium tabular-nums">{money(e.amount)}</span>}
          </li>)}
          {!rows.length && <li className="py-4 text-sm text-gray-500">{l('No entries yet','තවම සටහන් නැහැ')}</li>}
        </ul>}
      </>)}
    </section>
  </dialog>
}
