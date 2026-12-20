'use client'

import { formatLength } from '@/lib/length'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'

type IssueItem = {
  id: string
  product_id: string
  product_sku: string
  product_name: string
  tracking_method: 'INDIVIDUAL' | 'BULK'
  unit: string
  quantity: number
  returned_quantity: number
  outstanding_quantity: number
  inventory_item_id: string | null
  inventory_code: string | null
  inventory_status: string | null
  length: number | null
  length_unit: string | null
}

type Issue = {
  id: string
  transaction_code: string
  transaction_date: string
  reference_number: string | null
  job_code: string
  job_title: string
  items: IssueItem[]
}

type ReturnItem = {
  product_sku: string
  product_name: string
  unit: string
  quantity: number
  inventory_code: string | null
  length: number | null
  length_unit: string | null
}

type MaterialReturn = {
  id: string
  transaction_code: string
  transaction_date: string
  reference_number: string | null
  issue_code: string
  job_code: string
  job_title: string
  notes: string | null
  items: ReturnItem[]
}

type ReturnData = {
  issues: Issue[]
  returns: MaterialReturn[]
}

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'

function formatQuantity(value: number) {
  return Number(value || 0).toLocaleString('en-LK', {
    maximumFractionDigits: 3,
  })
}

function canReturn(item: IssueItem) {
  if (item.tracking_method === 'INDIVIDUAL') {
    return (
      item.inventory_status === 'ISSUED' &&
      Number(item.returned_quantity) < Number(item.quantity)
    )
  }

  return Number(item.outstanding_quantity) > 0
}

export default function MaterialReturnsManagement({
  userRole,
}: {
  userRole: string
}) {
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [issues, setIssues] = useState<Issue[]>([])
  const [returns, setReturns] = useState<MaterialReturn[]>([])
  const [issueId, setIssueId] = useState('')
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [selectedPieces, setSelectedPieces] = useState<string[]>([])
  const [referenceNumber, setReferenceNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadData = useCallback(async (): Promise<ReturnData> => {
    const [issuesResponse, returnsResponse] = await Promise.all([
      fetch('/api/material-issues'),
      fetch('/api/material-returns'),
    ])
    const [issuesResult, returnsResult] = await Promise.all([
      issuesResponse.json(),
      returnsResponse.json(),
    ])
    const failedResponse = [
      { response: issuesResponse, data: issuesResult },
      { response: returnsResponse, data: returnsResult },
    ].find(({ response }) => !response.ok)

    if (failedResponse) {
      throw new Error(
        failedResponse.data.error ||
          `Request failed (${failedResponse.response.status}).`
      )
    }

    return {
      issues: issuesResult.issues as Issue[],
      returns: returnsResult.returns as MaterialReturn[],
    }
  }, [])

  const returnableIssues = useMemo(
    () => issues.filter((issue) => issue.items.some(canReturn)),
    [issues]
  )
  const selectedIssue = returnableIssues.find((issue) => issue.id === issueId)

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      try {
        const data = await loadData()
        if (!cancelled) {
          setIssues(data.issues)
          setReturns(data.returns)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load material return data.'
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void fetchData()
    return () => {
      cancelled = true
    }
  }, [loadData])

  function updateBulkQuantity(itemId: string, value: string) {
    setQuantities((current) => ({ ...current, [itemId]: value }))
  }

  function togglePiece(itemId: string, checked: boolean) {
    setSelectedPieces((current) =>
      checked
        ? [...current, itemId]
        : current.filter((selectedId) => selectedId !== itemId)
    )
  }

  function selectIssue(nextIssueId: string) {
    setIssueId(nextIssueId)
    setQuantities({})
    setSelectedPieces([])
    setError('')
    setSuccess('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedIssue) {
      setError('Select an original material issue.')
      return
    }

    const lines: { issue_item_id: string; quantity: number }[] = []
    for (const item of selectedIssue.items) {
      if (!canReturn(item)) continue

      if (item.tracking_method === 'INDIVIDUAL') {
        if (selectedPieces.includes(item.id)) {
          lines.push({ issue_item_id: item.id, quantity: 1 })
        }
        continue
      }

      const rawQuantity = quantities[item.id] ?? ''
      if (!rawQuantity) continue
      const quantity = Number(rawQuantity)
      if (
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > Number(item.outstanding_quantity)
      ) {
        setError(
          `Return quantity for ${item.product_sku} must be greater than zero and no more than ${formatQuantity(item.outstanding_quantity)} ${item.unit}.`
        )
        return
      }
      lines.push({ issue_item_id: item.id, quantity })
    }

    if (lines.length === 0) {
      setError('Select an individual piece or enter a bulk return quantity.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch('/api/material-returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issue_transaction_id: selectedIssue.id,
          reference_number: referenceNumber.trim() || null,
          notes: notes.trim() || null,
          lines,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to post material return.')
      }

      const data = await loadData()
      setIssues(data.issues)
      setReturns(data.returns)
      setIssueId('')
      setQuantities({})
      setSelectedPieces([])
      setReferenceNumber('')
      setNotes('')
      setSuccess('Material return posted successfully.')
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to post material return.'
      )
    } finally {
      setSaving(false)
    }
  }

  if (!canManage) {
    return (
      <div className="rounded-xl border border-red-100 bg-white p-6">
        <h1 className="text-xl font-semibold text-red-700">Access restricted</h1>
        <p className="mt-2 text-sm text-gray-600">
          Only administrators and managers can return materials.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Material Returns</h1>
        <p className="mt-1 text-sm text-gray-600">
          Return unused bulk quantities or individual pieces from a posted job issue.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
      >
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Record a material return
          </h2>
        </div>

        <div>
          <label htmlFor="return-issue" className={labelClass}>
            Original material issue *
          </label>
          <select
            id="return-issue"
            className={inputClass}
            value={issueId}
            onChange={(event) => selectIssue(event.target.value)}
            disabled={loading || saving || returnableIssues.length === 0}
          >
            <option value="">Select a returnable issue</option>
            {returnableIssues.map((issue) => (
              <option key={issue.id} value={issue.id}>
                {issue.transaction_code} · {issue.job_code} · {issue.job_title}
              </option>
            ))}
          </select>
          {!loading && returnableIssues.length === 0 && (
            <p className="mt-2 text-sm text-gray-500">
              No issued materials are currently eligible for return.
            </p>
          )}
        </div>

        {selectedIssue && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-800">
              Returnable issue lines
            </h3>
            {selectedIssue.items.filter(canReturn).map((item) => (
              <div
                key={item.id}
                className="grid gap-3 rounded-lg border border-gray-200 p-4 md:grid-cols-[minmax(0,1fr)_220px]"
              >
                <div>
                  <p className="font-medium text-gray-900">
                    {item.product_sku} — {item.product_name}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">
                    {item.tracking_method === 'INDIVIDUAL'
                      ? `${item.inventory_code ?? 'Individual piece'} · Issued`
                      : `${formatQuantity(item.outstanding_quantity)} ${item.unit} remaining to return`}
                    {item.length
                      ? ` · ${formatLength(Number(item.length), item.length_unit)}`
                      : ''}
                  </p>
                </div>

                {item.tracking_method === 'INDIVIDUAL' ? (
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={selectedPieces.includes(item.id)}
                      onChange={(event) =>
                        togglePiece(item.id, event.target.checked)
                      }
                      disabled={saving}
                      className="h-4 w-4 rounded"
                    />
                    Return this piece
                  </label>
                ) : (
                  <div>
                    <label htmlFor={`return-qty-${item.id}`} className={labelClass}>
                      Return quantity ({item.unit})
                    </label>
                    <input
                      id={`return-qty-${item.id}`}
                      type="number"
                      min="0"
                      max={item.outstanding_quantity}
                      step={item.unit === 'Piece' ? 1 : 0.001}
                      value={quantities[item.id] ?? ''}
                      onChange={(event) =>
                        updateBulkQuantity(item.id, event.target.value)
                      }
                      disabled={saving}
                      className={inputClass}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="return-reference" className={labelClass}>
              Return reference (optional)
            </label>
            <input
              id="return-reference"
              maxLength={100}
              value={referenceNumber}
              onChange={(event) => setReferenceNumber(event.target.value)}
              disabled={saving}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="return-notes" className={labelClass}>
              Notes
            </label>
            <input
              id="return-notes"
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={saving}
              className={inputClass}
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="text-sm text-green-700">
            {success}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || saving || !selectedIssue}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Posting material return...' : 'Post material return'}
        </button>
      </form>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="text-lg font-semibold text-gray-900">Recent returns</h2>
        </div>
        {loading ? (
          <p className="p-5 text-sm text-gray-500">Loading return history...</p>
        ) : returns.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">
            No material returns recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {returns.map((materialReturn) => (
              <article key={materialReturn.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {materialReturn.transaction_code} · {materialReturn.issue_code}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {materialReturn.job_code}
                      {materialReturn.job_title
                        ? ` · ${materialReturn.job_title}`
                        : ''}
                      {' · '}
                      {new Date(materialReturn.transaction_date).toLocaleString(
                        'en-LK'
                      )}
                      {materialReturn.reference_number
                        ? ` · Ref: ${materialReturn.reference_number}`
                        : ''}
                    </p>
                  </div>
                  <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
                    Posted
                  </span>
                </div>
                <ul className="mt-3 space-y-1 text-sm text-gray-700">
                  {materialReturn.items.map((item, index) => (
                    <li key={`${materialReturn.id}-${index}`}>
                      {item.product_sku} — {item.product_name}:{' '}
                      {item.inventory_code
                        ? item.inventory_code
                        : `${formatQuantity(Number(item.quantity))} ${item.unit}`}
                      {item.length
                        ? ` · ${formatLength(Number(item.length), item.length_unit)}`
                        : ''}
                    </li>
                  ))}
                </ul>
                {materialReturn.notes && (
                  <p className="mt-2 text-sm text-gray-500">
                    {materialReturn.notes}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
