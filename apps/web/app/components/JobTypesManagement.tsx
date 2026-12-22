'use client'

import { Pencil, Power, Search, Plus, X } from 'lucide-react'
import { families, workDrawing, JobTypeSketch } from './JobTypeSketch'
import { useLanguage } from '../i18n/language'
import { useCallback, useEffect, useState, type FormEvent } from 'react'

type JobType = {
  id: string
  name: string
  description: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

type JobTypeForm = {
  name: string
  description: string
}

const emptyForm: JobTypeForm = { name: '', description: '' }
const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-(--brand-sand)'

export default function JobTypesManagement({ userRole }: { userRole: string }) {
  const { t, language } = useLanguage()
  const si = language === 'si'
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [jobTypes, setJobTypes] = useState<JobType[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('active')
  const [family, setFamily] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingJobType, setEditingJobType] = useState<JobType | null>(null)
  const [form, setForm] = useState<JobTypeForm>(emptyForm)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadJobTypes = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const params = new URLSearchParams()
      if (canManage) {
        params.set('include_inactive', 'true')
      }

      const response = await fetch(`/api/job-types?${params.toString()}`)
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to load job types.')
      }

      setJobTypes(result.job_types ?? [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load job types.')
    } finally {
      setLoading(false)
    }
  }, [canManage])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadJobTypes()
    }, 0)

    return () => clearTimeout(timer)
  }, [loadJobTypes])

  function openAddModal() {
    setEditingJobType(null)
    setForm(emptyForm)
    setError('')
    setModalOpen(true)
  }

  function openEditModal(jobType: JobType) {
    setEditingJobType(jobType)
    setForm({
      name: jobType.name,
      description: jobType.description ?? '',
    })
    setError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const name = form.name.trim()
    if (name.length < 2 || name.length > 100) {
      setError('Job type name must be between 2 and 100 characters.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const editing = editingJobType !== null
      const response = await fetch('/api/job-types', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editing
            ? {
                id: editingJobType.id,
                name,
                description: form.description.trim() || null,
              }
            : { name, description: form.description.trim() || null },
        ),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to save job type.')
      }

      setModalOpen(false)
      setEditingJobType(null)
      setForm(emptyForm)
      if (!editing) {
        setFamily(0)
        setSearch('')
        setStatus('active')
      }
      setSuccess(editing ? 'Job type updated successfully.' : 'Job type added successfully.')
      await loadJobTypes()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to save job type.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(jobType: JobType) {
    const action = jobType.is_active ? 'deactivate' : 'activate'
    if (!window.confirm(`Are you sure you want to ${action} this job type?`)) {
      return
    }

    setError('')
    setSuccess('')
    setSaving(true)

    try {
      const response = await fetch('/api/job-types', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: jobType.id,
          is_active: !jobType.is_active,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to update job type status.')
      }

      setSuccess(jobType.is_active ? 'Job type deactivated.' : 'Job type activated.')
      await loadJobTypes()
    } catch (toggleError) {
      setError(
        toggleError instanceof Error ? toggleError.message : 'Unable to update job type status.',
      )
    } finally {
      setSaving(false)
    }
  }

  const activeCount = jobTypes.filter((jobType) => jobType.is_active).length

  const term = search.trim().toLowerCase()
  const results = jobTypes
    .filter(
      (j) =>
        (status === 'all' || j.is_active === (status === 'active')) &&
        [j.name, j.description].join(' ').toLowerCase().includes(term),
    )
    .map((j) => ({ ...j, ...workDrawing(j.name) }))
  const visible = results.filter((row) => !family || row.family === family)
  const filtered = !!search || family !== 0 || status !== 'active'
  function clear() {
    setSearch('')
    setFamily(0)
    setStatus('active')
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('Job Types')}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {t('Manage the types of fabrication and repair work handled by the workshop.')}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 justify-center rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
          >
            <Plus size={17} />
            {t('Add Job Type')}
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

      <section aria-labelledby="job-directory" className="space-y-4">
        <div className="space-y-4 rounded-xl border border-(--brand-line) bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="job-directory" className="font-semibold">
                {t('Job type directory')}
              </h2>
              <p aria-live="polite" className="mt-1 text-xs text-stone-600">
                {visible.length} / {jobTypes.length} {si ? 'පෙන්වයි' : 'shown'} · {activeCount}{' '}
                {t('Active')}
                {canManage && (
                  <>
                    {' '}
                    · {jobTypes.length - activeCount} {t('Inactive')}
                  </>
                )}
              </p>
            </div>
            <div className="flex w-full flex-wrap gap-2 lg:w-auto">
              <label className="relative min-w-0 flex-1 lg:w-80 lg:flex-none">
                <Search
                  size={16}
                  className="pointer-events-none absolute top-3.5 left-3 text-stone-500"
                />
                <input
                  type="search"
                  aria-label={si ? 'වැඩ වර්ග සොයන්න' : 'Search job types'}
                  placeholder={si ? 'නම හෝ විස්තරය සොයන්න' : 'Search name or description'}
                  className={inputClass + ' pl-9!'}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              {canManage && (
                <select
                  aria-label={t('Status')}
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="rounded-lg border border-(--brand-line) bg-white px-3 py-2 text-sm"
                >
                  <option value="active">{t('Active')}</option>
                  <option value="inactive">{t('Inactive')}</option>
                  <option value="all">{t('All statuses')}</option>
                </select>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-(--brand-sand) pt-3">
            {families.map((labels, i) => (
              <button
                type="button"
                key={labels[0]}
                aria-pressed={family === i}
                onClick={() => setFamily(i)}
                className="inline-flex items-center gap-2 rounded-lg border border-(--brand-line) px-3 py-2 text-sm font-medium hover:border-(--brand-brown) aria-pressed:border-(--brand-brown) aria-pressed:bg-(--brand-brown) aria-pressed:text-white"
              >
                {labels[si ? 1 : 0]}{' '}
                <span className="text-xs tabular-nums">
                  {i ? results.filter((j) => j.family === i).length : results.length}
                </span>
              </button>
            ))}
            {filtered && (
              <button
                onClick={clear}
                className="inline-flex items-center gap-1 p-2 text-sm text-(--brand-brown) hover:underline"
              >
                <X size={14} />
                {si ? 'ඉවත් කරන්න' : 'Reset'}
              </button>
            )}
          </div>
        </div>
        {loading ? (
          <p role="status" className="p-5 text-center">
            {t('Loading...')}
          </p>
        ) : visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-(--brand-line) bg-white p-8 text-center text-sm">
            {si ? 'වැඩ වර්ග හමු නොවීය' : 'No job types found.'}{' '}
            {filtered && (
              <button className="font-medium text-(--brand-brown) underline" onClick={clear}>
                {si ? 'සියල්ල බලන්න' : 'Show active types'}
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,21rem),1fr))]">
            {visible.map((j) => (
              <article
                key={j.id}
                className="flex min-w-0 flex-col rounded-xl border border-(--brand-line) bg-white shadow-sm transition-colors hover:border-(--brand-brown)"
              >
                <div className="flex items-center gap-3 px-4 pt-4">
                  <JobTypeSketch path={j.path} />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-(--brand-brown)">
                      {families[j.family][si ? 1 : 0]}
                    </p>
                    <h3 className="mt-1 font-bold leading-snug wrap-anywhere text-(--brand-charcoal)">
                      {j.name}
                    </h3>
                  </div>
                </div>
                <p className="flex-1 px-4 py-3 text-sm leading-relaxed whitespace-pre-line text-stone-600 wrap-anywhere">
                  {j.description || (si ? 'විස්තරයක් නැත' : 'No description yet.')}
                </p>
                <footer className="mx-4 flex flex-wrap items-center justify-between gap-2 border-t border-(--brand-sand) py-2.5">
                  <span
                    className={
                      'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ' +
                      (j.is_active
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-stone-100 text-stone-600')
                    }
                  >
                    <span className="size-1.5 rounded-full bg-current" />
                    {t(j.is_active ? 'Active' : 'Inactive')}
                  </span>
                  {canManage && (
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        disabled={saving}
                        aria-label={t('Edit') + ' ' + j.name}
                        onClick={() => openEditModal(j)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-(--brand-line) px-3 py-2 text-xs font-semibold text-(--brand-brown) hover:bg-(--brand-sand)"
                      >
                        <Pencil size={14} />
                        {t('Edit')}
                      </button>
                      <button
                        disabled={saving}
                        aria-label={t(j.is_active ? 'Deactivate' : 'Activate') + ' ' + j.name}
                        onClick={() => void toggleActive(j)}
                        className={
                          'inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium ' +
                          (j.is_active
                            ? 'text-stone-600 hover:bg-red-50 hover:text-red-800'
                            : 'text-emerald-800 hover:bg-emerald-50')
                        }
                      >
                        <Power size={14} />
                        {t(j.is_active ? 'Deactivate' : 'Activate')}
                      </button>
                    </div>
                  )}
                </footer>
              </article>
            ))}
          </div>
        )}
      </section>
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {editingJobType ? 'Edit Job Type' : 'Add New Job Type'}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Use a clear name such as gates, handrails, roofing, or repairs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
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
              <div>
                <label
                  htmlFor="job-type-name"
                  className="mb-1.5 block text-sm font-medium text-gray-700"
                >
                  Job type name *
                </label>
                <input
                  id="job-type-name"
                  required
                  minLength={2}
                  maxLength={100}
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  className={inputClass}
                  disabled={saving}
                />
              </div>
              <div>
                <label
                  htmlFor="job-type-description"
                  className="mb-1.5 block text-sm font-medium text-gray-700"
                >
                  Description
                </label>
                <textarea
                  id="job-type-description"
                  rows={4}
                  maxLength={500}
                  value={form.description}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  className={inputClass}
                  disabled={saving}
                />
              </div>
              <div className="flex justify-end gap-3 border-t border-gray-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingJobType ? 'Save Changes' : 'Add Job Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
