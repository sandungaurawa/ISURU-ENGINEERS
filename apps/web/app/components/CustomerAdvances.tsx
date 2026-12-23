'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { PaymentFields, type PaymentDetails, type BankSummary } from './BankAccounts'
import { useLanguage } from '../i18n/language'
import PrintLetterhead from './PrintLetterhead'

type Job = {
  id: string; job_code: string; title: string; customer_id: string
  estimated_amount: number; status: string; customers: { name: string }
}
type Advance = PaymentDetails & {
  id: string; receipt_no: number; amount: number; applied: number; payment_date: string
  reference_number: string | null; notes: string | null; bank: BankSummary | null
  customers: { name: string }
}
type Details = { job: Job; advances: Advance[]; issued: boolean }
const money = (value: number) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' }).format(value)
const day = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Colombo' })
const input = 'mt-1 block w-full rounded-lg border border-gray-300 bg-white p-2.5 text-sm'
const available = (data: Details) => data.advances.reduce((sum, a) => sum + Number(a.amount) - Number(a.applied), 0)

function useCredit(jobId: string, version = 0) {
  const [data, setData] = useState<Details>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!jobId) return
    const controller = new AbortController()
    fetch('/api/customer-advances?job_id=' + jobId, { signal: controller.signal })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error)
        if (result?.job?.id !== jobId || !Array.isArray(result.advances)) throw new Error('Unable to load advances.')
        if (!controller.signal.aborted) {
          setData(result)
          setError('')
        }
      }).catch(err => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [jobId, version])
  return { data: data?.job.id === jobId ? data : undefined, error }
}

export function AdvancePreview({ jobId, total }: { jobId: string; total: number }) {
  const { t } = useLanguage()
  const { data, error } = useCredit(jobId)
  if (error) return <p className="text-sm text-amber-800">{t(error)}</p>
  if (!data || !available(data)) return null
  const credit = available(data)
  return <div className="rounded-lg bg-(--brand-sand) p-3 text-sm">
    <p>{t('Available advance')} · {money(credit)}</p>
    <p>{t('Applied on issue')} · {money(Math.min(total, credit))}</p>
    <strong>{t('Balance due')} · {money(Math.max(0, total - credit))}</strong>
  </div>
}

function JobPicker({ choose }: { choose: (id: string) => void }) {
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const [jobs, setJobs] = useState<Job[]>([])
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/jobs?for=invoice&search=' + encodeURIComponent(query), { signal: controller.signal })
        if (!response.ok) throw new Error()
        const result = await response.json()
        if (!controller.signal.aborted) {
          setJobs(result.jobs)
          setError(false)
        }
      } catch { if (!controller.signal.aborted) setError(true) }
    }, 200)
    return () => { clearTimeout(timer); controller.abort() }
  }, [query])
  return <>
    <input className={input} type="search" placeholder={t('Search job code or title')} value={query}
      onChange={event => setQuery(event.target.value)} />
    {error ? <p role="alert">{t('Unable to load workshop jobs.')}</p> :
      <select className={input} value="" onChange={event => choose(event.target.value)}>
        <option value="">{t('Select job')}</option>
        {jobs.map(job => <option key={job.id} value={job.id}>{job.job_code} · {job.title}</option>)}
      </select>}
  </>
}

function AdvanceForm({ jobId, setBusy, busy, print }: {
  jobId: string; setBusy: (value: boolean) => void; busy: boolean
  print: (job: Job, item: Advance) => void
}) {
  const { t } = useLanguage()
  const [version, setVersion] = useState(0)
  const { data, error } = useCredit(jobId, version)
  const [method, setMethod] = useState<PaymentDetails>({ payment_method: 'CASH' })
  const [amount, setAmount] = useState('')
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState('')
  const request = useRef('')
  if (error) return <p role="alert" className="text-red-700">{t(error)}</p>
  if (!data) return <p>{t('Loading...')}</p>
  const { job, advances, issued } = data
  const remaining = Number(job.estimated_amount) - available(data)
  const max = Number(job.estimated_amount) > 0 ? Math.max(0, remaining) : undefined
  const refreshing = !!saved && !advances.some(a => a.id === saved)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || refreshing) return
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form))
    request.current ||= crypto.randomUUID()
    setBusy(true)
    setProblem('')
    try {
      const response = await fetch('/api/customer-advances', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, ...method, amount: Number(amount), job_id: job.id,
          customer_id: job.customer_id, request_id: request.current }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      request.current = ''
      form.reset()
      setAmount('')
      setMethod({ payment_method: 'CASH' })
      setSaved(result.id)
      setVersion(v => v + 1)
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Check advance details.')
    } finally { setBusy(false) }
  }

  return <>
    <div className="rounded-lg bg-(--brand-sand) p-4">
      <strong>{job.job_code} · {job.title}</strong>
      <p>{job.customers.name}</p>
      <p className="mt-2">{t('Estimated amount (LKR)')} · {money(job.estimated_amount)}</p>
      <p>{t('Available advance')} · {money(available(data))}</p>
    </div>
    {saved && <p role="status" className="text-green-800">{t('Advance saved.')}</p>}
    {issued ? <p>{t('Invoice already issued. Use Record payment.')}</p>
      : job.status !== 'CANCELLED' && max !== 0 && (
      <form onSubmit={save}>
        <fieldset disabled={busy || refreshing} className="grid gap-3 sm:grid-cols-2">
          <label>{t('Payment amount (LKR) *')}
            <input className={input} required type="number" value={amount} onChange={event => setAmount(event.target.value)}
              min="0.01" step="0.01" max={max?.toFixed(2)} />
          </label>
          <label>{t('Advance date *')}<input name="payment_date" required type="date" className={input} max={day()} defaultValue={day()} /></label>
          <PaymentFields value={method} change={setMethod} />
          <label>{t('Reference number')}<input name="reference_number" maxLength={100} className={input} /></label>
          <label className="sm:col-span-2">{t('Notes')}<input name="notes" maxLength={1000} className={input} /></label>
          {max !== undefined && <p className="self-center">{t('Estimated balance')} · {money(max - Number(amount))}</p>}
          <button className="rounded-lg bg-(--brand-brown) p-3 font-semibold text-white">{t(busy ? 'Saving...' : 'Save advance')}</button>
        </fieldset>
      </form>)}
    {problem && <p role="alert" className="text-red-700">{t(problem)}</p>}
    {!!advances.length && <h3 className="font-bold">{t('Payment history')}</h3>}
    {advances.map(a => <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <div>
        <strong>ADV-{a.receipt_no} · {money(a.amount)}</strong>
        <p>{a.payment_date} · {t(a.payment_method)} {a.bank && a.bank.bank_name + ' •••• ' + a.bank.last_four}</p>
        {Number(a.applied) > 0 && <p>{t('Applied on issue')} · {money(a.applied)}</p>}
        {a.reference_number && <p>{a.reference_number}</p>}
        {a.notes && <p className="break-all">{a.notes}</p>}
      </div>
      <button disabled={busy} className="font-semibold text-(--brand-brown) underline" onClick={() => print(job, a)}>{t('Print receipt')}</button>
    </div>)}
  </>
}

export default function CustomerAdvances({ initialJob, close }: { initialJob?: string; close: () => void }) {
  const { t } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const [jobId, setJobId] = useState(initialJob ?? '')
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState<{ job: Job; item: Advance }>()
  const [problem, setProblem] = useState('')
  useEffect(() => {
    dialog.current?.showModal()
    const done = () => setReceipt(undefined)
    window.addEventListener('afterprint', done)
    return () => window.removeEventListener('afterprint', done)
  }, [])
  return <>
    <dialog ref={dialog} onCancel={event => busy ? event.preventDefault() : close()}
      aria-labelledby="advance-title" className="m-auto max-h-[90dvh] w-[94vw] max-w-xl space-y-4 rounded-xl bg-white p-5 text-sm backdrop:bg-black/50">
      <div className="flex justify-between gap-2">
        <h2 id="advance-title" className="text-xl font-bold">{t('Customer advances')}</h2>
        <button disabled={busy} onClick={close}>{t('Close')}</button>
      </div>
      {!jobId ? <JobPicker choose={setJobId} /> :
        <AdvanceForm key={jobId} jobId={jobId} busy={busy} setBusy={setBusy}
          print={(job, item) => { setProblem(''); setReceipt({ job, item }) }} />}
      {problem && <p role="alert">{t(problem)}</p>}
    </dialog>
    {receipt && <article id="advance-print-sheet" className="hidden">
      <PrintLetterhead onError={() => { setReceipt(undefined); setProblem('Letterhead could not load. Please retry printing.') }} />
      <h2 className="my-6 text-xl font-bold">{t('Advance receipt')} · ADV-{receipt.item.receipt_no}</h2>
      <p>{receipt.item.payment_date} · {receipt.job.job_code} · {receipt.job.title}</p>
      <p className="my-4">{t('Customer')} · {receipt.item.customers.name}</p>
      <p>{t(receipt.item.payment_method)} {receipt.item.bank && receipt.item.bank.bank_name + ' •••• ' + receipt.item.bank.last_four}</p>
      {receipt.item.reference_number && <p>{t('Reference number')} · {receipt.item.reference_number}</p>}
      <p className="mt-4 border-y py-4 text-lg font-bold">{t('Advance paid')} · {money(receipt.item.amount)}</p>
      <p className="mt-20 ml-auto w-56 border-t pt-2 text-center">ISURU ENGINEERS</p>
    </article>}
  </>
}
