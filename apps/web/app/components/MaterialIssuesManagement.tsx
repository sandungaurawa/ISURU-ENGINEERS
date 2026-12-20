'use client'

import { formatLength } from '@/lib/length'
import { useCallback, useEffect, useState, type FormEvent } from 'react'

type JobStatus =
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'ON_HOLD'
  | 'COMPLETED'
  | 'CANCELLED'

type Job = {
  id: string
  job_code: string
  title: string
  status: JobStatus
}

type Material = {
  id: string
  sku: string
  name: string
  unit: string
  tracking_method: 'INDIVIDUAL' | 'BULK'
  current_stock: number
}

type InventoryPiece = {
  id: string
  inventory_code: string
  item_type: 'ORIGINAL' | 'OFFCUT'
  current_length: number | null
  length_unit: string | null
  status: string
  reserved_job_id: string | null
  reservation_code: string | null
}

type IssueLineForm = {
  product_id: string
  quantity: string
  inventory_item_ids: string[]
  pieces: InventoryPiece[]
  piecesPage: number
  piecesTotal: number
  piecesLoading: boolean
  piecesError: string
}

type IssueItem = {
  product_id: string
  product_sku: string
  product_name: string
  tracking_method: 'INDIVIDUAL' | 'BULK'
  unit: string
  quantity: number
  inventory_code: string | null
  length: number | null
  length_unit: string | null
}

type Issue = {
  id: string
  transaction_code: string
  transaction_date: string
  reference_number: string | null
  job_id: string | null
  job_code: string
  job_title: string
  notes: string | null
  items: IssueItem[]
}

type IssueLinePayload = {
  product_id: string
  quantity?: number
  inventory_item_ids?: string[]
}

const emptyLine: IssueLineForm = {
  product_id: '',
  quantity: '',
  inventory_item_ids: [],
  pieces: [],
  piecesPage: 1,
  piecesTotal: 0,
  piecesLoading: false,
  piecesError: '',
}
const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'

function formatQuantity(value: number) {
  return Number(value || 0).toLocaleString('en-LK', {
    maximumFractionDigits: 3,
  })
}

export default function MaterialIssuesManagement({
  userRole,
}: {
  userRole: string
}) {
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [jobs, setJobs] = useState<Job[]>([])
  const [materials, setMaterials] = useState<Material[]>([])
  const [issues, setIssues] = useState<Issue[]>([])
  const [jobId, setJobId] = useState('')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<IssueLineForm[]>([{ ...emptyLine }])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadData = useCallback(async () => {
    const [jobsResponse, inventoryResponse, issuesResponse] =
      await Promise.all([
        fetch('/api/jobs'),
        fetch('/api/inventory'),
        fetch('/api/material-issues'),
      ])
    const [jobsResult, inventoryResult, issuesResult] = await Promise.all([
      jobsResponse.json(),
      inventoryResponse.json(),
      issuesResponse.json(),
    ])

    const failedResponse = [
      { response: jobsResponse, data: jobsResult },
      { response: inventoryResponse, data: inventoryResult },
      { response: issuesResponse, data: issuesResult },
    ].find(({ response }) => !response.ok)

    if (failedResponse) {
      throw new Error(
        failedResponse.data.error ||
          `Request failed (${failedResponse.response.status}).`
      )
    }

    return {
      jobs: (jobsResult.jobs as Job[]).filter(
        (job) => !['COMPLETED', 'CANCELLED'].includes(job.status)
      ),
      materials: inventoryResult.materials as Material[],
      issues: issuesResult.issues as Issue[],
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const timer = setTimeout(() => {
      async function fetchData() {
        try {
          const data = await loadData()
          if (!cancelled) {
            setJobs(data.jobs)
            setMaterials(data.materials)
            setIssues(data.issues)
          }
        } catch (loadError) {
          if (!cancelled) {
            setError(
              loadError instanceof Error
                ? loadError.message
                : 'Unable to load material issue data.'
            )
          }
        } finally {
          if (!cancelled) setLoading(false)
        }
      }

      void fetchData()
    }, 0)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [loadData])

  function updateLine(index: number, patch: Partial<IssueLineForm>) {
    setLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line
      )
    )
  }

  async function loadAvailablePieces(
    index: number,
    productId: string,
    page: number,
    append: boolean
  ) {
    setLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index && line.product_id === productId
          ? { ...line, piecesLoading: true, piecesError: '' }
          : line
      )
    )

    try {
      const params = new URLSearchParams({
        product_id: productId,
        page: String(page),
        available_only: 'true',
      })
      const response = await fetch(`/api/inventory/items?${params.toString()}`)
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to load available pieces.')
      }

      setLines((current) =>
        current.map((line, lineIndex) =>
          lineIndex === index && line.product_id === productId
            ? {
                ...line,
                pieces: append
                  ? [...line.pieces, ...(result.items as InventoryPiece[])]
                  : (result.items as InventoryPiece[]),
                piecesPage: page,
                piecesTotal: Number(result.total) || 0,
                piecesLoading: false,
                piecesError: '',
              }
            : line
        )
      )
    } catch (loadError) {
      setLines((current) =>
        current.map((line, lineIndex) =>
          lineIndex === index && line.product_id === productId
            ? {
                ...line,
                piecesLoading: false,
                piecesError:
                  loadError instanceof Error
                    ? loadError.message
                    : 'Unable to load available pieces.',
              }
            : line
        )
      )
    }
  }

  function selectMaterial(index: number, productId: string) {
    const material = materials.find((item) => item.id === productId)
    updateLine(index, {
      product_id: productId,
      quantity: '',
      inventory_item_ids: [],
      pieces: [],
      piecesPage: 1,
      piecesTotal: 0,
      piecesError: '',
    })

    if (material?.tracking_method === 'INDIVIDUAL') {
      void loadAvailablePieces(index, productId, 1, false)
    }
  }

  function selectJob(nextJobId: string) {
    setJobId(nextJobId)
    setLines((current) =>
      current.map((line) => ({
        ...line,
        inventory_item_ids: [],
        pieces: [],
        piecesPage: 1,
        piecesTotal: 0,
      }))
    )
    lines.forEach((line, index) => {
      if (
        materials.find((material) => material.id === line.product_id)
          ?.tracking_method === 'INDIVIDUAL'
      ) {
        void loadAvailablePieces(index, line.product_id, 1, false)
      }
    })
  }

  function togglePiece(index: number, pieceId: string, checked: boolean) {
    const line = lines[index]
    if (!line) return

    const itemIds = checked
      ? [...line.inventory_item_ids, pieceId]
      : line.inventory_item_ids.filter((id) => id !== pieceId)
    updateLine(index, { inventory_item_ids: itemIds })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!jobId) {
      setError('Select an open workshop job.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const payloadLines: IssueLinePayload[] = lines.map((line) => {
        const material = materials.find((item) => item.id === line.product_id)
        if (!material) throw new Error('Select a material on every issue line.')

        if (material.tracking_method === 'INDIVIDUAL') {
          if (line.inventory_item_ids.length === 0) {
            throw new Error(`Select available pieces for ${material.sku}.`)
          }
          return {
            product_id: material.id,
            inventory_item_ids: line.inventory_item_ids,
          }
        }

        const quantity = Number(line.quantity)
        if (
          !Number.isFinite(quantity) ||
          quantity <= 0 ||
          quantity > Number(material.current_stock)
        ) {
          throw new Error(
            `Enter a quantity within available stock for ${material.sku}.`
          )
        }

        return { product_id: material.id, quantity }
      })

      const response = await fetch('/api/material-issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_id: jobId,
          reference_number: referenceNumber.trim() || null,
          notes: notes.trim() || null,
          lines: payloadLines,
        }),
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to post material issue.')
      }

      setJobId('')
      setReferenceNumber('')
      setNotes('')
      setLines([{ ...emptyLine }])
      setSuccess('Material issued to the job and inventory updated.')
      try {
        const data = await loadData()
        setJobs(data.jobs)
        setMaterials(data.materials)
        setIssues(data.issues)
      } catch (refreshError) {
        setError(
          refreshError instanceof Error
            ? `Issue posted, but data could not be refreshed: ${refreshError.message}`
            : 'Issue posted, but data could not be refreshed.'
        )
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to post material issue.'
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
          Only administrators and managers can issue materials.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Material Issue</h1>
        <p className="mt-1 text-sm text-gray-500">
          Issue bulk quantities or individually selected pieces to an open workshop job.
        </p>
      </div>

      {error && (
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

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <h2 className="text-lg font-semibold text-gray-900">Issue materials to a job</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="issue-job" className={labelClass}>
              Workshop job *
            </label>
            <select
              id="issue-job"
              required
              value={jobId}
              onChange={(event) => selectJob(event.target.value)}
              className={inputClass}
              disabled={loading || saving}
            >
              <option value="">Select an open job</option>
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.job_code} — {job.title}
                </option>
              ))}
            </select>
            {!loading && jobs.length === 0 && (
              <p className="mt-1 text-xs text-amber-700">
                Create a planned or in-progress job before issuing materials.
              </p>
            )}
          </div>
          <div>
            <label htmlFor="issue-reference" className={labelClass}>
              Issue reference (optional)
            </label>
            <input
              id="issue-reference"
              maxLength={100}
              value={referenceNumber}
              onChange={(event) => setReferenceNumber(event.target.value)}
              className={inputClass}
              disabled={saving}
            />
          </div>
        </div>

        <div className="space-y-4">
          {lines.map((line, index) => {
            const material = materials.find(
              (item) => item.id === line.product_id
            )
            const individual =
              material?.tracking_method === 'INDIVIDUAL'

            return (
              <div
                key={index}
                className="space-y-4 rounded-lg border border-gray-200 p-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`issue-material-${index}`} className={labelClass}>
                      Material *
                    </label>
                    <select
                      id={`issue-material-${index}`}
                      required
                      value={line.product_id}
                      onChange={(event) =>
                        selectMaterial(index, event.target.value)
                      }
                      className={inputClass}
                      disabled={loading || saving}
                    >
                      <option value="">Select material</option>
                      {materials.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.sku} — {item.name} ({item.tracking_method})
                        </option>
                      ))}
                    </select>
                    {material && (
                      <p className="mt-1 text-xs text-gray-500">
                        Physical stock: {formatQuantity(Number(material.current_stock))}{' '}
                        {individual ? 'piece(s)' : material.unit}
                      </p>
                    )}
                  </div>

                  {material && !individual && (
                    <div>
                      <label htmlFor={`issue-quantity-${index}`} className={labelClass}>
                        Quantity ({material.unit}) *
                      </label>
                      <input
                        id={`issue-quantity-${index}`}
                        type="number"
                        min={material.unit === 'Piece' ? 1 : 0.001}
                        max={material.current_stock}
                        step={material.unit === 'Piece' ? 1 : 'any'}
                        required
                        value={line.quantity}
                        onChange={(event) =>
                          updateLine(index, { quantity: event.target.value })
                        }
                        className={inputClass}
                        disabled={saving || Number(material.current_stock) <= 0}
                      />
                    </div>
                  )}
                  {lines.length > 1 && (
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() =>
                          setLines((current) =>
                            current.filter((_, lineIndex) => lineIndex !== index)
                          )
                        }
                        disabled={saving}
                        className="text-sm font-medium text-red-600 hover:text-red-800 disabled:opacity-50"
                      >
                        Remove line
                      </button>
                    </div>
                  )}
                </div>

                {individual && (
                  <div className="rounded-lg bg-gray-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-gray-800">
                        Select available pieces ({line.inventory_item_ids.length} selected)
                      </p>
                      {line.piecesTotal > line.pieces.length && (
                        <button
                          type="button"
                          onClick={() =>
                            void loadAvailablePieces(
                              index,
                              line.product_id,
                              line.piecesPage + 1,
                              true
                            )
                          }
                          disabled={line.piecesLoading || saving}
                          className="text-sm font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                        >
                          Load more pieces
                        </button>
                      )}
                    </div>
                    {line.piecesError && (
                      <p role="alert" className="mt-2 text-sm text-red-700">
                        {line.piecesError}
                      </p>
                    )}
                    {line.piecesLoading ? (
                      <p className="mt-3 text-sm text-gray-500">
                        Loading available pieces...
                      </p>
                    ) : line.pieces.length === 0 ? (
                      <p className="mt-3 text-sm text-gray-500">
                        No available pieces for this material.
                      </p>
                    ) : (
                      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {line.pieces.map((piece) => (
                          <label
                            key={piece.id}
                            className="flex cursor-pointer items-start gap-2 rounded-lg border border-gray-200 bg-white p-3 text-sm"
                          >
                            <input
                              type="checkbox"
                              checked={line.inventory_item_ids.includes(piece.id)}
                              onChange={(event) =>
                                togglePiece(index, piece.id, event.target.checked)
                              }
                              disabled={
                                saving ||
                                Boolean(
                                  piece.reserved_job_id &&
                                    piece.reserved_job_id !== jobId
                                ) ||
                                (!line.inventory_item_ids.includes(piece.id) &&
                                  line.inventory_item_ids.length >= 500)
                              }
                              className="mt-0.5 h-4 w-4 rounded"
                            />
                            <span>
                              <span className="block font-medium text-gray-800">
                                {piece.inventory_code}
                              </span>
                              <span className="text-xs text-gray-500">
                                {piece.item_type}
                                {piece.current_length
                                  ? ` · ${formatLength(Number(piece.current_length), piece.length_unit)}`
                                  : ''}
                                {piece.reserved_job_id
                                  ? piece.reserved_job_id === jobId
                                    ? ' · වෙන්කළේ මෙම වැඩ ඇණවුමට'
                                    : ` · වෙනත් වැඩ ඇණවුමකට වෙන්කළයි (${piece.reservation_code})`
                                  : ''}
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                    {!line.piecesLoading && line.piecesTotal > 0 && (
                      <p className="mt-2 text-xs text-gray-500">
                        Showing {line.pieces.length} of {line.piecesTotal} available pieces.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => setLines((current) => [...current, { ...emptyLine }])}
          disabled={saving || lines.length >= 100}
          className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          Add material line
        </button>

        <div>
          <label htmlFor="issue-notes" className={labelClass}>
            Notes
          </label>
          <textarea
            id="issue-notes"
            rows={3}
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className={inputClass}
            disabled={saving}
          />
        </div>

        <button
          type="submit"
          disabled={
            loading ||
            saving ||
            jobs.length === 0 ||
            materials.length === 0
          }
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Issuing materials...' : 'Post material issue'}
        </button>
      </form>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="text-lg font-semibold text-gray-900">Recent issues</h2>
        </div>
        {loading ? (
          <p className="p-5 text-sm text-gray-500">Loading issue history...</p>
        ) : issues.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">No material issues recorded yet.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {issues.map((issue) => (
              <article key={issue.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {issue.transaction_code} · {issue.job_code}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {issue.job_title} ·{' '}
                      {new Date(issue.transaction_date).toLocaleString('en-LK')}
                      {issue.reference_number
                        ? ` · Ref: ${issue.reference_number}`
                        : ''}
                    </p>
                  </div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                    Posted
                  </span>
                </div>
                <ul className="mt-3 space-y-1 text-sm text-gray-700">
                  {issue.items.map((item, index) => (
                    <li key={`${issue.id}-${item.product_id}-${index}`}>
                      {item.product_sku} — {item.product_name}:{' '}
                      {item.tracking_method === 'INDIVIDUAL'
                        ? item.inventory_code ?? 'Piece'
                        : `${formatQuantity(Number(item.quantity))} ${item.unit}`}
                      {item.length
                        ? ` · ${formatLength(Number(item.length), item.length_unit)}`
                        : ''}
                    </li>
                  ))}
                </ul>
                {issue.notes && (
                  <p className="mt-2 text-sm text-gray-500">{issue.notes}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
