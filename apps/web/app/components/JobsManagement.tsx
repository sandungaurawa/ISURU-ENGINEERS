'use client'

import { ArrowRight, CalendarDays, Banknote, Pencil, Plus, Wallet, X } from 'lucide-react'
import RegisterHeader from './RegisterHeader'
import CustomerAdvances from './CustomerAdvances'
import JobText from './JobText'
import JobDetails from './JobDetails'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/language'

type JobStatus =
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'ON_HOLD'
  | 'COMPLETED'
  | 'CANCELLED'

export type Job = {
  id: string
  job_code: string
  title: string
  customer_id: string
  customer_name: string
  customer_code: string | null
  job_type_id: string
  job_type_name: string
  description: string | null
  status: JobStatus
  start_date: string | null
  due_date: string | null
  completed_at: string | null
  estimated_amount: number
  notes: string | null
  created_at: string
  updated_at: string
}

type JobForm = {
  title: string
  customer_id: string
  job_type_id: string
  description: string
  status: JobStatus
  start_date: string
  due_date: string
  estimated_amount: string
  notes: string
}

type CustomerOption = {
  id: string
  name: string
  customer_code: string | null
}

type JobTypeOption = {
  id: string
  name: string
}

const jobStatuses: JobStatus[] = [
  'PLANNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'COMPLETED',
  'CANCELLED',
]
const statusLabels: Record<JobStatus, string> = {
  PLANNED: 'Planned',
  IN_PROGRESS: 'In progress',
  ON_HOLD: 'On hold',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}
const statusStyles: Record<JobStatus, string> = {
  PLANNED: 'bg-blue-50 text-blue-700',
  IN_PROGRESS: 'bg-indigo-50 text-indigo-700',
  ON_HOLD: 'bg-amber-50 text-amber-800',
  COMPLETED: 'bg-green-50 text-green-700',
  CANCELLED: 'bg-gray-100 text-gray-600',
}
const emptyForm: JobForm = {
  title: '',
  customer_id: '',
  job_type_id: '',
  description: '',
  status: 'PLANNED',
  start_date: '',
  due_date: '',
  estimated_amount: '0',
  notes: '',
}
const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-blue-100'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'
const pageSize = 50

function formatLkr(value: number) {
  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)
}

export default function JobsManagement({
  userRole,
  shortcut,
  initialSearch = '',
}: {
  userRole: string
  shortcut?: string
  initialSearch?: string
}) {
  const { t, language } = useLanguage()
  const si = language === 'si'
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Colombo' })
  const dateLabel = new Intl.DateTimeFormat(si ? 'si-LK' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo',
  })
  const [advanceJob, setAdvanceJob] = useState<string | null>(null)
  const [drawingFirst,setDrawingFirst]=useState(false)
  const [selected, setSelected] = useState<Job | null>(null)
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [jobs, setJobs] = useState<Job[]>([])
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [jobTypes, setJobTypes] = useState<JobTypeOption[]>([])
  const [search, setSearch] = useState(initialSearch)
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [lookupsLoading, setLookupsLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [modalOpen, setModalOpen] = useState(shortcut==='new')
  const [editingJob, setEditingJob] = useState<Job | null>(null)
  const [form, setForm] = useState<JobForm>(emptyForm)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadLookups = useCallback(async () => {
    setLookupsLoading(true)
    try {
      const [customersResponse, typesResponse] = await Promise.all([
        fetch('/api/customers'),
        fetch('/api/job-types'),
      ])
      const [customersResult, typesResult] = await Promise.all([
        customersResponse.json(),
        typesResponse.json(),
      ])

      if (!customersResponse.ok) {
        throw new Error(customersResult.error || 'Failed to load customers.')
      }
      if (!typesResponse.ok) {
        throw new Error(typesResult.error || 'Failed to load job types.')
      }

      setCustomers(customersResult.customers ?? [])
      setJobTypes(typesResult.job_types ?? [])
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load customers and job types.'
      )
    } finally {
      setLookupsLoading(false)
    }
  }, [])

  const loadJobs = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const params = new URLSearchParams({ page: String(page) })
      if (search.trim()) params.set('search', search.trim())
      if (statusFilter) params.set('status', statusFilter)

      const response = await fetch(`/api/jobs?${params.toString()}`)
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to load jobs.')
      }

      setJobs(result.jobs ?? [])
      setTotal(Number(result.total) || 0)
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load workshop jobs.'
      )
    } finally {
      setLoading(false)
    }
  }, [page, search, statusFilter])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLookups()
    }, 0)

    return () => clearTimeout(timer)
  }, [loadLookups])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadJobs()
    }, 200)

    return () => clearTimeout(timer)
  }, [loadJobs])

  function openAddModal() {
    setEditingJob(null)
    setForm(emptyForm)
    setError('')
    setModalOpen(true)
  }

  function openEditModal(job: Job) {
    setEditingJob(job)
    setForm({
      title: job.title,
      customer_id: job.customer_id,
      job_type_id: job.job_type_id,
      description: job.description ?? '',
      status: job.status,
      start_date: job.start_date ?? '',
      due_date: job.due_date ?? '',
      estimated_amount: String(job.estimated_amount ?? 0),
      notes: job.notes ?? '',
    })
    setError('')
    setModalOpen(true)
  }

  function updateField<K extends keyof JobForm>(field: K, value: JobForm[K]) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (form.title.trim().length < 2) {
      setError('Job title must contain at least 2 characters.')
      return
    }
    if (form.start_date && form.due_date && form.due_date < form.start_date) {
      setError('Due date cannot be earlier than the start date.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const editing = editingJob !== null
      const payload = {
        title: form.title.trim(),
        customer_id: form.customer_id,
        job_type_id: form.job_type_id,
        description: form.description.trim() || null,
        status: form.status,
        start_date: form.start_date || null,
        due_date: form.due_date || null,
        estimated_amount: Number(form.estimated_amount),
        notes: form.notes.trim() || null,
      }
      const response = await fetch('/api/jobs', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editing ? { id: editingJob.id, ...payload } : payload
        ),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to save job.')
      }

      setModalOpen(false)
      setEditingJob(null)
      setForm(emptyForm)
      setSuccess(editing ? 'Job updated successfully.' : 'Job created successfully.')
      setPage(1)
      await loadJobs()
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to save job.'
      )
    } finally {
      setSaving(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="space-y-6">
      {canManage && selected && <JobDetails drawingFirst={drawingFirst} job={selected} close={() => setSelected(null)} />}
      {advanceJob !== null && <CustomerAdvances initialJob={advanceJob} close={() => setAdvanceJob(null)} />}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('Jobs / Projects')}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {t('Track workshop work by customer, job type, dates, status, and estimate.')}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
          >
            <Plus size={17} />{t('Create Job')}
          </button>
        )}
      </div>

      {error && !modalOpen && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700"
        >
          {success}
        </div>
      )}

      <section className="workshop-register overflow-hidden rounded-xl border border-(--brand-line) bg-white shadow-sm">
        <RegisterHeader kind="jobs" title={t('Workshop jobs')}
          count={loading ? '…' : (si ? 'වැඩ ' : 'Jobs · ') + total}
          search={search} onSearch={value => { setSearch(value); setPage(1) }}
          label={t('Search jobs')} placeholder={t('Search job code or title...')}>
          {(search || statusFilter) && (
            <button type="button" className="flex items-center gap-1 rounded-lg px-2 py-2 text-sm font-semibold text-(--brand-brown) hover:bg-stone-50"
              onClick={() => { setSearch(''); setStatusFilter(''); setPage(1) }}>
              <X size={15} />{t('Clear filters')}
            </button>
          )}
          <div role="group" aria-label={t('Status')} className="flex basis-full flex-wrap gap-2">
            {['', ...jobStatuses].map(status => (
              <button key={status} type="button" aria-pressed={statusFilter === status}
                onClick={() => { setStatusFilter(status); setPage(1) }}
                className="rounded-lg border border-(--brand-line) px-3 py-2 text-sm font-medium hover:bg-stone-50 aria-pressed:border-(--brand-brown) aria-pressed:bg-(--brand-brown) aria-pressed:text-white">
                {status ? t(statusLabels[status as JobStatus]) : t('All statuses')}
              </button>
            ))}
          </div>
        </RegisterHeader>
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">
            {t('Loading jobs...')}
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-medium text-gray-800">{t('No jobs found')}</p>
            <p className="mt-1 text-sm text-gray-500">
              {t('Create a job or adjust your search and status filter.')}
            </p>
          </div>
        ) : (
          <ul className="grid gap-4 bg-stone-50 p-3 sm:p-5 @min-[58rem]:grid-cols-2">
            {jobs.map(job => {
              const open = job.status !== 'COMPLETED' && job.status !== 'CANCELLED'
              const late = open && job.due_date && job.due_date < today
              return (
                <li key={job.id} className="flex min-w-0 flex-col gap-4 rounded-xl border border-(--brand-line) bg-white p-4 text-sm wrap-anywhere shadow-sm transition-shadow hover:shadow-md sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-[1_1_12rem]">
                      <p className="text-xs font-semibold text-(--brand-brown)">{si ? 'වැඩයේ නම' : 'Job title'}</p>
                      <h3 className="mt-1 text-lg leading-snug font-semibold">{job.title}</h3>
                    </div>
                    <div>
                      <p className="mb-1 text-xs font-medium text-stone-600">{t('Status')}</p>
                      <span className={'inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ' + statusStyles[job.status]}>
                        <span className="size-1.5 rounded-full bg-current" />{t(statusLabels[job.status])}
                      </span>
                    </div>
                  </div>
                  <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-x-4 gap-y-3 border-t border-(--brand-sand) pt-3">
                    <div>
                      <dt className="text-xs font-medium text-stone-600">{si ? 'වැඩ අංකය' : 'Job code'}</dt>
                      <dd className="mt-1 font-mono text-[13px] font-semibold text-(--brand-brown)">{job.job_code}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-stone-600">{si ? 'පාරිභෝගික අංකය' : 'Customer code'}</dt>
                      <dd className="mt-1 font-mono text-[13px] font-semibold text-(--brand-brown)">{job.customer_code || t('No customer code')}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-stone-600">{si ? 'පාරිභෝගිකයාගේ නම' : 'Customer name'}</dt>
                      <dd className="mt-1 font-semibold">{job.customer_name}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-stone-600">{t('Job type')}</dt>
                      <dd className="mt-1 font-semibold">{job.job_type_name}</dd>
                    </div>
                  </dl>
                  <JobText description={job.description} notes={canManage ? job.notes : null} preview />
                  <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
                    {job.created_at && <span>{si ? 'සෑදූ දිනය' : 'Created'} · {dateLabel.format(new Date(job.created_at))}</span>}
                    {job.completed_at && <span className="font-medium text-green-800">{si ? 'නිම කළ දිනය' : 'Completed on'} · {dateLabel.format(new Date(job.completed_at))}</span>}
                  </div>
                  <dl className="flex flex-wrap gap-3 rounded-lg bg-stone-50 p-3">
                    {job.start_date && (
                      <div className="flex-[1_1_8rem]">
                        <dt className="flex items-center gap-1.5 text-xs text-stone-600"><CalendarDays size={14} />{t('Start date')}</dt>
                        <dd className="mt-1 font-semibold">{dateLabel.format(new Date(job.start_date))}</dd>
                      </div>
                    )}
                    <div className="flex-[1_1_9rem]">
                      <dt className="flex items-center gap-1.5 text-xs text-stone-600"><CalendarDays size={14} />{t('Due date')}</dt>
                      <dd className="mt-1 font-semibold">
                        {job.due_date ? <time dateTime={job.due_date}>{dateLabel.format(new Date(job.due_date))}</time> : (si ? 'නියම කර නැත' : 'Not set')}
                        {late && <span className="block text-xs text-red-700">{si ? 'නියමිත දිනය පසු වී ඇත' : 'Overdue'}</span>}
                        {open && job.due_date === today && <span className="block text-xs text-amber-800">{si ? 'අද නිම කළ යුතුයි' : 'Due today'}</span>}
                      </dd>
                    </div>
                    <div className="flex-[1_1_9rem]">
                      <dt className="flex items-center gap-1.5 text-xs text-stone-600"><Banknote size={14} />{t('Estimate')}</dt>
                      <dd className="mt-1 font-semibold tabular-nums">{formatLkr(Number(job.estimated_amount))}</dd>
                    </div>
                  </dl>
                  {canManage && (
                    <div data-actions="" className="flex flex-wrap gap-2 border-t border-(--brand-sand) pt-3 text-(--brand-brown)">
                      <button type="button" className="next-action" aria-haspopup="dialog" onClick={() => {setDrawingFirst(false);setSelected(job)}}>
                        {t('Job details')} <ArrowRight size={15} />
                      </button>
                      <button type="button" aria-haspopup="dialog" className="cursor-pointer hover:underline" onClick={()=>{setDrawingFirst(true);setSelected(job)}}>{si?"සැලැස්ම බලන්න":"View drawing"}</button>
                      <button type="button" onClick={() => setAdvanceJob(job.id)}>
                        <Wallet size={15} />{t('Customer advances')}
                      </button>
                      <button type="button" disabled={saving} onClick={() => openEditModal(job)}>
                        <Pencil size={15} />{t('Edit')}
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {!loading && total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-5 py-3 text-sm text-gray-600">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
                className="rounded-lg border border-gray-300 px-3 py-1.5 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
                disabled={page >= totalPages}
                className="rounded-lg border border-gray-300 px-3 py-1.5 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-3xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {editingJob ? `Edit Job ${editingJob.job_code}` : 'Create Workshop Job'}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Jobs connect customer work to materials and workshop operations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={t('Close')}
                disabled={saving}
                className="text-2xl text-gray-400 hover:text-gray-700 disabled:opacity-50"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {error}
                </div>
              )}
              {(!lookupsLoading &&
                (customers.length === 0 || jobTypes.length === 0)) && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  Add at least one active customer and one active job type before
                  creating a job.
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="job-title" className={labelClass}>
                    {t('Job title *')}
                  </label>
                  <input
                    id="job-title"
                    required
                    minLength={2}
                    maxLength={150}
                    value={form.title}
                    onChange={(event) => updateField('title', event.target.value)}
                    className={inputClass}
                    disabled={saving}
                  />
                </div>
                <div>
                  <label htmlFor="job-customer" className={labelClass}>
                    {t('Customer *')}
                  </label>
                  <select
                    id="job-customer"
                    required
                    value={form.customer_id}
                    onChange={(event) =>
                      updateField('customer_id', event.target.value)
                    }
                    className={inputClass}
                    disabled={saving || lookupsLoading}
                  >
                    <option value="">{t('Select customer')}</option>
                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name}
                        {customer.customer_code
                          ? ` (${customer.customer_code})`
                          : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="job-type" className={labelClass}>
                    {t('Job type *')}
                  </label>
                  <select
                    id="job-type"
                    required
                    value={form.job_type_id}
                    onChange={(event) =>
                      updateField('job_type_id', event.target.value)
                    }
                    className={inputClass}
                    disabled={saving || lookupsLoading}
                  >
                    <option value="">{t('Select job type')}</option>
                    {jobTypes.map((jobType) => (
                      <option key={jobType.id} value={jobType.id}>
                        {jobType.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="job-status" className={labelClass}>
                    Status
                  </label>
                  <select
                    id="job-status"
                    value={form.status}
                    onChange={(event) =>
                      updateField('status', event.target.value as JobStatus)
                    }
                    className={inputClass}
                    disabled={saving}
                  >
                    {jobStatuses.map((status) => (
                      <option key={status} value={status}>
                        {statusLabels[status]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="job-estimate" className={labelClass}>
                    {t('Estimated amount (LKR)')}
                  </label>
                  <input
                    id="job-estimate"
                    type="number"
                    min="0"
                    max="999999999999.99"
                    step="0.01"
                    value={form.estimated_amount}
                    onChange={(event) =>
                      updateField('estimated_amount', event.target.value)
                    }
                    className={inputClass}
                    disabled={saving}
                  />
                </div>
                <div>
                  <label htmlFor="job-start-date" className={labelClass}>
                    {t('Start date')}
                  </label>
                  <input
                    id="job-start-date"
                    type="date"
                    value={form.start_date}
                    onChange={(event) =>
                      updateField('start_date', event.target.value)
                    }
                    className={inputClass}
                    disabled={saving}
                  />
                </div>
                <div>
                  <label htmlFor="job-due-date" className={labelClass}>
                    Due date
                  </label>
                  <input
                    id="job-due-date"
                    type="date"
                    value={form.due_date}
                    onChange={(event) =>
                      updateField('due_date', event.target.value)
                    }
                    className={inputClass}
                    disabled={saving}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="job-description" className={labelClass}>
                    {t('Description')}
                  </label>
                  <p className="mb-2 text-xs text-stone-600">{si ? 'ක්‍රියාත්මක වැඩවල නම සහ විස්තර සේවකයන්ට පෙනේ. පුද්ගලික කරුණු Notes තුළ තබන්න.' : 'Staff see the title and description of open jobs. Keep private details in Notes.'}</p>
                  <textarea
                    id="job-description"
                    rows={3}
                    maxLength={2000}
                    value={form.description}
                    onChange={(event) =>
                      updateField('description', event.target.value)
                    }
                    className={inputClass}
                    disabled={saving}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="job-notes" className={labelClass}>
                    {t('Notes')}
                  </label>
                  <textarea
                    id="job-notes"
                    rows={2}
                    maxLength={2000}
                    value={form.notes}
                    onChange={(event) => updateField('notes', event.target.value)}
                    className={inputClass}
                    disabled={saving}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 border-t border-gray-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={
                    saving ||
                    lookupsLoading ||
                    customers.length === 0 ||
                    jobTypes.length === 0
                  }
                  className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50"
                >
                  {saving
                    ? t('Saving...')
                    : editingJob
                      ? t('Save Changes')
                      : t('Create Job')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
