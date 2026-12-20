'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/language'

type CustomerType = 'individual' | 'business'

type Customer = {
  id: string
  customer_code: string | null
  name: string
  phone: string | null
  email: string | null
  address: string | null
  customer_type: CustomerType
  notes: string | null
  is_active: boolean
  created_at: string
}

type CustomerForm = {
  customer_code: string
  name: string
  phone: string
  email: string
  address: string
  customer_type: CustomerType
  notes: string
}

const emptyForm: CustomerForm = {
  customer_code: '',
  name: '',
  phone: '',
  email: '',
  address: '',
  customer_type: 'individual',
  notes: '',
}

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-blue-100'

const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'

export default function CustomersManagement({
  userRole,
}: {
  userRole: string
}) {
  const { t } = useLanguage()
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [customers, setCustomers] = useState<Customer[]>([])
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [form, setForm] = useState<CustomerForm>(emptyForm)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadCustomers = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const params = new URLSearchParams()
      if (search.trim()) params.set('search', search.trim())
      if (showInactive && canManage) {
        params.set('include_inactive', 'true')
      }

      const response = await fetch(`/api/customers?${params.toString()}`)
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to load customers.')
      }

      setCustomers(result.customers ?? [])
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load customers.'
      )
    } finally {
      setLoading(false)
    }
  }, [canManage, search, showInactive])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCustomers()
    }, 200)

    return () => clearTimeout(timer)
  }, [loadCustomers])

  function updateField(field: keyof CustomerForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function openAddModal() {
    setEditingCustomer(null)
    setForm(emptyForm)
    setError('')
    setModalOpen(true)
  }

  function openEditModal(customer: Customer) {
    setEditingCustomer(customer)
    setForm({
      customer_code: customer.customer_code ?? '',
      name: customer.name,
      phone: customer.phone ?? '',
      email: customer.email ?? '',
      address: customer.address ?? '',
      customer_type: customer.customer_type,
      notes: customer.notes ?? '',
    })
    setError('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (form.name.trim().length < 2) {
      setError('Customer name must contain at least 2 characters.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const editing = editingCustomer !== null
      const response = await fetch('/api/customers', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editing
            ? { id: editingCustomer.id, ...form }
            : form
        ),
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to save customer.')
      }

      setModalOpen(false)
      setEditingCustomer(null)
      setForm(emptyForm)
      setSuccess(
        editing ? 'Customer updated successfully.' : 'Customer added successfully.'
      )
      await loadCustomers()
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to save customer.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(customer: Customer) {
    const action = customer.is_active ? 'deactivate' : 'activate'
    if (!window.confirm(`Are you sure you want to ${action} this customer?`)) {
      return
    }

    setError('')
    setSuccess('')

    try {
      const response = await fetch('/api/customers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: customer.id,
          is_active: !customer.is_active,
        }),
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to update customer status.')
      }

      setSuccess(
        customer.is_active
          ? 'Customer deactivated.'
          : 'Customer activated.'
      )
      await loadCustomers()
    } catch (toggleError) {
      setError(
        toggleError instanceof Error
          ? toggleError.message
          : 'Unable to update customer status.'
      )
    }
  }

  const activeCount = customers.filter((customer) => customer.is_active).length
  const inactiveCount = customers.length - activeCount

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('Customers')}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {t('Keep customer contacts and business details together for workshop jobs.')}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAddModal}
            className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
          >
            + {t('Add Customer')}
          </button>
        )}
      </div>

      {error && !modalOpen && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">{t('Customers shown')}</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">{customers.length}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">{t('Active')}</p>
          <p className="mt-2 text-3xl font-bold text-green-600">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">{t('Inactive')}</p>
          <p className="mt-2 text-3xl font-bold text-gray-500">{inactiveCount}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('Search name, code, phone or email...')}
          aria-label={t('Search customers')}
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
            {t('Include inactive customers')}
          </label>
        )}
      </div>

      <section className="work-directory overflow-hidden rounded-xl border border-(--brand-line) bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="font-semibold text-gray-900">{t('Customer directory')}</h2>
          <p className="mt-1 text-xs text-gray-500">
            {customers.length} {t('customer(s) found')}
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">
            {t('Loading customers...')}
          </div>
        ) : customers.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-medium text-gray-800">{t('No customers found')}</p>
            <p className="mt-1 text-sm text-gray-500">
              {t('Add a customer or adjust your search.')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3">{t('Customer')}</th>
                  <th className="px-5 py-3">{t('Type')}</th>
                  <th className="px-5 py-3">{t('Phone')}</th>
                  <th className="px-5 py-3">{t('Email')}</th>
                  <th className="px-5 py-3">{t('Status')}</th>
                  {canManage && <th className="px-5 py-3 text-right">{t('Actions')}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {customers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-900">{customer.name}</p>
                      <p className="mt-1 text-xs text-gray-500">
                        {customer.customer_code || t('No customer code')}
                      </p>
                      {customer.address && (
                        <p className="mt-1 max-w-xs truncate text-xs text-gray-500">
                          {customer.address}
                        </p>
                      )}
                    </td>
                    <td data-label={t('Type')} className="px-5 py-4 capitalize text-gray-600">
                      {t(customer.customer_type === 'individual' ? 'Individual' : 'Business')}
                    </td>
                    <td data-label={t('Phone')} className="px-5 py-4 text-gray-600">
                      {customer.phone || '—'}
                    </td>
                    <td data-label={t('Email')} className="px-5 py-4 text-gray-600">
                      {customer.email || '—'}
                    </td>
                    <td data-label={t('Status')} className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          customer.is_active
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {t(customer.is_active ? 'Active' : 'Inactive')}
                      </span>
                    </td>
                    {canManage && (
                      <td data-actions="" className="px-5 py-4">
                        <div className="flex justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => openEditModal(customer)}
                            className="font-medium text-blue-600 hover:text-blue-800"
                          >
                            {t('Edit')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleActive(customer)}
                            className={`font-medium ${
                              customer.is_active
                                ? 'text-red-600 hover:text-red-800'
                                : 'text-green-600 hover:text-green-800'
                            }`}
                          >
                            {t(customer.is_active ? 'Deactivate' : 'Activate')}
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
          <div className="my-8 w-full max-w-2xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {t(editingCustomer ? 'Edit Customer' : 'Add New Customer')}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  {t('Contact details for workshop customers.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={t('Close')}
                className="text-2xl text-gray-400 hover:text-gray-700"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              {error && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="customer-name" className={labelClass}>
                    {t('Customer name *')}
                  </label>
                  <input
                    id="customer-name"
                    required
                    minLength={2}
                    maxLength={150}
                    value={form.name}
                    onChange={(event) => updateField('name', event.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="customer-code" className={labelClass}>
                    {t('Customer code')}
                  </label>
                  <input
                    id="customer-code"
                    maxLength={50}
                    value={form.customer_code}
                    onChange={(event) =>
                      updateField('customer_code', event.target.value)
                    }
                    placeholder={t('Optional unique code')}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="customer-type" className={labelClass}>
                    {t('Customer type *')}
                  </label>
                  <select
                    id="customer-type"
                    value={form.customer_type}
                    onChange={(event) =>
                      updateField('customer_type', event.target.value)
                    }
                    className={inputClass}
                  >
                    <option value="individual">{t('Individual')}</option>
                    <option value="business">{t('Business')}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="customer-phone" className={labelClass}>
                    {t('Phone')}
                  </label>
                  <input
                    id="customer-phone"
                    maxLength={50}
                    value={form.phone}
                    onChange={(event) => updateField('phone', event.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="customer-email" className={labelClass}>
                    {t('Email')}
                  </label>
                  <input
                    id="customer-email"
                    type="email"
                    maxLength={254}
                    value={form.email}
                    onChange={(event) => updateField('email', event.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="customer-address" className={labelClass}>
                    Address
                  </label>
                  <textarea
                    id="customer-address"
                    rows={2}
                    maxLength={1000}
                    value={form.address}
                    onChange={(event) => updateField('address', event.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="customer-notes" className={labelClass}>
                    Notes
                  </label>
                  <textarea
                    id="customer-notes"
                    rows={3}
                    maxLength={2000}
                    value={form.notes}
                    onChange={(event) => updateField('notes', event.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 border-t border-gray-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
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
                    : editingCustomer
                      ? 'Save Changes'
                      : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
