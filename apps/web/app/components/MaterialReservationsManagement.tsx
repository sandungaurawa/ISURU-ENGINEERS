'use client'

import { formatLength } from '@/lib/length'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/language'

type Job = {
  id: string
  job_code: string
  title: string
  status: string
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
  reserved_job_id: string | null
  reservation_code: string | null
}

type ReservationItem = {
  id: string
  product_id: string
  product_sku: string
  product_name: string
  tracking_method: 'INDIVIDUAL' | 'BULK'
  unit: string
  inventory_item_id: string | null
  inventory_code: string | null
  length: number | null
  length_unit: string | null
  reserved_quantity: number
  consumed_quantity: number
  released_quantity: number
  remaining_quantity: number
  status: 'ACTIVE' | 'CLOSED'
}

type ReservationEvent = {
  id: string
  transaction_code: string
  event_type: 'RESERVE' | 'RELEASE' | 'CONSUME'
  quantity: number
  notes: string | null
  created_at: string
}

type Reservation = {
  id: string
  reservation_code: string
  transaction_code: string
  job_id: string
  job_code: string
  job_title: string
  status: 'ACTIVE' | 'CLOSED'
  notes: string | null
  created_at: string
  items: ReservationItem[]
  events: ReservationEvent[]
}

type ReservationData = {
  reservations: Reservation[]
  jobs: Job[]
  materials: Material[]
}

type DraftLine = {
  key: string
  product_id: string
  quantity: string
  inventory_item_ids: string[]
  pieces: InventoryPiece[]
  piecesPage: number
  piecesTotal: number
  piecesLoading: boolean
  piecesError: string
}

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'

function createDraftLine(): DraftLine {
  return {
    key: crypto.randomUUID(),
    product_id: '',
    quantity: '',
    inventory_item_ids: [],
    pieces: [],
    piecesPage: 1,
    piecesTotal: 0,
    piecesLoading: false,
    piecesError: '',
  }
}

function formatQuantity(value: number, language: 'si' | 'en') {
  return Number(value || 0).toLocaleString(
    language === 'si' ? 'si-LK' : 'en-LK',
    {
    maximumFractionDigits: 3,
    }
  )
}

function eventLabel(event: ReservationEvent) {
  if (event.event_type === 'RESERVE') return 'වෙන්කළා'
  if (event.event_type === 'RELEASE') return 'නිදහස් කළා'
  return 'නිකුත් කිරීමේදී භාවිතා කළා'
}

export default function MaterialReservationsManagement({
  userRole,
}: {
  userRole: string
}) {
  const { language, t } = useLanguage()
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [materials, setMaterials] = useState<Material[]>([])
  const [jobId, setJobId] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([createDraftLine()])
  const [notes, setNotes] = useState('')
  const [releaseNotes, setReleaseNotes] = useState('')
  const [releaseQuantities, setReleaseQuantities] = useState<
    Record<string, string>
  >({})
  const [releasePieces, setReleasePieces] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadData = useCallback(async (): Promise<ReservationData> => {
    const response = await fetch('/api/material-reservations')
    const result = await response.json()
    if (!response.ok) {
      throw new Error(result.error || 'දත්ත පූරණය කළ නොහැක.')
    }

    return {
      reservations: result.reservations as Reservation[],
      jobs: result.jobs as Job[],
      materials: result.materials as Material[],
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      try {
        const data = await loadData()
        if (!cancelled) {
          setReservations(data.reservations)
          setJobs(data.jobs)
          setMaterials(data.materials)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? t(loadError.message)
              : 'වෙන්කිරීම් දත්ත පූරණය කළ නොහැක.'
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
  }, [loadData, t])

  function updateLine(key: string, patch: Partial<DraftLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line))
    )
  }

  async function loadPieces(
    lineKey: string,
    productId: string,
    page = 1,
    append = false
  ) {
    updateLine(lineKey, { piecesLoading: true, piecesError: '' })
    try {
      const params = new URLSearchParams({
        product_id: productId,
        page: String(page),
        page_size: '500',
        available_only: 'true',
      })
      const response = await fetch(`/api/inventory/items?${params.toString()}`)
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'කැබලි තොරතුරු පූරණය කළ නොහැක.')
      }
      setLines((current) =>
        current.map((line) =>
          line.key === lineKey && line.product_id === productId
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
      updateLine(lineKey, {
        piecesLoading: false,
        piecesError:
          loadError instanceof Error
            ? loadError.message
            : 'කැබලි තොරතුරු පූරණය කළ නොහැක.',
      })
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
        piecesError: '',
      }))
    )
    const selectedLines = [...lines]
    for (const line of selectedLines) {
      if (
        materials.find((material) => material.id === line.product_id)
          ?.tracking_method === 'INDIVIDUAL'
      ) {
        void loadPieces(line.key, line.product_id)
      }
    }
  }

  function selectMaterial(line: DraftLine, productId: string) {
    const material = materials.find((item) => item.id === productId)
    updateLine(line.key, {
      product_id: productId,
      quantity: '',
      inventory_item_ids: [],
      pieces: [],
      piecesError: '',
    })
    if (material?.tracking_method === 'INDIVIDUAL' && jobId) {
      void loadPieces(line.key, productId)
    }
  }

  function togglePiece(line: DraftLine, pieceId: string, checked: boolean) {
    const itemIds = checked
      ? [...line.inventory_item_ids, pieceId]
      : line.inventory_item_ids.filter((id) => id !== pieceId)
    updateLine(line.key, { inventory_item_ids: itemIds })
  }

  async function refreshData() {
    const data = await loadData()
    setReservations(data.reservations)
    setJobs(data.jobs)
    setMaterials(data.materials)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!jobId) {
      setError(t('විවෘත වැඩ ඇණවුමක් තෝරන්න.'))
      return
    }

    const payloadLines: {
      product_id: string
      quantity?: number
      inventory_item_ids?: string[]
    }[] = []

    for (const line of lines) {
      if (!line.product_id) continue
      const material = materials.find((item) => item.id === line.product_id)
      if (!material) continue

      if (material.tracking_method === 'INDIVIDUAL') {
        const eligibleIds = new Set(
          line.pieces
            .filter((piece) => !piece.reserved_job_id)
            .map((piece) => piece.id)
        )
        const selectedIds = line.inventory_item_ids.filter((id) =>
          eligibleIds.has(id)
        )
        if (selectedIds.length > 0) {
          payloadLines.push({
            product_id: line.product_id,
            inventory_item_ids: selectedIds,
          })
        }
        continue
      }

      if (!line.quantity) continue
      const quantity = Number(line.quantity)
      if (
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > Number(material.current_stock)
      ) {
        setError(
          t(`${material.sku} සඳහා වලංගු ප්‍රමාණයක් ඇතුළත් කරන්න.`)
        )
        return
      }
      payloadLines.push({ product_id: line.product_id, quantity })
    }

    if (payloadLines.length === 0) {
      setError(t('වෙන් කිරීමට ද්‍රව්‍යයක් හෝ කැබලි තෝරන්න.'))
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/material-reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_id: jobId,
          notes: notes.trim() || null,
          lines: payloadLines,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'ද්‍රව්‍ය වෙන් කළ නොහැක.')
      }

      setJobId('')
      setLines([createDraftLine()])
      setNotes('')
      setSuccess(t('ද්‍රව්‍ය වෙන්කිරීම සාර්ථකව සුරැකිණි.'))
      try {
        await refreshData()
      } catch (refreshError) {
        console.error('Reservation created but list refresh failed:', refreshError)
        setError(
          t(
            'වෙන්කිරීම සුරැකිණි. නමුත් නවතම ඉතිහාසය පූරණය කළ නොහැකි විය; පිටුව නැවත පූරණය කරන්න.'
          )
        )
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? t(submitError.message)
          : 'ද්‍රව්‍ය වෙන් කිරීමේදී දෝෂයක් ඇති විය.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleRelease(
    event: FormEvent<HTMLFormElement>,
    reservation: Reservation
  ) {
    event.preventDefault()
    const releaseLines: { reservation_item_id: string; quantity: number }[] = []

    for (const item of reservation.items) {
      if (item.remaining_quantity <= 0) continue
      if (item.inventory_item_id) {
        if (releasePieces.includes(item.id)) {
          releaseLines.push({ reservation_item_id: item.id, quantity: 1 })
        }
        continue
      }

      const rawQuantity = releaseQuantities[item.id] ?? ''
      if (!rawQuantity) continue
      const quantity = Number(rawQuantity)
      if (
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > item.remaining_quantity
      ) {
        setError(
          t(
            `${item.product_sku} සඳහා නිදහස් කරන ප්‍රමාණය ඉතිරි වෙන්කිරීමට වඩා වැඩි විය නොහැක.`
          )
        )
        return
      }
      releaseLines.push({ reservation_item_id: item.id, quantity })
    }

    if (releaseLines.length === 0) {
      setError(t('නිදහස් කිරීමට ද්‍රව්‍ය පේළි තෝරන්න.'))
      return
    }
    if (releaseLines.length > 100) {
      setError(t('එක් වරකට පේළි 100ක් දක්වා පමණක් නිදහස් කළ හැක.'))
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/material-reservations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservation_id: reservation.id,
          notes: releaseNotes.trim() || null,
          lines: releaseLines,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || 'වෙන්කිරීම නිදහස් කළ නොහැක.')
      }

      setReleaseNotes('')
      setReleaseQuantities({})
      setReleasePieces([])
      setSuccess(t('තෝරාගත් වෙන්කිරීම නිදහස් කෙරිණි.'))
      try {
        await refreshData()
      } catch (refreshError) {
        console.error('Reservation released but list refresh failed:', refreshError)
        setError(
          t(
            'වෙන්කිරීම නිදහස් කෙරිණි. නමුත් නවතම ඉතිහාසය පූරණය කළ නොහැකි විය; පිටුව නැවත පූරණය කරන්න.'
          )
        )
      }
    } catch (releaseError) {
      setError(
        releaseError instanceof Error
          ? t(releaseError.message)
          : 'වෙන්කිරීම නිදහස් කිරීමේදී දෝෂයක් ඇති විය.'
      )
    } finally {
      setSaving(false)
    }
  }

  if (!canManage) {
    return (
      <div className="rounded-xl border border-red-100 bg-white p-6">
        <h1 className="text-xl font-semibold text-red-700">
          {t('ප්‍රවේශය සීමා කර ඇත')}
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          {t('ද්‍රව්‍ය වෙන්කිරීම් කළමනාකරණයට පරිපාලක හෝ කළමනාකරු අවශ්‍යය.')}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          {t('ද්‍රව්‍ය වෙන්කිරීම්')}
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          {t('වැඩ ඇණවුමකට තොගය වෙන් කර, වෙනත් වැඩකට නිකුත් වීම වළක්වන්න.')}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
      >
        <h2 className="text-lg font-semibold text-gray-900">
          {t('නව වෙන්කිරීමක්')}
        </h2>
        <div>
          <label htmlFor="reservation-job" className={labelClass}>
            {t('වැඩ ඇණවුම *')}
          </label>
          <select
            id="reservation-job"
            required
            value={jobId}
            onChange={(event) => selectJob(event.target.value)}
            className={inputClass}
            disabled={loading || saving}
          >
            <option value="">{t('විවෘත වැඩ ඇණවුමක් තෝරන්න')}</option>
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.job_code} — {job.title}
              </option>
            ))}
          </select>
          {!loading && jobs.length === 0 && (
            <p className="mt-1 text-xs text-amber-700">
              {t('මුලින් සැලසුම් කළ හෝ ක්‍රියාත්මක වැඩ ඇණවුමක් සාදන්න.')}
            </p>
          )}
        </div>

        <div className="space-y-4">
          {lines.map((line, index) => {
            const material = materials.find(
              (item) => item.id === line.product_id
            )
            const individual = material?.tracking_method === 'INDIVIDUAL'
            const selectablePieces = line.pieces.filter(
              (piece) => !piece.reserved_job_id
            )
            return (
              <div
                key={line.key}
                className="space-y-4 rounded-lg border border-gray-200 p-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={`reservation-material-${index}`}
                      className={labelClass}
                    >
                      {t('ද්‍රව්‍ය *')}
                    </label>
                    <select
                      id={`reservation-material-${index}`}
                      value={line.product_id}
                      onChange={(event) =>
                        selectMaterial(line, event.target.value)
                      }
                      className={inputClass}
                      disabled={loading || saving}
                    >
                      <option value="">{t('ද්‍රව්‍යයක් තෝරන්න')}</option>
                      {materials.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.sku} — {item.name} ({item.tracking_method})
                        </option>
                      ))}
                    </select>
                    {material && (
                      <p className="mt-1 text-xs text-gray-500">
                        {t('පද්ධතියේ තොගය: ')}
                        {formatQuantity(material.current_stock, language)}{' '}
                        {individual ? t('කැබලි') : material.unit}
                      </p>
                    )}
                  </div>

                  {material && !individual && (
                    <div>
                      <label
                        htmlFor={`reservation-quantity-${index}`}
                        className={labelClass}
                      >
                        {t('වෙන් කරන ප්‍රමාණය (')}
                        {material.unit}) *
                      </label>
                      <input
                        id={`reservation-quantity-${index}`}
                        type="number"
                        min={material.unit === 'Piece' ? 1 : 0.001}
                        max={material.current_stock}
                        step={material.unit === 'Piece' ? 1 : 0.001}
                        required={Boolean(material)}
                        value={line.quantity}
                        onChange={(event) =>
                          updateLine(line.key, { quantity: event.target.value })
                        }
                        className={inputClass}
                        disabled={saving || !jobId}
                      />
                    </div>
                  )}

                  {lines.length > 1 && (
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() =>
                          setLines((current) =>
                            current.filter((entry) => entry.key !== line.key)
                          )
                        }
                        disabled={saving}
                        className="text-sm font-medium text-red-600 hover:text-red-800 disabled:opacity-50"
                      >
                        {t('පේළිය ඉවත් කරන්න')}
                      </button>
                    </div>
                  )}
                </div>

                {individual && (
                  <div className="rounded-lg bg-gray-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-gray-800">
                        {t('වෙන් කළ යුතු කැබලි තෝරන්න (')}
                        {line.inventory_item_ids.length}
                        {t(' තෝරා ඇත)')}
                      </p>
                      {line.pieces.length < line.piecesTotal && (
                        <button
                          type="button"
                          onClick={() =>
                            void loadPieces(
                              line.key,
                              line.product_id,
                              line.piecesPage + 1,
                              true
                            )
                          }
                          disabled={line.piecesLoading || saving || !jobId}
                          className="text-sm font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                        >
                          {t('තවත් කැබලි පෙන්වන්න')}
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
                        {t('කැබලි පූරණය වෙමින්...')}
                      </p>
                    ) : selectablePieces.length === 0 ? (
                      <p className="mt-3 text-sm text-gray-500">
                        {t('වෙන් කළ හැකි කැබලි නොමැත.')}
                      </p>
                    ) : (
                      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {selectablePieces.map((piece) => (
                          <label
                            key={piece.id}
                            className="flex cursor-pointer items-start gap-2 rounded-lg border border-gray-200 bg-white p-3 text-sm"
                          >
                            <input
                              type="checkbox"
                              checked={line.inventory_item_ids.includes(
                                piece.id
                              )}
                              onChange={(event) =>
                                togglePiece(line, piece.id, event.target.checked)
                              }
                              disabled={
                                saving ||
                                !jobId ||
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
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                    {line.piecesTotal > 0 && (
                      <p className="mt-2 text-xs text-gray-500">
                        {t('පෙන්වන්නේ ')}
                        {line.pieces.length} / {line.piecesTotal}
                        {t(' කැබලි; එක් ද්‍රව්‍ය පේළියකට')}
                        {' 500 '}
                        {t('500ක් දක්වා තෝරාගත හැක.')}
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
          onClick={() => setLines((current) => [...current, createDraftLine()])}
          disabled={saving || lines.length >= 100}
          className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {t('ද්‍රව්‍ය පේළියක් එක් කරන්න')}
        </button>

        <div>
          <label htmlFor="reservation-notes" className={labelClass}>
            {t('සටහන්')}
          </label>
          <textarea
            id="reservation-notes"
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className={inputClass}
            disabled={saving}
            rows={2}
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
          disabled={loading || saving || !jobId}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? t('සුරකිමින්...') : t('ද්‍රව්‍ය වෙන් කරන්න')}
        </button>
      </form>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="text-lg font-semibold text-gray-900">
            {t('වෙන්කිරීම් ඉතිහාසය')}
          </h2>
        </div>
        {loading ? (
          <p className="p-5 text-sm text-gray-500">{t('පූරණය වෙමින්...')}</p>
        ) : reservations.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">
            {t('තවම වෙන්කිරීම් සටහන් කර නැත.')}
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {reservations.map((reservation) => (
              <article key={reservation.id} className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {reservation.reservation_code} · {reservation.job_code}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {reservation.job_title} ·{' '}
                      {new Date(reservation.created_at).toLocaleString(
                        language === 'si' ? 'si-LK' : 'en-LK'
                      )}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      reservation.status === 'ACTIVE'
                        ? 'bg-blue-50 text-blue-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {t(reservation.status === 'ACTIVE' ? 'ක්‍රියාකාරී' : 'අවසන්')}
                  </span>
                </div>

                <div className="space-y-2">
                  {reservation.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm"
                    >
                      <div>
                        <span className="font-medium text-gray-800">
                          {item.product_sku} — {item.product_name}
                        </span>
                        <span className="ml-2 text-gray-500">
                          {item.inventory_code
                            ? `${item.inventory_code}${item.length ? ` · ${formatLength(Number(item.length), item.length_unit)}` : ''}`
                            : `${formatQuantity(item.reserved_quantity, language)} ${item.unit}`}
                        </span>
                      </div>
                      <span className="text-gray-600">
                        {t('ඉතිරි: ')}
                        {formatQuantity(item.remaining_quantity, language)}{' '}
                        {item.inventory_item_id ? t('කැබලි') : item.unit}
                      </span>
                    </div>
                  ))}
                </div>

                {reservation.notes && (
                  <p className="text-sm text-gray-500">{reservation.notes}</p>
                )}

                {reservation.status === 'ACTIVE' && (
                  <form
                    onSubmit={(event) =>
                      void handleRelease(event, reservation)
                    }
                    className="space-y-3 rounded-lg border border-amber-100 bg-amber-50/50 p-4"
                  >
                    <h4 className="text-sm font-semibold text-gray-800">
                      {t('ඉතිරි වෙන්කිරීම නිදහස් කරන්න')}
                    </h4>
                    {reservation.items
                      .filter((item) => item.remaining_quantity > 0)
                      .map((item) =>
                        item.inventory_item_id ? (
                          <label
                            key={item.id}
                            className="flex items-center gap-2 text-sm text-gray-700"
                          >
                            <input
                              type="checkbox"
                              checked={releasePieces.includes(item.id)}
                              onChange={(event) =>
                                setReleasePieces((current) =>
                                  event.target.checked
                                    ? [...current, item.id]
                                    : current.filter((id) => id !== item.id)
                                )
                              }
                              disabled={saving}
                              className="h-4 w-4 rounded"
                            />
                            {item.inventory_code ?? item.product_name}{' '}
                            {t('නිදහස් කරන්න')}
                          </label>
                        ) : (
                          <div key={item.id}>
                            <label
                              htmlFor={`release-${item.id}`}
                              className={labelClass}
                            >
                              {item.product_name} — {t('ඉතිරි: ')}
                              {formatQuantity(item.remaining_quantity, language)} {item.unit}
                            </label>
                            <input
                              id={`release-${item.id}`}
                              type="number"
                              min={item.unit === 'Piece' ? 1 : 0.001}
                              max={item.remaining_quantity}
                              step={item.unit === 'Piece' ? 1 : 0.001}
                              value={releaseQuantities[item.id] ?? ''}
                              onChange={(event) =>
                                setReleaseQuantities((current) => ({
                                  ...current,
                                  [item.id]: event.target.value,
                                }))
                              }
                              className={inputClass}
                              disabled={saving}
                            />
                          </div>
                        )
                      )}
                    <div>
                      <label
                        htmlFor={`release-notes-${reservation.id}`}
                        className={labelClass}
                      >
                        {t('නිදහස් කිරීමේ සටහන')}
                      </label>
                      <input
                        id={`release-notes-${reservation.id}`}
                        maxLength={2000}
                        value={releaseNotes}
                        onChange={(event) => setReleaseNotes(event.target.value)}
                        className={inputClass}
                        disabled={saving}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                    >
                      {t('තෝරාගත් ප්‍රමාණය නිදහස් කරන්න')}
                    </button>
                  </form>
                )}

                {reservation.events.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer font-medium text-gray-700">
                      {t('ගනුදෙනු සටහන් (')}
                      {reservation.events.length})
                    </summary>
                    <ul className="mt-2 space-y-1 text-gray-600">
                      {reservation.events.map((event) => (
                        <li key={event.id}>
                          {t(eventLabel(event))} — {formatQuantity(event.quantity, language)} ·{' '}
                          {event.transaction_code} ·{' '}
                          {new Date(event.created_at).toLocaleString(
                            language === 'si' ? 'si-LK' : 'en-LK'
                          )}
                          {event.notes ? ` · ${event.notes}` : ''}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
