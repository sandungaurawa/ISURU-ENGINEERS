'use client'

import RegisterTable, { RegisterTr } from './RegisterTable'
import RegisterHeader from './RegisterHeader'
import { Building2, UserRound, Phone, Mail, Pencil, Power } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { businessFields, type BusinessField } from '@/lib/businessCustomers'
import { customerPrefix, nextCustomerCode } from '@/lib/customerCode'
import { useLanguage } from '../i18n/language'

type CustomerType = 'individual' | 'business'

type Customer = Partial<Record<BusinessField, string | null>> & {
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

type CustomerForm = Record<BusinessField, string> & {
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
  business_name: '',
  contact_person: '',
  contact_phone: '',
  business_registration_number: '',
  billing_address: '',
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

export default function CustomersManagement({ userRole,shortcut,initialSearch='' }: { userRole: string; shortcut?: string;initialSearch?:string }) {
  const { t, language } = useLanguage()
  const si = language === 'si'
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [customers, setCustomers] = useState<Customer[]>([])
  const [search, setSearch] = useState(initialSearch)
  const [showInactive, setShowInactive] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [modalOpen, setModalOpen] = useState(shortcut==='new')
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [form, setForm] = useState<CustomerForm>(emptyForm)
  const [error, setError] = useState('')
  const [autoCode, setAutoCode] = useState(true)
  const displayCode = autoCode
    ? nextCustomerCode(customerPrefix(form.customer_type, form.name, form.business_name), customers)
    : form.customer_code
  const [success, setSuccess] = useState('')

  const loadCustomers = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const params = new URLSearchParams({ sort: 'newest' })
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
      setError(loadError instanceof Error ? loadError.message : 'Unable to load customers.')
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
    setAutoCode(true)
    setForm(emptyForm)
    setError('')
    setModalOpen(true)
  }

  function openEditModal(customer: Customer) {
    setAutoCode(!customer.customer_code)
    setEditingCustomer(customer)
    setForm({
      customer_code: customer.customer_code ?? '',
      business_name: customer.business_name ?? '',
      contact_person: customer.contact_person ?? '',
      contact_phone: customer.contact_phone ?? '',
      business_registration_number: customer.business_registration_number ?? '',
      billing_address: customer.billing_address ?? '',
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

    const name =
      form.name.trim() || (form.customer_type === 'business' ? form.business_name.trim() : '')
    if (name.length < 2) {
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
        body: JSON.stringify({
          ...(editing ? { id: editingCustomer.id } : {}),
          ...form,
          name,
          customer_code: displayCode.trim(),
          auto_code: autoCode,
        }),
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to save customer.')
      }

      setModalOpen(false)
      setEditingCustomer(null)
      setForm(emptyForm)
      setSuccess(
        (editing ? 'Customer updated successfully.' : 'Customer added successfully.') +
          (result.customer?.customer_code ? ' · ' + result.customer.customer_code : ''),
      )
      if (!editing && search) setSearch('')
      else await loadCustomers()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to save customer.')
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

      setSuccess(customer.is_active ? 'Customer deactivated.' : 'Customer activated.')
      await loadCustomers()
    } catch (toggleError) {
      setError(
        toggleError instanceof Error ? toggleError.message : 'Unable to update customer status.',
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

      <section className="work-directory workshop-register overflow-hidden rounded-xl border border-(--brand-line) bg-white shadow-sm">
        <RegisterHeader kind="customers" title={t('Customer directory')}
          count={loading ? '…' : customers.length + ' ' + t('customer(s) found')}
          search={search} onSearch={setSearch} label={t('Search customers')}
          placeholder={t('Search name, code, phone or email...')}>
          {canManage && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-stone-50 px-3 py-2.5 text-sm text-stone-700">
              <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)}
                className="size-4 accent-(--brand-brown)" />
              {t('Include inactive customers')}
            </label>
          )}
        </RegisterHeader>
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">{t('Loading customers...')}</div>
        ) : customers.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-medium text-gray-800">{t('No customers found')}</p>
            <p className="mt-1 text-sm text-gray-500">
              {t('Add a customer or adjust your search.')}
            </p>
          </div>
        ) : (
            <RegisterTable name="customers" className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <RegisterTr>
                  <th className="px-5 py-3">{t('Customer')}</th>
                  <th className="px-5 py-3">{t('Type')}</th>
                  <th className="px-5 py-3">{t('Phone')}</th>
                  <th className="px-5 py-3">{t('Email')}</th>
                  <th className="px-5 py-3">{t('Status')}</th>
                  {canManage && <th className="px-5 py-3 text-right">{t('Actions')}</th>}
                </RegisterTr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {customers.map((customer) => (
                  <RegisterTr key={customer.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="rounded-full bg-(--brand-sand) p-2 text-(--brand-brown)">
                          {customer.customer_type === 'business' ? <Building2 size={18} /> : <UserRound size={18} />}
                        </span>
                        <div>
                          <p className="font-semibold text-gray-900">{customer.business_name || customer.name}</p>
                          <p className="font-mono text-xs text-(--brand-brown)">{customer.customer_code || t('No customer code')}</p>
                        </div>
                      </div>
                      {customer.business_name && customer.business_name !== customer.name && (
                        <p>{customer.name}</p>
                      )}
                      {customer.customer_type === 'business' && (
                        <div className="mt-1 space-y-1 text-xs text-stone-600">
                          {customer.contact_person && <p>{customer.contact_person}</p>}
                          {customer.contact_phone && <p>{customer.contact_phone}</p>}
                          {customer.business_registration_number && (
                            <p>Reg. {customer.business_registration_number}</p>
                          )}
                          {customer.billing_address && (
                            <p className="whitespace-pre-line">
                              Billing · {customer.billing_address}
                            </p>
                          )}
                        </div>
                      )}
                      <p className="mt-1 text-xs text-gray-500">
                        {customer.created_at && (
                          <span className="block mt-1">
                            {si ? 'ලියාපදිංචිය' : 'Registered'} ·{' '}
                            {new Date(customer.created_at).toLocaleDateString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              timeZone: 'Asia/Colombo',
                            })}
                          </span>
                        )}
                      </p>
                      {customer.notes?.trim() && (
                        <details className="group mt-2 max-w-xs rounded-lg border border-(--brand-line) bg-stone-50 px-3 py-2 text-sm">
                          <summary className="cursor-pointer font-medium text-(--brand-brown)">
                            {si ? 'සටහන්' : 'Notes'}
                            <span className="mt-1 block truncate text-xs font-normal text-stone-600 group-open:hidden">
                              {customer.notes}
                            </span>
                          </summary>
                          <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-gray-800">
                            {customer.notes}
                          </p>
                        </details>
                      )}
                      {customer.address && (
                        <p className="mt-1 max-w-xs wrap-anywhere text-xs text-gray-500">
                          {customer.address}
                        </p>
                      )}
                    </td>
                    <td data-label={t('Type')} className="px-5 py-4 capitalize text-gray-600">
                      {t(customer.customer_type === 'individual' ? 'Individual' : 'Business')}
                    </td>
                    <td data-label={t('Phone')} className="px-5 py-4 text-gray-600">
                      {customer.phone ? <a className="register-link" href={'tel:' + customer.phone}><Phone size={14} />{customer.phone}</a> : '—'}
                    </td>
                    <td data-label={t('Email')} className="px-5 py-4 text-gray-600">
                      {customer.email ? <a className="register-link" href={'mailto:' + customer.email}><Mail size={14} />{customer.email}</a> : '—'}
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
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(customer)}
                            className="text-(--brand-brown)"
                          >
                            <Pencil size={14} />{t('Edit')}
                          </button>
                          {userRole === 'admin' && <button
                            type="button"
                            onClick={() => void toggleActive(customer)}
                            className={`font-medium ${
                              customer.is_active
                                ? 'text-red-600 hover:text-red-800'
                                : 'text-green-600 hover:text-green-800'
                            }`}
                          >
                            <Power size={14} />{t(customer.is_active ? 'Deactivate' : 'Activate')}
                          </button>}
                        </div>
                      </td>
                    )}
                  </RegisterTr>
                ))}
              </tbody>
            </RegisterTable>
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
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {error}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="customer-name" className={labelClass}>
                    {form.customer_type === 'business'
                      ? si
                        ? 'පාරිභෝගික නම / කෙටි නම'
                        : 'Customer name / short name'
                      : t('Customer name *')}
                  </label>
                  <input
                    id="customer-name"
                    required={form.customer_type !== 'business' || !form.business_name.trim()}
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
                    value={displayCode}
                    onChange={(event) => {
                      setAutoCode(false)
                      updateField('customer_code', event.target.value)
                    }}
                    placeholder={si ? 'නම ඇතුළත් කරන්න' : 'Generated from name'}
                    className={inputClass}
                  />
                  <div className="mt-1 text-xs text-stone-600">
                    {autoCode ? (
                      si ? (
                        'අංකය සුරැකීමේදී තහවුරු වේ'
                      ) : (
                        'Preview · final number assigned on save'
                      )
                    ) : (
                      <button
                        type="button"
                        className="font-semibold text-(--brand-brown) underline"
                        onClick={() => setAutoCode(true)}
                      >
                        {si ? 'ස්වයංක්‍රීය කේතය යොදන්න' : 'Use automatic code'}
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label htmlFor="customer-type" className={labelClass}>
                    {t('Customer type *')}
                  </label>
                  <select
                    id="customer-type"
                    value={form.customer_type}
                    onChange={(event) => updateField('customer_type', event.target.value)}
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
                {form.customer_type === 'business' ? (
                  <section className="sm:col-span-2 rounded-xl border border-(--brand-line) bg-stone-50 p-4">
                    <h3 className="font-semibold text-(--brand-brown)">
                      {si ? 'ව්‍යාපාර තොරතුරු' : 'Business details'}
                    </h3>
                    <p className="mb-3 mt-1 text-xs text-stone-600">
                      {si
                        ? 'ආයතනයේ නම සහ බිල්පත් ලිපිනය මිල ගණන් හා ඉන්වොයිස් සඳහා යොදා ගනී. හිස් නම් සාමාන්‍ය නම සහ ලිපිනය යොදා ගනී.'
                        : 'Enter a customer or business name. Quotes and invoices use the business name and billing address when provided.'}
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {businessFields.map(([key, label, max, sinhala]) => {
                        const props = {
                          id: 'customer-' + key,
                          maxLength: max,
                          value: form[key],
                          className: inputClass,
                        }
                        return (
                          <label
                            key={key}
                            className={key === 'billing_address' ? 'sm:col-span-2' : ''}
                          >
                            <span className={labelClass}>{si ? sinhala : label}</span>
                            {key === 'billing_address' ? (
                              <textarea
                                {...props}
                                rows={2}
                                onChange={(e) => updateField(key, e.target.value)}
                              />
                            ) : (
                              <input
                                {...props}
                                type={key === 'contact_phone' ? 'tel' : 'text'}
                                onChange={(e) => updateField(key, e.target.value)}
                              />
                            )}
                          </label>
                        )
                      })}
                    </div>
                  </section>
                ) : (
                  editingCustomer?.customer_type === 'business' && (
                    <p className="sm:col-span-2 text-sm text-amber-800">
                      {si
                        ? 'සුරැකීමේදී ව්‍යාපාරයට පමණක් අදාළ තොරතුරු ඉවත් වේ.'
                        : 'Saving as Individual removes the business details.'}
                    </p>
                  )
                )}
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
                  {saving ? 'Saving...' : editingCustomer ? 'Save Changes' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
