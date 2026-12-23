
'use client'

import RegisterTable, { RegisterTr } from './RegisterTable'
import { useCallback, useEffect, useState } from 'react'

type Supplier = {
  id: string
  supplier_code: string | null
  name: string
  contact_person: string | null
  phone: string | null
  email: string | null
  address: string | null
  notes: string | null
  is_active: boolean
  created_at: string
}

type SupplierForm = {
  supplier_code: string
  name: string
  contact_person: string
  phone: string
  email: string
  address: string
  notes: string
}

const emptyForm: SupplierForm = {
  supplier_code: '',
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
}

type Props = {
  userRole?: string
}

export default function SuppliersManagement({
  userRole = 'staff',
}: Props) {
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())

  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [form, setForm] = useState<SupplierForm>(emptyForm)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadSuppliers = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const params = new URLSearchParams()

      if (search.trim()) params.set('search', search.trim())
      if (showInactive && canManage) {
        params.set('include_inactive', 'true')
      }

      const response = await fetch(`/api/suppliers?${params.toString()}`)
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to load suppliers')
      }

      setSuppliers(result.suppliers || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [search, showInactive, canManage])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSuppliers()
    }, 250)

    return () => clearTimeout(timer)
  }, [loadSuppliers])

  function openAddModal() {
    setEditingSupplier(null)
    setForm(emptyForm)
    setError('')
    setModalOpen(true)
  }

  function openEditModal(supplier: Supplier) {
    setEditingSupplier(supplier)

    setForm({
      supplier_code: supplier.supplier_code || '',
      name: supplier.name || '',
      contact_person: supplier.contact_person || '',
      phone: supplier.phone || '',
      email: supplier.email || '',
      address: supplier.address || '',
      notes: supplier.notes || '',
    })

    setError('')
    setModalOpen(true)
  }

  function updateField(field: keyof SupplierForm, value: string) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }))
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!form.name.trim()) {
      setError('Supplier name is required')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const isEditing = Boolean(editingSupplier)

      const response = await fetch('/api/suppliers', {
        method: isEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEditing
            ? { id: editingSupplier?.id, ...form }
            : form
        ),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to save supplier')
      }

      setModalOpen(false)
      setEditingSupplier(null)
      setForm(emptyForm)
      setSuccess(
        isEditing
          ? 'Supplier updated successfully'
          : 'Supplier created successfully'
      )

      await loadSuppliers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  async function toggleStatus(supplier: Supplier) {
    const action = supplier.is_active ? 'deactivate' : 'activate'

    if (!window.confirm(`Are you sure you want to ${action} this supplier?`)) {
      return
    }

    setError('')
    setSuccess('')

    try {
      const response = await fetch('/api/suppliers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: supplier.id,
          is_active: !supplier.is_active,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to update supplier status')
      }

      setSuccess(`Supplier ${action}d successfully`)
      await loadSuppliers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  const activeCount = suppliers.filter((s) => s.is_active).length
  const inactiveCount = suppliers.filter((s) => !s.is_active).length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Suppliers
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage material suppliers and supplier information.
          </p>
        </div>

        {canManage && (
          <button
            onClick={openAddModal}
            className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
          >
            + Add Supplier
          </button>
        )}
      </div>

      {/* Messages */}
      {error && !modalOpen && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">Total Suppliers</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {suppliers.length}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">Active Suppliers</p>
          <p className="mt-2 text-3xl font-bold text-green-600">
            {activeCount}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">Inactive Suppliers</p>
          <p className="mt-2 text-3xl font-bold text-gray-500">
            {inactiveCount}
          </p>
        </div>
      </div>

      {/* Search and filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-(--brand-line) bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="text"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search supplier, code, contact or phone..."
          className="w-full rounded-lg border border-(--brand-line) px-4 py-2.5 text-sm outline-none focus:border-(--brand-brown) sm:max-w-md"
        />

        {canManage && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(event) => setShowInactive(event.target.checked)}
              className="h-4 w-4 rounded"
            />
            Include inactive suppliers
          </label>
        )}
      </div>

      {/* Supplier list */}
      <div className="overflow-hidden rounded-xl border border-(--brand-line) bg-white">
        <div className="border-b border-(--brand-line) px-5 py-4">
          <h2 className="font-semibold text-gray-900">
            Supplier Directory
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            {suppliers.length} supplier(s) found
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">
            Loading suppliers...
          </div>
        ) : suppliers.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-4xl">🏢</div>
            <p className="mt-3 font-medium text-gray-800">
              No suppliers found
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Add your first supplier to get started.
            </p>
          </div>
        ) : (
          <div className="work-directory finance-register overflow-x-auto">
            <RegisterTable name="suppliers" className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <RegisterTr>
                  <th className="px-5 py-3">Supplier</th>
                  <th className="px-5 py-3">Contact Person</th>
                  <th className="px-5 py-3">Phone</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Status</th>
                  {canManage && (
                    <th className="px-5 py-3 text-right">Actions</th>
                  )}
                </RegisterTr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {suppliers.map((supplier) => (
                  <RegisterTr key={supplier.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-900">
                        {supplier.name}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {supplier.supplier_code || 'No supplier code'}
                      </p>
                    </td>

                    <td data-label="Contact Person" className="px-5 py-4 text-gray-600">
                      {supplier.contact_person || '—'}
                    </td>

                    <td data-label="Phone" className="px-5 py-4 text-gray-600">
                      {supplier.phone || '—'}
                    </td>

                    <td data-label="Email" className="px-5 py-4 text-gray-600">
                      {supplier.email || '—'}
                    </td>

                    <td data-label="Status" className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          supplier.is_active
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {supplier.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    {canManage && (
                      <td data-actions className="px-5 py-4">
                        <div className="flex justify-end gap-3">
                          <button
                            onClick={() => openEditModal(supplier)}
                            className="font-medium text-(--brand-brown) hover:text-(--brand-brown)"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => void toggleStatus(supplier)}
                            className={`font-medium ${
                              supplier.is_active
                                ? 'text-red-600 hover:text-red-800'
                                : 'text-green-600 hover:text-green-800'
                            }`}
                          >
                            {supplier.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    )}
                  </RegisterTr>
                ))}
              </tbody>
            </RegisterTable>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-(--brand-line) px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Enter supplier contact information.
                </p>
              </div>

              <button
                onClick={() => setModalOpen(false)}
                className="text-2xl text-gray-400 hover:text-gray-700"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Supplier Name *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => updateField('name', e.target.value)}
                    placeholder="Enter supplier name"
                    className="w-full rounded-lg border border-(--brand-line) px-3 py-2.5 text-sm outline-none focus:border-(--brand-brown)"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Supplier Code
                  </label>
                  <input
                    value={form.supplier_code}
                    onChange={(e) => updateField('supplier_code', e.target.value)}
                    placeholder="e.g. SUP-001"
                    className="w-full rounded-lg border border-(--brand-line) px-3 py-2.5 text-sm outline-none focus:border-(--brand-brown)"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Contact Person
                  </label>
                  <input
                    value={form.contact_person}
                    onChange={(e) => updateField('contact_person', e.target.value)}
                    placeholder="Contact person name"
                    className="w-full rounded-lg border border-(--brand-line) px-3 py-2.5 text-sm outline-none focus:border-(--brand-brown)"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Phone Number
                  </label>
                  <input
                    value={form.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    placeholder="Enter phone number"
                    className="w-full rounded-lg border border-(--brand-line) px-3 py-2.5 text-sm outline-none focus:border-(--brand-brown)"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="supplier@example.com"
                    className="w-full rounded-lg border border-(--brand-line) px-3 py-2.5 text-sm outline-none focus:border-(--brand-brown)"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Address
                  </label>
                  <textarea
                    rows={2}
                    value={form.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    placeholder="Supplier address"
                    className="w-full rounded-lg border border-(--brand-line) px-3 py-2.5 text-sm outline-none focus:border-(--brand-brown)"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(e) => updateField('notes', e.target.value)}
                    placeholder="Additional information..."
                    className="w-full rounded-lg border border-(--brand-line) px-3 py-2.5 text-sm outline-none focus:border-(--brand-brown)"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="rounded-lg border border-(--brand-line) px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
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
                    : editingSupplier
                      ? 'Update Supplier'
                      : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
