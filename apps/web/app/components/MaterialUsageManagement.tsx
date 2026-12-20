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
  consumed_quantity: number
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
  job_code: string
  job_title: string
  items: IssueItem[]
}

type UsageItem = {
  product_sku: string
  product_name: string
  unit: string
  quantity: number
  total_cost: number
  inventory_code: string | null
  length: number | null
  length_unit: string | null
}

type UsageRecord = {
  id: string
  usage_code: string
  usage_date: string
  issue_code: string
  job_code: string
  job_title: string
  notes: string | null
  items: UsageItem[]
}

type UsageData = {
  issues: Issue[]
  usage: UsageRecord[]
}

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'

function formatQuantity(value: number) {
  return Number(value || 0).toLocaleString('en-LK', {
    maximumFractionDigits: 3,
  })
}

function canUse(item: IssueItem) {
  if (item.tracking_method === 'INDIVIDUAL') {
    return (
      item.inventory_item_id !== null &&
      item.inventory_status === 'ISSUED' &&
      Number(item.outstanding_quantity) > 0
    )
  }

  return Number(item.outstanding_quantity) > 0
}

export default function MaterialUsageManagement({
  userRole,
}: {
  userRole: string
}) {
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [issues, setIssues] = useState<Issue[]>([])
  const [usage, setUsage] = useState<UsageRecord[]>([])
  const [issueId, setIssueId] = useState('')
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [selectedPieces, setSelectedPieces] = useState<string[]>([])
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadData = useCallback(async (): Promise<UsageData> => {
    const [issuesResponse, usageResponse] = await Promise.all([
      fetch('/api/material-issues'),
      fetch('/api/material-usage'),
    ])
    const [issuesResult, usageResult] = await Promise.all([
      issuesResponse.json(),
      usageResponse.json(),
    ])
    const failedResponse = [
      { response: issuesResponse, data: issuesResult },
      { response: usageResponse, data: usageResult },
    ].find(({ response }) => !response.ok)

    if (failedResponse) {
      throw new Error(
        failedResponse.data.error ||
          `Request failed (${failedResponse.response.status}).`
      )
    }

    return {
      issues: issuesResult.issues as Issue[],
      usage: usageResult.usage as UsageRecord[],
    }
  }, [])

  const eligibleIssues = useMemo(
    () => issues.filter((issue) => issue.items.some(canUse)),
    [issues]
  )
  const selectedIssue = eligibleIssues.find((issue) => issue.id === issueId)

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      try {
        const data = await loadData()
        if (!cancelled) {
          setIssues(data.issues)
          setUsage(data.usage)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load material usage data.'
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

  function selectIssue(nextIssueId: string) {
    setIssueId(nextIssueId)
    setQuantities({})
    setSelectedPieces([])
    setError('')
    setSuccess('')
  }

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedIssue) {
      setError('Select an original material issue.')
      return
    }

    const lines: { issue_item_id: string; quantity: number }[] = []
    for (const item of selectedIssue.items) {
      if (!canUse(item)) continue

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
          `Usage for ${item.product_sku} must be greater than zero and no more than ${formatQuantity(item.outstanding_quantity)} ${item.unit}.`
        )
        return
      }
      lines.push({ issue_item_id: item.id, quantity })
    }

    if (lines.length === 0) {
      setError('Select an individual piece or enter a bulk usage quantity.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch('/api/material-usage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issue_transaction_id: selectedIssue.id,
          notes: notes.trim() || null,
          lines,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to record material usage.')
      }

      const data = await loadData()
      setIssues(data.issues)
      setUsage(data.usage)
      setIssueId('')
      setQuantities({})
      setSelectedPieces([])
      setNotes('')
      setSuccess('Material usage recorded successfully.')
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to record material usage.'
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
          Only administrators and managers can record material usage.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Material Usage</h1>
        <p className="mt-1 text-sm text-gray-600">
          Record material consumed on a job after issue. Usage does not reduce
          inventory a second time.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
      >
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Record job material usage
          </h2>
        </div>

        <div>
          <label htmlFor="usage-issue" className={labelClass}>
            Original material issue *
          </label>
          <select
            id="usage-issue"
            className={inputClass}
            value={issueId}
            onChange={(event) => selectIssue(event.target.value)}
            disabled={loading || saving || eligibleIssues.length === 0}
          >
            <option value="">Select an issue with outstanding material</option>
            {eligibleIssues.map((issue) => (
              <option key={issue.id} value={issue.id}>
                {issue.transaction_code} · {issue.job_code} · {issue.job_title}
              </option>
            ))}
          </select>
          {!loading && eligibleIssues.length === 0 && (
            <p className="mt-2 text-sm text-gray-500">
              No issued materials are currently available to record as consumed.
            </p>
          )}
        </div>

        {selectedIssue && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-800">
              Material lines still assigned to the job
            </h3>
            {selectedIssue.items.filter(canUse).map((item) => (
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
                      : `${formatQuantity(item.outstanding_quantity)} ${item.unit} available to consume`}
                    {item.length
                      ? ` · ${formatLength(Number(item.length), item.length_unit)}`
                      : ''}
                  </p>
                  {Number(item.consumed_quantity) > 0 && (
                    <p className="mt-1 text-xs text-gray-500">
                      Previously consumed:{' '}
                      {formatQuantity(Number(item.consumed_quantity))} {item.unit}
                    </p>
                  )}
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
                    Mark as consumed
                  </label>
                ) : (
                  <div>
                    <label htmlFor={`usage-qty-${item.id}`} className={labelClass}>
                      Consumed quantity ({item.unit})
                    </label>
                    <input
                      id={`usage-qty-${item.id}`}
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

        <div>
          <label htmlFor="usage-notes" className={labelClass}>
            Notes
          </label>
          <input
            id="usage-notes"
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            disabled={saving}
            className={inputClass}
          />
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
          {saving ? 'Recording usage...' : 'Record material usage'}
        </button>
      </form>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="text-lg font-semibold text-gray-900">Recent usage</h2>
        </div>
        {loading ? (
          <p className="p-5 text-sm text-gray-500">Loading usage history...</p>
        ) : usage.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">
            No material usage records found.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {usage.map((record) => (
              <article key={record.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {record.usage_code} · {record.issue_code} · {record.job_code}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {record.job_title} ·{' '}
                      {new Date(record.usage_date).toLocaleString('en-LK')}
                    </p>
                  </div>
                  <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
                    Recorded
                  </span>
                </div>
                <ul className="mt-3 space-y-1 text-sm text-gray-700">
                  {record.items.map((item, index) => (
                    <li key={`${record.id}-${index}`}>
                      {item.product_sku} — {item.product_name}:{' '}
                      {item.inventory_code
                        ? item.inventory_code
                        : `${formatQuantity(item.quantity)} ${item.unit}`}
                      {item.length
                        ? ` · ${formatLength(Number(item.length), item.length_unit)}`
                        : ''}
                      {' · '}
                      LKR {formatQuantity(item.total_cost)}
                    </li>
                  ))}
                </ul>
                {record.notes && (
                  <p className="mt-2 text-sm text-gray-500">{record.notes}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
