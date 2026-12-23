'use client'
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { prepareSketch } from './QuotationSketch'
import { useLanguage } from '../i18n/language'

type Job = { id: string; title: string; job_code: string; due_date: string | null }
type Sheet = {
  manage: boolean
  setup: boolean
  quote?: string
  versions: { revision: number; approved_at: string | null }[]
  revision: number
  current: number
  image: string
  measurements: string
  specifications: string
  instructions: string
}
const btn =
  'inline-flex items-center justify-center cursor-pointer rounded-lg border border-(--brand-line) bg-white px-3 py-2 text-sm font-semibold text-(--brand-brown) hover:bg-stone-100 disabled:opacity-50'
const primary =
  'cursor-pointer rounded-lg bg-(--brand-brown) px-4 py-2 text-sm font-semibold text-white disabled:opacity-50'

function printSheet(job: Job, d: Sheet) {
  const w = window.open('', '_blank')
  if (!w) return false
  w.opener = null
  const doc = w.document
  doc.title = job.job_code + ' Workshop drawing'
  doc.body.style.cssText = 'font:14px/1.4 Arial,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere'
  function line(tag: string, value: string) {
    const el = doc.createElement(tag)
    el.textContent = value
    doc.body.append(el)
  }
  line('strong', 'ISURU ENGINEERS   /   WORKSHOP DRAWING')
  line('h2', job.job_code + ' · ' + job.title)
  line(
    'p',
    'Due ' +
      (job.due_date || '—') +
      '   ·   ' +
      (d.revision ? 'Revision ' + d.revision : 'Quotation drawing') +
      '   ' +
      (d.quote || ''),
  )
  const img = doc.createElement('img')
  img.style.cssText = 'width:100%;max-height:52vh;object-fit:contain'
  doc.body.append(img)
  for (const [label, value] of [
    ['Measurements', d.measurements],
    ['Material specifications', d.specifications],
    ['Fabrication instructions', d.instructions],
  ]) {
    if (value) {
      line('strong', label)
      line('p', value)
    }
  }
  img.onload = () => w.print()
  img.onerror = () => line('p', 'Drawing failed to load. Please retry.')
  img.src = d.image
  return true
}

export function StaffDrawing({ job,label,onDismiss }: { job: Job;label?:string;onDismiss?:()=>void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const { language, t } = useLanguage()
  return (
    <>
      <button
        className={btn}
        type="button"
        onClick={() => {
          setOpen(true)
          dialog.current?.showModal()
        }}
      >
        {label??(language === 'si' ? 'සැලැස්ම බලන්න' : 'View drawing')}
      </button>
      <dialog
        ref={dialog}
        onClose={() => {setOpen(false);onDismiss?.()}}
        className="m-auto w-[95vw] max-w-4xl rounded-xl bg-white p-4 backdrop:bg-black/60"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <strong>
            {job.job_code} · {job.title}
          </strong>
          <button className={btn} onClick={() => dialog.current?.close()}>
            {t('Close')}
          </button>
        </div>
        {open && <JobDrawing job={job} />}
      </dialog>
    </>
  )
}

export default function JobDrawing({ job }: { job: Job }) {
  const { language } = useLanguage()
  const l = (a: string, b: string) => (language === 'si' ? b : a)
  const [request, load] = useState<{ rev?: number }>({})
  const [sheet, setSheet] = useState<Sheet>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const c = new AbortController()
    fetch(
      '/api/jobs/drawings?job=' + job.id + (request.rev === undefined ? '' : '&revision=' + request.rev),
      { signal: c.signal, cache: 'no-store' },
    )
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json()
      })
      .then((d) => {
        if (!c.signal.aborted) setSheet(d)
      })
      .catch(() => {
        if (!c.signal.aborted) setError(true)
      })
    return () => c.abort()
  }, [job.id, request])
  function select(rev?: number) {
    setSheet(undefined)
    setError(false)
    load({ rev })
  }
  if (error)
    return (
      <button className={btn} onClick={() => select()}>
        {l('Drawing unavailable · Retry', 'සැලැස්ම ලබාගත නොහැක · නැවත බලන්න')}
      </button>
    )
  if (!sheet) return <p role="status">{l('Loading drawing…', 'සැලැස්ම ලබාගනිමින්…')}</p>
  return <Viewer job={job} d={sheet} select={select} />
}

function Viewer({ job, d, select }: { job: Job; d: Sheet; select: (r?: number) => void }) {
  const { language } = useLanguage()
  const l = (a: string, b: string) => (language === 'si' ? b : a)
  const [zoom, setZoom] = useState(1)
  const full = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const latest = d.versions[0]?.revision ?? 0
  const current = d.revision === d.current
  const pending = latest > d.current
  const fields = [
    ['measurements', l('Measurements · ft & in', 'මිනුම් · අඩි සහ අඟල්')],
    ['specifications', l('Material specifications', 'ද්‍රව්‍ය විස්තර')],
    ['instructions', l('Fabrication instructions', 'නිෂ්පාදන උපදෙස්')],
  ] as const
  async function save(form?: FormData) {
    setBusy(true)
    setMessage('')
    try {
      const file = form?.get('file')
      const image = file instanceof File && file.size ? (await prepareSketch(file)).image : d.image
      const body = form
        ? { image, ...Object.fromEntries(fields.map(([key]) => [key, form.get(key)])) }
        : { approve: true }
      const r = await fetch('/api/jobs/drawings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, job: job.id, revision: latest }),
      })
      if (!r.ok)
        throw Error(
          r.status === 409
            ? l('Revision changed. Reload and review.', 'සංස්කරණය වෙනස් වී ඇත. නැවත බලන්න.')
            : l('Could not save drawing.', 'සුරැකීමට නොහැක.'),
        )
      select((await r.json()).revision)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Error')
    } finally {
      setBusy(false)
    }
  }
  function preview(expanded: boolean) {
    return (
      <>
        <div className="flex flex-wrap items-center gap-2 py-2">
          <button
            className={btn}
            aria-label="Zoom out"
            disabled={zoom <= 1}
            onClick={() => setZoom(zoom - 0.5)}
          >
            −
          </button>
          <button className={btn} onClick={() => setZoom(1)}>
            {zoom * 100}%
          </button>
          <button
            className={btn}
            aria-label="Zoom in"
            disabled={zoom >= 5}
            onClick={() => setZoom(zoom + 0.5)}
          >
            +
          </button>
          <button
            className={btn}
            onClick={() => (expanded ? full.current?.close() : full.current?.showModal())}
          >
            {expanded ? l('Close', 'වසන්න') : l('Full screen', 'විශාල කර බලන්න')}
          </button>
          <a className={btn} download={job.job_code + '-R' + d.revision + '.jpg'} href={d.image}>
            {l('Download', 'බාගන්න')}
          </a>
          {current && (
            <button
              className={primary}
              onClick={() => {
                if (!printSheet(job, d)) setMessage(l('Allow pop-ups to print', 'මුද්‍රණයට pop-ups ඉඩ දෙන්න'))
              }}
            >
              {l('Print workshop sheet', 'වැඩපත මුද්‍රණය')}
            </button>
          )}
        </div>
        <div
          className="overflow-auto rounded-xl border border-(--brand-line) bg-stone-50"
          style={{ maxHeight: expanded ? '80dvh' : '52dvh' }}
        >
          <div style={{ width: zoom * 100 + '%' }}>
            <Image
              unoptimized
              src={d.image}
              alt={job.title}
              width={1600}
              height={1200}
              style={{
                width: '100%',
                height: 'auto',
                maxHeight: zoom * (expanded ? 78 : 50) + 'dvh',
                objectFit: 'contain',
              }}
            />
          </div>
        </div>
      </>
    )
  }
  return (
    <section className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <strong>
          {d.quote || l('Direct job', 'සෘජු වැඩය')} ·{' '}
          {d.revision ? 'R' + d.revision : l('Original', 'මුල් පිටපත')}
        </strong>
        {d.manage && latest > 0 && (
          <select
            className={btn}
            disabled={busy}
            aria-label="Drawing revision"
            value={d.revision}
            onChange={(e) => select(Number(e.target.value))}
          >
            {d.versions.map((v) => (
              <option key={v.revision} value={v.revision}>
                R{v.revision} ·{' '}
                {v.revision === d.current
                  ? l('Current', 'දැනට භාවිතයේ')
                  : v.revision === latest
                    ? l('Awaiting approval', 'අනුමැතියට')
                    : l('History', 'පෙර පිටපත')}
              </option>
            ))}
            {d.quote && <option value={0}>{l('Quotation original', 'මුල් මිල ගණන')}</option>}
          </select>
        )}
      </div>
      {d.manage && pending && d.revision !== latest && (
        <button className={btn} onClick={() => select(latest)}>
          {l('Review pending drawing', 'නව සැලැස්ම බලන්න')} · R{latest}
        </button>
      )}
      {!current && (
        <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
          {l('Not in use · Do not fabricate from this copy.', 'භාවිතයේ නැත · මෙම පිටපතෙන් නිෂ්පාදනය නොකරන්න.')}
        </p>
      )}
      {d.image ? (
        <>
          {preview(false)}
          <dialog className="m-auto h-dvh max-h-dvh w-screen max-w-full bg-white p-3" ref={full} onCancel={e=>e.stopPropagation()} onClose={e=>e.stopPropagation()}>
            {preview(true)}
          </dialog>
        </>
      ) : (
        <p className="rounded-xl bg-stone-50 p-5">
          {l('No approved drawing yet.', 'අනුමත සැලැස්මක් තවම නැත.')}
        </p>
      )}
      {fields.map(
        ([key, label]) =>
          d[key] && (
            <div key={key} className="rounded-lg bg-stone-50 p-3">
              <strong>{label}</strong>
              <p className="whitespace-pre-wrap wrap-anywhere">{d[key]}</p>
            </div>
          ),
      )}
      {d.manage && (
        <>
          <p className="text-xs text-stone-600">
            {l(
              'Check dimensions and remove any prices or private details from images and text before sharing.',
              'මිනුම් පරීක්ෂා කර රූපයේ හා සටහන්වල මිල සහ පුද්ගලික තොරතුරු ඉවත් කරන්න.',
            )}
          </p>
          {d.setup ? (
            <p>Run the job drawings migration to enable revisions.</p>
          ) : (
            <>
              {pending && latest === d.revision && (
                <button
                  disabled={busy}
                  className={primary}
                  onClick={() => {
                    if (confirm(l('Release this drawing to workshop staff?', 'මෙය සේවකයන්ට නිකුත් කරන්නද?')))
                      void save()
                  }}
                >
                  {l('Approve for workshop', 'අනුමත කරන්න')}
                </button>
              )}
              <details className="rounded-xl border border-(--brand-line) p-4">
                <summary className="cursor-pointer font-semibold text-(--brand-brown)">
                  {d.image ? l('Create revision', 'නව සංස්කරණයක්') : l('Upload drawing', 'සැලැස්ම එක් කරන්න')}
                </summary>
                <form
                  className="mt-4 grid gap-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void save(new FormData(e.currentTarget))
                  }}
                >
                  <label>
                    {l('Drawing · JPG, PNG, WebP up to 10 MB', 'සැලැස්ම · JPG, PNG, WebP උපරිම 10 MB')}{' '}
                    {d.image && l('· Leave blank to reuse this image', '· මෙම රූපය භාවිතයට හිස්ව තබන්න')}
                    <input
                      name="file"
                      type="file"
                      required={!d.image}
                      accept="image/jpeg,image/png,image/webp"
                      className="block w-full py-2"
                    />
                  </label>
                  {fields.map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <textarea
                        className="block w-full rounded-lg border border-(--brand-line) p-2"
                        name={key}
                        defaultValue={d[key]}
                        maxLength={key === 'measurements' ? 500 : 1500}
                      />
                    </label>
                  ))}
                  <button className={primary} disabled={busy}>
                    {l('Save for review', 'පරීක්ෂාව සඳහා සුරකින්න')} · R{latest + 1}
                  </button>
                </form>
              </details>
            </>
          )}
        </>
      )}
      {message && <p role="alert">{message}</p>}
    </section>
  )
}
