'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'

type IssueItem = {
  id: string
  product_id: string
  product_sku: string
  product_name: string
  tracking_method: 'INDIVIDUAL' | 'BULK'
  quantity: number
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

type CutHistory = {
  id: string
  transaction_code: string
  created_at: string
  source_length: number
  consumed_length: number
  remaining_length: number
  length_unit: string
  notes: string | null
  source_inventory_code: string
  offcut_inventory_code: string | null
  job_code: string
  job_title: string
  product_sku: string
  product_name: string
  cut_lengths: { id: string; cut_length: number }[]
}

type CuttingData = {
  issues: Issue[]
  cuts: CutHistory[]
}

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'

function formatQuantity(value: number) {
  return Number(value || 0).toLocaleString('en-LK', {
    maximumFractionDigits: 3,
  })
}

function isCuttable(item: IssueItem) {
  return (
    item.tracking_method === 'INDIVIDUAL' &&
    item.inventory_item_id !== null &&
    item.inventory_status === 'ISSUED' &&
    item.length !== null &&
    Number(item.length) > 0 &&
    item.length_unit !== null
  )
}

export default function MaterialCuttingManagement({
  userRole,
}: {
  userRole: string
}) {
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [issues, setIssues] = useState<Issue[]>([])
  const [cuts, setCuts] = useState<CutHistory[]>([])
  const [issueId, setIssueId] = useState('')
  const [sourceItemId, setSourceItemId] = useState('')
  const [cutLengths, setCutLengths] = useState<string[]>([''])
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadData = useCallback(async (): Promise<CuttingData> => {
    const [issuesResponse, cutsResponse] = await Promise.all([
      fetch('/api/material-issues'),
      fetch('/api/material-cuts'),
    ])
    const [issuesResult, cutsResult] = await Promise.all([
      issuesResponse.json(),
      cutsResponse.json(),
    ])
    const failedResponse = [
      { response: issuesResponse, data: issuesResult },
      { response: cutsResponse, data: cutsResult },
    ].find(({ response }) => !response.ok)

    if (failedResponse) {
      throw new Error(
        failedResponse.data.error ||
          `Request failed (${failedResponse.response.status}).`
      )
    }

    return {
      issues: issuesResult.issues as Issue[],
      cuts: cutsResult.cuts as CutHistory[],
    }
  }, [])

  const eligibleIssues = useMemo(
    () => issues.filter((issue) => issue.items.some(isCuttable)),
    [issues]
  )
  const selectedIssue = eligibleIssues.find((issue) => issue.id === issueId)
  const eligiblePieces = selectedIssue?.items.filter(isCuttable) ?? []
  const selectedPiece = eligiblePieces.find(
    (item) => item.inventory_item_id === sourceItemId
  )
  const totalCutLength = cutLengths.reduce((total, rawLength) => {
    const value = Number(rawLength)
    return Number.isFinite(value) && value > 0 ? total + value : total
  }, 0)
  const sourceLength = Number(selectedPiece?.length ?? 0)
  const remainderLength =
    sourceLength > 0 && totalCutLength <= sourceLength
      ? sourceLength - totalCutLength
      : null

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      try {
        const data = await loadData()
        if (!cancelled) {
          setIssues(data.issues)
          setCuts(data.cuts)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load material cutting data.'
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
    setSourceItemId('')
    setCutLengths([''])
    setError('')
    setSuccess('')
  }

  function selectPiece(nextPieceId: string) {
    setSourceItemId(nextPieceId)
    setCutLengths([''])
    setError('')
    setSuccess('')
  }

  function updateCutLength(index: number, value: string) {
    setCutLengths((current) =>
      current.map((length, lengthIndex) =>
        lengthIndex === index ? value : length
      )
    )
  }

  function addCutLength() {
    if (cutLengths.length < 100) setCutLengths((current) => [...current, ''])
  }

  function removeCutLength(index: number) {
    setCutLengths((current) =>
      current.length > 1
        ? current.filter((_, lengthIndex) => lengthIndex !== index)
        : current
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedIssue || !selectedPiece?.inventory_item_id) {
      setError('Select a posted issue and an eligible individual piece.')
      return
    }

    const lengths = cutLengths
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value) && value > 0)

    if (lengths.length === 0 || lengths.length !== cutLengths.length) {
      setError('Enter a valid length for every cut.')
      return
    }

    const consumedLength = lengths.reduce((total, value) => total + value, 0)
    if (consumedLength > sourceLength) {
      setError(
        `Total cut length cannot exceed ${formatQuantity(sourceLength)} ${selectedPiece.length_unit}.`
      )
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch('/api/material-cuts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issue_transaction_id: selectedIssue.id,
          source_inventory_item_id: selectedPiece.inventory_item_id,
          cut_lengths: lengths,
          notes: notes.trim() || null,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'Failed to post material cut.')
      }

      const data = await loadData()
      setIssues(data.issues)
      setCuts(data.cuts)
      setIssueId('')
      setSourceItemId('')
      setCutLengths([''])
      setNotes('')
      setSuccess('Material cut recorded and reusable offcut added to inventory.')
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to post material cut.'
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
          Only administrators and managers can record material cuts.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Material Cutting & Offcuts</h1>
        <p className="mt-1 text-sm text-gray-600">
          Record cut lengths from an issued individual piece and return its exact
          reusable remainder to inventory.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
      >
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Record a material cut
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="cut-issue" className={labelClass}>
              Posted material issue *
            </label>
            <select
              id="cut-issue"
              className={inputClass}
              value={issueId}
              onChange={(event) => selectIssue(event.target.value)}
              disabled={loading || saving || eligibleIssues.length === 0}
            >
              <option value="">Select an issue with issued pieces</option>
              {eligibleIssues.map((issue) => (
                <option key={issue.id} value={issue.id}>
                  {issue.transaction_code} · {issue.job_code} · {issue.job_title}
                </option>
              ))}
            </select>
            {!loading && eligibleIssues.length === 0 && (
              <p className="mt-2 text-sm text-gray-500">
                No eligible issued individual pieces are available for cutting.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="cut-piece" className={labelClass}>
              Individual piece *
            </label>
            <select
              id="cut-piece"
              className={inputClass}
              value={sourceItemId}
              onChange={(event) => selectPiece(event.target.value)}
              disabled={saving || !selectedIssue}
            >
              <option value="">Select an issued piece</option>
              {eligiblePieces.map((item) => (
                <option
                  key={item.inventory_item_id}
                  value={item.inventory_item_id ?? ''}
                >
                  {item.inventory_code ?? 'Piece'} · {item.product_sku} ·{' '}
                  {formatQuantity(Number(item.length))} {item.length_unit}
                </option>
              ))}
            </select>
          </div>
        </div>

        {selectedPiece && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-800">
                Cut lengths ({selectedPiece.length_unit})
              </h3>
              <button
                type="button"
                onClick={addCutLength}
                disabled={saving || cutLengths.length >= 100}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Add cut length
              </button>
            </div>
            {cutLengths.map((length, index) => (
              <div
                key={index}
                className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]"
              >
                <div>
                  <label htmlFor={`cut-length-${index}`} className={labelClass}>
                    Cut {index + 1} length
                  </label>
                  <input
                    id={`cut-length-${index}`}
                    type="number"
                    min="0"
                    max={sourceLength}
                    step="0.001"
                    value={length}
                    onChange={(event) =>
                      updateCutLength(index, event.target.value)
                    }
                    disabled={saving}
                    className={inputClass}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeCutLength(index)}
                  disabled={saving || cutLengths.length <= 1}
                  className="self-end rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  aria-label={`Remove cut ${index + 1}`}
                >
                  Remove
                </button>
              </div>
            ))}

            <div className="rounded-lg bg-gray-50 p-4 text-sm">
              <p className="text-gray-700">
                Source length:{' '}
                <strong>
                  {formatQuantity(sourceLength)} {selectedPiece.length_unit}
                </strong>
              </p>
              <p className="mt-1 text-gray-700">
                Total cut length:{' '}
                <strong>
                  {formatQuantity(totalCutLength)} {selectedPiece.length_unit}
                </strong>
              </p>
              <p className="mt-1 text-gray-700">
                Reusable remainder:{' '}
                <strong>
                  {remainderLength === null
                    ? 'Exceeds source length'
                    : `${formatQuantity(remainderLength)} ${selectedPiece.length_unit}`}
                </strong>
              </p>
              <p className="mt-2 text-xs text-gray-500">
                A positive remainder will be recorded as a separately coded offcut
                linked to the source piece.
              </p>
            </div>
          </div>
        )}

        <div>
          <label htmlFor="cut-notes" className={labelClass}>
            Notes
          </label>
          <input
            id="cut-notes"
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
          disabled={
            loading ||
            saving ||
            !selectedPiece ||
            remainderLength === null
          }
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Recording material cut...' : 'Post material cut'}
        </button>
      </form>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="text-lg font-semibold text-gray-900">Recent cuts</h2>
        </div>
        {loading ? (
          <p className="p-5 text-sm text-gray-500">Loading cutting history...</p>
        ) : cuts.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">
            No material cutting records found.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {cuts.map((cut) => (
              <article key={cut.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {cut.transaction_code} · {cut.job_code} · {cut.product_sku}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {cut.job_title} · {cut.product_name} ·{' '}
                      {new Date(cut.created_at).toLocaleString('en-LK')}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                    Recorded
                  </span>
                </div>
                <div className="mt-3 space-y-1 text-sm text-gray-700">
                  <p>
                    Source: {cut.source_inventory_code} ·{' '}
                    {formatQuantity(Number(cut.source_length))} {cut.length_unit}
                  </p>
                  <p>
                    Cut lengths:{' '}
                    {cut.cut_lengths
                      .map((item) => formatQuantity(item.cut_length))
                      .join(' + ')}{' '}
                    {cut.length_unit} = {formatQuantity(Number(cut.consumed_length))}{' '}
                    {cut.length_unit}
                  </p>
                  <p>
                    Remainder:{' '}
                    {formatQuantity(Number(cut.remaining_length))} {cut.length_unit}
                    {cut.offcut_inventory_code
                      ? ` · Offcut ${cut.offcut_inventory_code}`
                      : ' · No reusable remainder'}
                  </p>
                </div>
                {cut.notes && (
                  <p className="mt-2 text-sm text-gray-500">{cut.notes}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
