'use client'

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
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-blue-100'

export default function JobTypesManagement({
  userRole,
}: {
  userRole: string
}) {
  const { t } = useLanguage()
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [jobTypes, setJobTypes] = useState<JobType[]>([])
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)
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
      if (search.trim()) params.set('search', search.trim())
      if (showInactive && canManage) {
        params.set('include_inactive', 'true')
      }

      const response = await fetch(`/api/job-types?${params.toString()}`)
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to load job types.')
      }

      setJobTypes(result.job_types ?? [])
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load job types.'
      )
    } finally {
      setLoading(false)
    }
  }, [canManage, search, showInactive])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadJobTypes()
    }, 200)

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
            : { name, description: form.description.trim() || null }
        ),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to save job type.')
      }

      setModalOpen(false)
      setEditingJobType(null)
      setForm(emptyForm)
      setSuccess(
        editing
          ? 'Job type updated successfully.'
          : 'Job type added successfully.'
      )
      await loadJobTypes()
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to save job type.'
      )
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

      setSuccess(
        jobType.is_active ? 'Job type deactivated.' : 'Job type activated.'
      )
      await loadJobTypes()
    } catch (toggleError) {
      setError(
        toggleError instanceof Error
          ? toggleError.message
          : 'Unable to update job type status.'
      )
    } finally {
      setSaving(false)
    }
  }

  const activeCount = jobTypes.filter((jobType) => jobType.is_active).length

  return (
    <div className="space-y-6">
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
            className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
          >
            + {t('Add Job Type')}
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

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Job types shown</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {jobTypes.length}
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Active</p>
          <p className="mt-2 text-3xl font-bold text-green-600">
            {activeCount}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search job types..."
          aria-label="Search job types"
          className={`${inputClass} sm:max-w-md`}
        />
        {canManage && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(event) => setShowInactive(event.target.checked)}
              className="h-4 w-4 rounded"
            />
            Include inactive job types
          </label>
        )}
      </div>

      <section className="work-directory overflow-hidden rounded-xl border border-(--brand-line) bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="font-semibold text-gray-900">{t('Job type directory')}</h2>
          <p className="mt-1 text-xs text-gray-500">
            {jobTypes.length} job type(s) found
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">
            Loading job types...
          </div>
        ) : jobTypes.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-medium text-gray-800">No job types found</p>
            <p className="mt-1 text-sm text-gray-500">
              Add a job type or adjust your search.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3">{t('Name')}</th>
                  <th className="px-5 py-3">{t('Description')}</th>
                  <th className="px-5 py-3">{t('Status')}</th>
                  {canManage && (
                    <th className="px-5 py-3 text-right">{t('Actions')}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {jobTypes.map((jobType) => (
                  <tr key={jobType.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4 font-semibold text-gray-900">
                      {jobType.name}
                    </td>
                    <td data-label={t('Description')} className="px-5 py-4 text-gray-600">
                      {jobType.description || '—'}
                    </td>
                    <td data-label={t('Status')} className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          jobType.is_active
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {jobType.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {canManage && (
                      <td data-actions="" className="px-5 py-4">
                        <div className="flex justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => openEditModal(jobType)}
                            disabled={saving}
                            className="font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleActive(jobType)}
                            disabled={saving}
                            className={`font-medium disabled:opacity-50 ${
                              jobType.is_active
                                ? 'text-red-600 hover:text-red-800'
                                : 'text-green-600 hover:text-green-800'
                            }`}
                          >
                            {jobType.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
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
                  {saving
                    ? 'Saving...'
                    : editingJobType
                      ? 'Save Changes'
                      : 'Add Job Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
