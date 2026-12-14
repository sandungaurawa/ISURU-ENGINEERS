'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

type Material = {
  id: string
  sku: string
  name: string
  category: string | null
  category_id: string | null
  subcategory_id: string | null
  unit: string
  tracking_method: 'INDIVIDUAL' | 'BULK'
  reorder_level: number
  is_active: boolean
  current_stock: number
}

type InventoryItem = {
  id: string
  inventory_code: string
  product_id: string
  parent_item_id: string | null
  parent_inventory_code: string | null
  item_type: 'ORIGINAL' | 'OFFCUT'
  original_length: number | null
  current_length: number | null
  length_unit: string | null
  quantity: number
  status: string
  location: string | null
  received_at: string
}

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

function formatQuantity(value: number) {
  return Number(value || 0).toLocaleString('en-LK', {
    maximumFractionDigits: 3,
  })
}

export default function InventoryManagement({
  userRole,
}: {
  userRole: string
}) {
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [materials, setMaterials] = useState<Material[]>([])
  const [search, setSearch] = useState('')
  const [includeInactive, setIncludeInactive] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedProductId, setSelectedProductId] = useState('')
  const [items, setItems] = useState<InventoryItem[]>([])
  const [itemsLoading, setItemsLoading] = useState(false)
  const [itemsError, setItemsError] = useState('')
  const [itemsPage, setItemsPage] = useState(1)
  const [itemsTotal, setItemsTotal] = useState(0)

  const loadMaterials = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const params = new URLSearchParams()
      if (search.trim()) params.set('search', search.trim())
      if (includeInactive && canManage) {
        params.set('include_inactive', 'true')
      }

      const response = await fetch(`/api/inventory?${params.toString()}`)
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to load inventory.')
      }

      setMaterials(result.materials ?? [])
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load inventory.'
      )
    } finally {
      setLoading(false)
    }
  }, [canManage, includeInactive, search])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMaterials()
    }, 200)

    return () => clearTimeout(timer)
  }, [loadMaterials])

  const selectedMaterial = useMemo(
    () => materials.find((material) => material.id === selectedProductId) ?? null,
    [materials, selectedProductId]
  )

  useEffect(() => {
    if (!selectedProductId) {
      return
    }

    let cancelled = false

    async function loadItems() {
      setItemsLoading(true)
      setItemsError('')

      try {
        const params = new URLSearchParams({
          product_id: selectedProductId,
          page: String(itemsPage),
        })
        if (includeInactive && canManage) {
          params.set('include_inactive', 'true')
        }

        const response = await fetch(`/api/inventory/items?${params.toString()}`)
        const result = await response.json()
        if (!response.ok) {
          throw new Error(result.error || 'Failed to load piece details.')
        }

        if (!cancelled) {
          setItems(result.items ?? [])
          setItemsTotal(result.total ?? 0)
        }
      } catch (loadError) {
        if (!cancelled) {
          setItemsError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load piece details.'
          )
        }
      } finally {
        if (!cancelled) setItemsLoading(false)
      }
    }

    void loadItems()
    return () => {
      cancelled = true
    }
  }, [canManage, includeInactive, itemsPage, selectedProductId])

  const lowStockCount = materials.filter(
    (material) =>
      material.current_stock > 0 &&
      material.current_stock <= Number(material.reorder_level)
  ).length
  const outOfStockCount = materials.filter(
    (material) => material.current_stock <= 0
  ).length
  const itemPageCount = Math.max(1, Math.ceil(itemsTotal / 50))

  function showIndividualItems(material: Material) {
    if (material.tracking_method !== 'INDIVIDUAL') return
    if (selectedProductId === material.id) {
      setSelectedProductId('')
      setItems([])
      setItemsTotal(0)
    } else {
      setSelectedProductId(material.id)
      setItems([])
      setItemsTotal(0)
    }
    setItemsPage(1)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Inventory</h1>
        <p className="mt-1 text-sm text-gray-500">
          Review available stock and inspect individually tracked pieces and offcuts.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Materials shown</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">{materials.length}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Low stock</p>
          <p className="mt-2 text-3xl font-bold text-amber-600">{lowStockCount}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Out of stock</p>
          <p className="mt-2 text-3xl font-bold text-red-600">{outOfStockCount}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search material name, code or category..."
          aria-label="Search inventory"
          className={`${inputClass} sm:max-w-md`}
        />
        {canManage && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(event) => setIncludeInactive(event.target.checked)}
              className="h-4 w-4 rounded"
            />
            Include inactive materials
          </label>
        )}
      </div>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="font-semibold text-gray-900">Stock by material</h2>
        </div>
        {loading ? (
          <p className="p-10 text-center text-sm text-gray-500">
            Loading inventory...
          </p>
        ) : materials.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-medium text-gray-800">No materials found</p>
            <p className="mt-1 text-sm text-gray-500">
              Add a material or change the search.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3">Material</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Tracking</th>
                  <th className="px-5 py-3">Available stock</th>
                  <th className="px-5 py-3">Reorder level</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {materials.map((material) => {
                  const outOfStock = material.current_stock <= 0
                  const lowStock =
                    !outOfStock &&
                    material.current_stock <= Number(material.reorder_level)

                  return (
                    <tr key={material.id} className="hover:bg-gray-50">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">{material.name}</p>
                        <p className="mt-1 text-xs text-gray-500">{material.sku}</p>
                      </td>
                      <td className="px-5 py-4 text-gray-600">
                        {material.category || '—'}
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                          {material.tracking_method}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-semibold text-gray-900">
                        {formatQuantity(material.current_stock)}{' '}
                        {material.tracking_method === 'INDIVIDUAL'
                          ? 'piece(s)'
                          : material.unit}
                      </td>
                      <td className="px-5 py-4 text-gray-600">
                        {formatQuantity(Number(material.reorder_level))}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            outOfStock
                              ? 'bg-red-100 text-red-700'
                              : lowStock
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-green-100 text-green-700'
                          }`}
                        >
                          {outOfStock ? 'Out of stock' : lowStock ? 'Low stock' : 'In stock'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        {material.tracking_method === 'INDIVIDUAL' ? (
                          <button
                            type="button"
                            onClick={() => showIndividualItems(material)}
                            className="font-medium text-blue-600 hover:text-blue-800"
                          >
                            {selectedProductId === material.id ? 'Hide pieces' : 'View pieces'}
                          </button>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedMaterial && (
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-5 py-4">
            <div>
              <h2 className="font-semibold text-gray-900">
                Individual pieces: {selectedMaterial.name}
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                {itemsTotal} piece record(s), including available, issued and offcut records.
              </p>
            </div>
          </div>

          {itemsError && (
            <p role="alert" className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {itemsError}
            </p>
          )}
          {itemsLoading ? (
            <p className="p-8 text-center text-sm text-gray-500">
              Loading piece records...
            </p>
          ) : items.length === 0 ? (
            <p className="p-8 text-center text-sm text-gray-500">
              No individual pieces have been received for this material yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-5 py-3">Inventory code</th>
                    <th className="px-5 py-3">Type</th>
                    <th className="px-5 py-3">Parent piece</th>
                    <th className="px-5 py-3">Original length</th>
                    <th className="px-5 py-3">Current length</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-4 font-medium text-gray-900">
                        {item.inventory_code}
                      </td>
                      <td className="px-5 py-4 text-gray-600">{item.item_type}</td>
                      <td className="px-5 py-4 text-gray-600">
                        {item.parent_inventory_code || '—'}
                      </td>
                      <td className="px-5 py-4 text-gray-600">
                        {item.original_length == null
                          ? '—'
                          : `${formatQuantity(Number(item.original_length))} ${item.length_unit ?? ''}`}
                      </td>
                      <td className="px-5 py-4 text-gray-600">
                        {item.current_length == null
                          ? '—'
                          : `${formatQuantity(Number(item.current_length))} ${item.length_unit ?? ''}`}
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
                          {item.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-gray-600">
                        {new Date(item.received_at).toLocaleDateString('en-LK')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-sm">
            <span className="text-gray-500">
              Page {itemsPage} of {itemPageCount}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setItemsPage((page) => Math.max(1, page - 1))}
                disabled={itemsPage <= 1 || itemsLoading}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-gray-700 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() =>
                  setItemsPage((page) => Math.min(itemPageCount, page + 1))
                }
                disabled={itemsPage >= itemPageCount || itemsLoading}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-gray-700 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
