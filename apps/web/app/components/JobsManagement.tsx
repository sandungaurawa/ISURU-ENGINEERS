'use client'

import CustomerAdvances from './CustomerAdvances'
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
  initialSearch = '',
}: {
  userRole: string
  initialSearch?: string
}) {
  const { t } = useLanguage()
  const [advanceJob, setAdvanceJob] = useState<string | null>(null)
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
  const [modalOpen, setModalOpen] = useState(false)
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
      {canManage && selected && <JobDetails job={selected} close={() => setSelected(null)} />}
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
            className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
          >
            + {t('Create Job')}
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

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center">
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
          placeholder={t('Search job code or title...')}
          aria-label={t('Search jobs')}
          className={`${inputClass} sm:max-w-md`}
        />
        <select
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value)
            setPage(1)
          }}
          aria-label="Filter jobs by status"
          className={`${inputClass} sm:max-w-xs`}
        >
          <option value="">All statuses</option>
          {jobStatuses.map((status) => (
            <option key={status} value={status}>
              {statusLabels[status]}
            </option>
          ))}
        </select>
      </div>

      <section className="work-directory overflow-hidden rounded-xl border border-(--brand-line) bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="font-semibold text-gray-900">{t('Workshop jobs')}</h2>
          <p className="mt-1 text-xs text-gray-500">{total} job(s) found</p>
        </div>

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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3">{t('Job')}</th>
                  <th className="px-5 py-3">{t('Customer')}</th>
                  <th className="px-5 py-3">{t('Type')}</th>
                  <th className="px-5 py-3">{t('Due date')}</th>
                  <th className="px-5 py-3">{t('Estimate')}</th>
                  <th className="px-5 py-3">{t('Status')}</th>
                  {canManage && (
                    <th className="px-5 py-3 text-right">{t('Actions')}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-900">{job.title}</p>
                      <p className="mt-1 text-xs text-gray-500">{job.job_code}</p>
                      {canManage && (
                        <button type="button" aria-haspopup="dialog" onClick={() => setSelected(job)}
                          className="mt-2 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-(--brand-brown) hover:bg-gray-50">
                          {t('Job details')} →
                        </button>
                      )}
                    </td>
                    <td data-label={t('Customer')} className="px-5 py-4 text-gray-700">
                      <p>{job.customer_name}</p>
                      {job.customer_code && (
                        <p className="mt-1 text-xs text-gray-500">
                          {job.customer_code}
                        </p>
                      )}
                    </td>
                    <td data-label={t('Type')} className="px-5 py-4 text-gray-700">
                      {job.job_type_name}
                    </td>
                    <td data-label={t('Due date')} className="px-5 py-4 text-gray-600">
                      {job.due_date || '—'}
                    </td>
                    <td data-label={t('Estimate')} className="px-5 py-4 text-gray-700">
                      {formatLkr(Number(job.estimated_amount))}
                    </td>
                    <td data-label={t('Status')} className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyles[job.status]}`}
                      >
                        {statusLabels[job.status]}
                      </span>
                    </td>
                    {canManage && (
                      <td data-actions="" className="px-5 py-4 text-right">
                        <button type="button" onClick={() => setAdvanceJob(job.id)}
                          className="mr-4 whitespace-nowrap font-semibold text-(--brand-brown) hover:underline">
                          {t('Customer advances')}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(job)}
                          disabled={saving}
                          className="font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                        >
                          Edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && total > 0 && (
          <div className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-sm text-gray-600">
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
