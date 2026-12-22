'use client'

import { formatLength } from '@/lib/length'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'

type Material = {
  id: string
  sku: string
  name: string
  unit: string
  tracking_method: 'INDIVIDUAL' | 'BULK'
  cost_price: number | null
}

type IssueItem = {
  id: string
  product_id: string
  product_sku: string
  product_name: string
  tracking_method: 'INDIVIDUAL' | 'BULK'
  unit: string
  quantity: number
  outstanding_quantity: number
  inventory_item_id: string | null
  inventory_code: string | null
  inventory_status: string | null
}

type Issue = {
  id: string
  transaction_code: string
  job_code: string
  job_title: string
  items: IssueItem[]
}

type AvailablePiece = {
  id: string
  inventory_code: string
  current_length: number | null
  length_unit: string | null
  status: string
}

type ScrapSale = {
  id: string
  sale_code: string
  weight_kg: number
  selling_price_per_kg: number
  total_value: number
  buyer_name: string | null
  reference_number: string | null
  notes: string | null
  sold_at: string
}

type ScrapRecord = {
  id: string
  scrap_code: string
  transaction_code: string
  product_id: string
  product_sku: string
  product_name: string
  unit: string
  inventory_item_id: string | null
  inventory_code: string | null
  source_inventory_status: string | null
  source_issue_item_id: string | null
  source_issue_code: string | null
  job_code: string
  job_title: string
  weight_kg: number
  sold_weight_kg: number
  status: 'AVAILABLE' | 'SOLD' | 'DISPOSED'
  cost_per_kg: number
  selling_price_per_kg: number | null
  total_selling_value: number
  sold_at: string | null
  notes: string | null
  created_at: string
  sales: ScrapSale[]
}

type ScrapData = {
  scraps: ScrapRecord[]
  materials: Material[]
  issues: Issue[]
}

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'

function formatQuantity(value: number) {
  return Number(value || 0).toLocaleString('en-LK', {
    maximumFractionDigits: 3,
  })
}

function formatMoney(value: number) {
  return Number(value || 0).toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export default function ScrapManagement({
  userRole,
  openMaterials,
}: {
  userRole: string
  openMaterials: () => void
}) {
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [materials, setMaterials] = useState<Material[]>([])
  const [issues, setIssues] = useState<Issue[]>([])
  const [scraps, setScraps] = useState<ScrapRecord[]>([])
  const [existing, setExisting] = useState(true)
  const [label, setLabel] = useState('')
  const [productId, setProductId] = useState('')
  const [availablePieces, setAvailablePieces] = useState<AvailablePiece[]>([])
  const [loadingPieces, setLoadingPieces] = useState(false)
  const [sourceSelection, setSourceSelection] = useState('')
  const [bulkIssueItemId, setBulkIssueItemId] = useState('')
  const [weightKg, setWeightKg] = useState('')
  const [costPerKg, setCostPerKg] = useState('')
  const [sellingPricePerKg, setSellingPricePerKg] = useState('')
  const [notes, setNotes] = useState('')
  const [activeSaleId, setActiveSaleId] = useState('')
  const [saleWeightKg, setSaleWeightKg] = useState('')
  const [salePricePerKg, setSalePricePerKg] = useState('')
  const [buyerName, setBuyerName] = useState('')
  const [saleReference, setSaleReference] = useState('')
  const [saleNotes, setSaleNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [revision, refresh] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadData = useCallback(async (): Promise<ScrapData> => {
    const [scrapResponse, issueResponse] = await Promise.all([
      fetch('/api/material-scrap'),
      fetch('/api/material-issues'),
    ])
    const [scrapResult, issueResult] = await Promise.all([
      scrapResponse.json(),
      issueResponse.json(),
    ])
    const failedResponse = [
      { response: scrapResponse, data: scrapResult },
      { response: issueResponse, data: issueResult },
    ].find(({ response }) => !response.ok)

    if (failedResponse) {
      throw new Error(
        failedResponse.data.error || `Request failed (${failedResponse.response.status}).`,
      )
    }

    return {
      scraps: scrapResult.scraps as ScrapRecord[],
      materials: scrapResult.materials as Material[],
      issues: issueResult.issues as Issue[],
    }
  }, [])

  const selectedMaterial = materials.find((material) => material.id === productId)
  const eligibleIssuedPieces = useMemo(
    () =>
      issues.flatMap((issue) =>
        issue.items
          .filter(
            (item) =>
              item.product_id === productId &&
              item.tracking_method === 'INDIVIDUAL' &&
              item.inventory_item_id !== null &&
              item.inventory_status === 'ISSUED',
          )
          .map((item) => ({ issue, item })),
      ),
    [issues, productId],
  )
  const eligibleBulkIssueLines = useMemo(
    () =>
      issues.flatMap((issue) =>
        issue.items
          .filter(
            (item) =>
              item.product_id === productId &&
              item.tracking_method === 'BULK' &&
              Number(item.outstanding_quantity) > 0 &&
              ['kg', 'kilogram', 'kilograms'].includes(item.unit.trim().toLowerCase()),
          )
          .map((item) => ({ issue, item })),
      ),
    [issues, productId],
  )

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      try {
        const data = await loadData()
        if (!cancelled) {
          setScraps(data.scraps)
          setMaterials(data.materials)
          setIssues(data.issues)
        }
      } catch (loadError) {
        if (!cancelled) {
          setFailed(true)
          setError(loadError instanceof Error ? loadError.message : 'Unable to load scrap data.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void fetchData()
    return () => {
      cancelled = true
    }
  }, [loadData, revision])

  useEffect(() => {
    const material = selectedMaterial
    if (!material || material.tracking_method !== 'INDIVIDUAL') return

    let cancelled = false

    async function fetchPieces(materialId: string) {
      try {
        const params = new URLSearchParams({
          product_id: materialId,
          available_only: 'true',
        })
        const response = await fetch(`/api/inventory/items?${params.toString()}`)
        const result = await response.json()
        if (!response.ok) {
          throw new Error(result.error || 'Failed to load available pieces.')
        }
        if (!cancelled) setAvailablePieces(result.items as AvailablePiece[])
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load available inventory pieces.',
          )
        }
      } finally {
        if (!cancelled) setLoadingPieces(false)
      }
    }

    void fetchPieces(material.id)
    return () => {
      cancelled = true
    }
  }, [selectedMaterial])

  function resetScrapSource(nextProductId: string) {
    const nextMaterial = materials.find((material) => material.id === nextProductId)
    setProductId(nextProductId)
    setAvailablePieces([])
    setLoadingPieces(nextMaterial?.tracking_method === 'INDIVIDUAL')
    setSourceSelection('')
    setBulkIssueItemId('')
    setCostPerKg('')
    setSellingPricePerKg('')
    setError('')
    setSuccess('')
  }

  async function handleRecordScrap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!existing && !selectedMaterial) {
      setError('Select a material for the scrap record.')
      return
    }

    let inventoryItemId: string | null = null
    let issueTransactionId: string | null = null
    let sourceIssueItemId: string | null = null

    if (!existing && selectedMaterial?.tracking_method === 'INDIVIDUAL') {
      if (sourceSelection.startsWith('available:')) {
        inventoryItemId = sourceSelection.slice('available:'.length)
      } else if (sourceSelection.startsWith('issued:')) {
        const [, issueId, issueItemId] = sourceSelection.split(':')
        issueTransactionId = issueId ?? null
        inventoryItemId =
          eligibleIssuedPieces.find(
            ({ issue, item }) => issue.id === issueId && item.id === issueItemId,
          )?.item.inventory_item_id ?? null
      } else {
        setError('Select an available stock piece or an issued piece.')
        return
      }
    } else if (!existing && bulkIssueItemId) {
      sourceIssueItemId = bulkIssueItemId
    }

    const weight = Number(weightKg)
    const cost = Number(costPerKg)
    const salePrice = sellingPricePerKg ? Number(sellingPricePerKg) : null
    if (
      !Number.isFinite(weight) ||
      weight <= 0 ||
      !Number.isFinite(cost) ||
      cost < 0 ||
      (salePrice !== null && (!Number.isFinite(salePrice) || salePrice < 0))
    ) {
      setError('Enter a valid scrap weight and cost/selling prices.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/material-scrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: existing ? 'existing' : 'stock',
          label: existing ? label.trim() : undefined,
          product_id: existing ? null : selectedMaterial?.id,
          weight_kg: weight,
          cost_per_kg: cost,
          selling_price_per_kg: salePrice,
          inventory_item_id: inventoryItemId,
          source_issue_item_id: sourceIssueItemId,
          issue_transaction_id: issueTransactionId,
          notes: notes.trim() || null,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to record scrap material.')
      }

      const data = await loadData()
      setScraps(data.scraps)
      setMaterials(data.materials)
      setIssues(data.issues)
      setProductId('')
      setAvailablePieces([])
      setLoadingPieces(false)
      setSourceSelection('')
      setBulkIssueItemId('')
      setLabel('')
      setWeightKg('')
      setCostPerKg('')
      setSellingPricePerKg('')
      setNotes('')
      setSuccess('Scrap material recorded successfully.')
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : 'Unable to record scrap material.',
      )
    } finally {
      setSaving(false)
    }
  }

  function openSaleForm(scrap: ScrapRecord) {
    setActiveSaleId(scrap.id)
    setSaleWeightKg(formatQuantity(scrap.weight_kg - scrap.sold_weight_kg).replace(/,/g, ''))
    setSalePricePerKg(scrap.selling_price_per_kg === null ? '' : String(scrap.selling_price_per_kg))
    setBuyerName('')
    setSaleReference('')
    setSaleNotes('')
    setError('')
    setSuccess('')
  }

  async function handleSellScrap(event: FormEvent<HTMLFormElement>, scrap: ScrapRecord) {
    event.preventDefault()
    const weight = Number(saleWeightKg)
    const price = salePricePerKg ? Number(salePricePerKg) : null
    if (
      !Number.isFinite(weight) ||
      weight <= 0 ||
      weight > scrap.weight_kg - scrap.sold_weight_kg ||
      (price !== null && (!Number.isFinite(price) || price < 0))
    ) {
      setError('Enter a valid sale weight and selling price.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/material-scrap/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scrap_id: scrap.id,
          weight_kg: weight,
          selling_price_per_kg: price,
          buyer_name: buyerName.trim() || null,
          reference_number: saleReference.trim() || null,
          notes: saleNotes.trim() || null,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to record scrap sale.')
      }

      const data = await loadData()
      setScraps(data.scraps)
      setMaterials(data.materials)
      setIssues(data.issues)
      setActiveSaleId('')
      setSuccess('Scrap sale recorded successfully.')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to record scrap sale.')
    } finally {
      setSaving(false)
    }
  }

  if (!canManage) {
    return (
      <div className="rounded-xl border border-red-100 bg-white p-6">
        <h1 className="text-xl font-semibold text-red-700">Access restricted</h1>
        <p className="mt-2 text-sm text-gray-600">
          Only administrators and managers can manage scrap.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Scrap Management</h1>
        <p className="mt-1 text-sm text-gray-600">
          Record scrap weight and value separately from reusable offcuts, then track partial or full
          scrap sales.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 rounded-xl border border-(--brand-line) bg-white p-2">
        {[true, false].map((mode) => (
          <button
            type="button"
            key={String(mode)}
            disabled={saving}
            aria-pressed={existing === mode}
            onClick={() => {
              if (existing !== mode) {
                resetScrapSource('')
                setExisting(mode)
                setLabel('')
                setWeightKg('')
                setNotes('')
              }
            }}
            className="rounded-lg px-4 py-2 text-sm font-medium aria-pressed:bg-(--brand-brown) aria-pressed:text-white"
          >
            {mode ? 'Existing scrap' : 'From materials'}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
          {success}
        </p>
      )}
      {loading ? (
        <p role="status">Loading materials…</p>
      ) : failed || (!existing && !materials.length) ? (
        <section className="space-y-3 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">
            {failed ? 'Scrap data unavailable' : 'No active materials'}
          </h2>
          {!failed && (
            <p className="text-sm text-stone-600">
              To record material scrap, activate an existing material or add a new one. Previous
              scrap records stay available.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {!failed && (
              <button
                onClick={openMaterials}
                className="rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white"
              >
                Manage materials
              </button>
            )}
            <button
              disabled={saving}
              className="rounded-lg border border-(--brand-line) px-4 py-2.5 text-sm"
              onClick={() => {
                setError('')
                setLoading(true)
                setFailed(false)
                refresh((n) => n + 1)
              }}
            >
              {failed ? 'Retry' : 'Refresh'}
            </button>
          </div>
        </section>
      ) : (
        <form
          onSubmit={handleRecordScrap}
          className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
        >
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {existing ? 'Record existing workshop scrap' : 'Record scrap material'}
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {existing ? (
              <>
                <label className={labelClass}>
                  Scrap type *
                  <input
                    required
                    maxLength={120}
                    disabled={saving}
                    className={inputClass}
                    placeholder="Mixed steel, old iron, aluminium…"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                  />
                </label>
                <p className="self-center text-sm text-stone-600">
                  For scrap already in the workshop. No job or stock deduction. Exclude reusable
                  offcuts and scrap already recorded.
                </p>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="scrap-product" className={labelClass}>
                    Material *
                  </label>
                  <select
                    id="scrap-product"
                    className={inputClass}
                    value={productId}
                    onChange={(event) => resetScrapSource(event.target.value)}
                    disabled={loading || saving}
                  >
                    <option value="">Select material</option>
                    {materials.map((material) => (
                      <option key={material.id} value={material.id}>
                        {material.sku} — {material.name} ({material.tracking_method})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedMaterial?.tracking_method === 'INDIVIDUAL' ? (
                  <div>
                    <label htmlFor="scrap-source-piece" className={labelClass}>
                      Source piece *
                    </label>
                    <select
                      id="scrap-source-piece"
                      className={inputClass}
                      value={sourceSelection}
                      onChange={(event) => setSourceSelection(event.target.value)}
                      disabled={saving || loadingPieces}
                    >
                      <option value="">
                        {loadingPieces ? 'Loading pieces...' : 'Select source piece'}
                      </option>
                      <optgroup label="Available in inventory">
                        {availablePieces.map((piece) => (
                          <option key={piece.id} value={`available:${piece.id}`}>
                            {piece.inventory_code}
                            {piece.current_length
                              ? ` · ${formatLength(Number(piece.current_length), piece.length_unit)}`
                              : ''}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Issued to jobs">
                        {eligibleIssuedPieces.map(({ issue, item }) => (
                          <option
                            key={`${issue.id}-${item.id}`}
                            value={`issued:${issue.id}:${item.id}`}
                          >
                            {item.inventory_code ?? 'Piece'} · {issue.job_code} ·{' '}
                            {issue.transaction_code}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Available pieces are removed from stock. Issued pieces are associated with
                      their job and are not deducted again.
                    </p>
                  </div>
                ) : selectedMaterial &&
                  selectedMaterial.tracking_method === 'BULK' &&
                  ['kg', 'kilogram', 'kilograms'].includes(
                    selectedMaterial.unit.trim().toLowerCase(),
                  ) ? (
                  <div>
                    <label htmlFor="scrap-bulk-issue" className={labelClass}>
                      Source job issue (optional)
                    </label>
                    <select
                      id="scrap-bulk-issue"
                      className={inputClass}
                      value={bulkIssueItemId}
                      onChange={(event) => setBulkIssueItemId(event.target.value)}
                      disabled={saving}
                    >
                      <option value="">Record without linking an issue</option>
                      {eligibleBulkIssueLines.map(({ issue, item }) => (
                        <option key={item.id} value={item.id}>
                          {issue.transaction_code} · {issue.job_code} ·{' '}
                          {formatQuantity(item.outstanding_quantity)} kg remaining
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Linked scrap weight counts as consumed against the issued kilogram quantity.
                    </p>
                  </div>
                ) : (
                  <div className="flex items-end text-sm text-gray-500">
                    This record does not change stock unless a source is selected.
                  </div>
                )}
              </>
            )}
            <div>
              <label htmlFor="scrap-weight" className={labelClass}>
                Scrap weight (kg) *
              </label>
              <input
                id="scrap-weight"
                type="number"
                min="0.001"
                step="0.001"
                value={weightKg}
                onChange={(event) => setWeightKg(event.target.value)}
                disabled={saving}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="scrap-cost" className={labelClass}>
                Cost per kg (LKR) {existing ? '· blank counts as zero' : '*'}
              </label>
              <input
                id="scrap-cost"
                type="number"
                min="0"
                step="0.01"
                value={costPerKg}
                onChange={(event) => setCostPerKg(event.target.value)}
                disabled={saving}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="scrap-selling-price" className={labelClass}>
                Expected selling price per kg (LKR)
              </label>
              <input
                id="scrap-selling-price"
                type="number"
                min="0"
                step="0.01"
                value={sellingPricePerKg}
                onChange={(event) => setSellingPricePerKg(event.target.value)}
                disabled={saving}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="scrap-notes" className={labelClass}>
              Notes
            </label>
            <input
              id="scrap-notes"
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={saving}
              className={inputClass}
            />
          </div>

          <button
            type="submit"
            disabled={loading || saving || (existing ? !label.trim() : !productId)}
            className="rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Recording scrap...' : 'Record scrap'}
          </button>
        </form>
      )}

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="text-lg font-semibold text-gray-900">Scrap records</h2>
        </div>
        {failed ? null : loading ? (
          <p className="p-5 text-sm text-gray-500">Loading scrap records...</p>
        ) : scraps.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">No scrap records found.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {scraps.map((scrap) => {
              const remainingWeight = scrap.weight_kg - scrap.sold_weight_kg
              return (
                <article key={scrap.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-gray-900">
                        {scrap.scrap_code} · {scrap.product_sku} — {scrap.product_name}
                      </h3>
                      <p className="mt-1 text-sm text-gray-500">
                        {scrap.transaction_code}
                        {scrap.inventory_code ? ` · ${scrap.inventory_code}` : ''}
                        {scrap.source_issue_code ? ` · ${scrap.source_issue_code}` : ''}
                        {scrap.job_code ? ` · ${scrap.job_code}` : ''}
                        {' · '}
                        {new Date(scrap.created_at).toLocaleString('en-LK')}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        scrap.status === 'AVAILABLE'
                          ? 'bg-green-50 text-green-700'
                          : scrap.status === 'SOLD'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {scrap.status}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-2 text-sm text-gray-700 sm:grid-cols-2 lg:grid-cols-4">
                    <p>
                      Weight: <strong>{formatQuantity(scrap.weight_kg)} kg</strong>
                    </p>
                    <p>
                      Sold: <strong>{formatQuantity(scrap.sold_weight_kg)} kg</strong>
                    </p>
                    <p>
                      Remaining: <strong>{formatQuantity(remainingWeight)} kg</strong>
                    </p>
                    <p>
                      Cost/kg: <strong>LKR {formatMoney(scrap.cost_per_kg)}</strong>
                    </p>
                    <p>
                      Expected sale/kg:{' '}
                      <strong>
                        {scrap.selling_price_per_kg === null
                          ? 'Not set'
                          : `LKR ${formatMoney(scrap.selling_price_per_kg)}`}
                      </strong>
                    </p>
                    <p>
                      Sale value to date:{' '}
                      <strong>LKR {formatMoney(scrap.total_selling_value)}</strong>
                    </p>
                  </div>

                  {scrap.status === 'AVAILABLE' && remainingWeight > 0 && (
                    <div className="mt-4">
                      {activeSaleId === scrap.id ? (
                        <form
                          onSubmit={(event) => handleSellScrap(event, scrap)}
                          className="grid gap-3 rounded-lg bg-gray-50 p-4 md:grid-cols-2"
                        >
                          <div>
                            <label htmlFor={`sale-weight-${scrap.id}`} className={labelClass}>
                              Sale weight (kg)
                            </label>
                            <input
                              id={`sale-weight-${scrap.id}`}
                              type="number"
                              min="0.001"
                              max={remainingWeight}
                              step="0.001"
                              value={saleWeightKg}
                              onChange={(event) => setSaleWeightKg(event.target.value)}
                              disabled={saving}
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label htmlFor={`sale-price-${scrap.id}`} className={labelClass}>
                              Selling price per kg (LKR)
                            </label>
                            <input
                              id={`sale-price-${scrap.id}`}
                              type="number"
                              min="0"
                              step="0.01"
                              required
                              value={salePricePerKg}
                              onChange={(event) => setSalePricePerKg(event.target.value)}
                              disabled={saving}
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label htmlFor={`sale-buyer-${scrap.id}`} className={labelClass}>
                              Buyer (optional)
                            </label>
                            <input
                              id={`sale-buyer-${scrap.id}`}
                              maxLength={150}
                              value={buyerName}
                              onChange={(event) => setBuyerName(event.target.value)}
                              disabled={saving}
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label htmlFor={`sale-reference-${scrap.id}`} className={labelClass}>
                              Sale reference (optional)
                            </label>
                            <input
                              id={`sale-reference-${scrap.id}`}
                              maxLength={100}
                              value={saleReference}
                              onChange={(event) => setSaleReference(event.target.value)}
                              disabled={saving}
                              className={inputClass}
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label htmlFor={`sale-notes-${scrap.id}`} className={labelClass}>
                              Sale notes
                            </label>
                            <input
                              id={`sale-notes-${scrap.id}`}
                              maxLength={2000}
                              value={saleNotes}
                              onChange={(event) => setSaleNotes(event.target.value)}
                              disabled={saving}
                              className={inputClass}
                            />
                          </div>
                          <div className="flex flex-wrap gap-2 md:col-span-2">
                            <button
                              type="submit"
                              disabled={saving}
                              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              {saving ? 'Recording sale...' : 'Post scrap sale'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveSaleId('')}
                              disabled={saving}
                              className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-white disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openSaleForm(scrap)}
                          className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
                        >
                          Record scrap sale
                        </button>
                      )}
                    </div>
                  )}

                  {scrap.sales.length > 0 && (
                    <div className="mt-4 border-t border-gray-100 pt-3">
                      <h4 className="text-sm font-semibold text-gray-800">Sale history</h4>
                      <ul className="mt-2 space-y-2 text-sm text-gray-600">
                        {scrap.sales.map((sale) => (
                          <li key={sale.id}>
                            {sale.sale_code} · {formatQuantity(sale.weight_kg)} kg · LKR{' '}
                            {formatMoney(sale.selling_price_per_kg)}/kg · LKR{' '}
                            {formatMoney(sale.total_value)}
                            {sale.buyer_name ? ` · ${sale.buyer_name}` : ''}
                            {' · '}
                            {new Date(sale.sold_at).toLocaleString('en-LK')}
                            {sale.reference_number ? ` · Ref: ${sale.reference_number}` : ''}
                            {sale.notes ? ` · ${sale.notes}` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {scrap.notes && <p className="mt-3 text-sm text-gray-500">{scrap.notes}</p>}
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
