'use client'
import { useState, useEffect } from 'react'
import { formatLength } from '@/lib/length'
import { useLanguage } from '../i18n/language'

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
  source?: string
  reservation_code?: string
  status: string
  location: string | null
  received_at: string
}

export default function PieceRegister({
  id,
  inactive,
  manager,
}: {
  id: string
  inactive: boolean
  manager: boolean
}) {
  const { language } = useLanguage()
  const si = language === 'si'
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{
    items: InventoryItem[]
    total: number
    page: number
    error?: string
  }>()
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({
      product_id: id,
      page: String(page),
      sources: 'true',
      include_inactive: String(inactive),
    })
    fetch('/api/inventory/items?' + params, { signal: controller.signal })
      .then(async (r) => {
        const result = await r.json()
        if (!r.ok) throw Error(result.error || 'Cannot load stock details')
        if (!controller.signal.aborted) setData({ ...result, page })
      })
      .catch((e) => {
        if (!controller.signal.aborted) setData({ items: [], page, total: 0, error: e.message })
      })
    return () => controller.abort()
  }, [page, id, inactive])
  if (data?.page !== page) return <p role="status">Loading…</p>
  if (data.error) return <p role="alert">{data.error}</p>
  const pages = Math.ceil(data.total / 50)
  return (
    <div className="mt-3 space-y-3">
      <p className="text-xs text-gray-600">
        {si ? 'සියලුම කෑලි' : 'All piece records'} · {data.total}
      </p>
      {data.items.map((item) => (
        <div className="rounded-lg border border-gray-200 p-3 wrap-anywhere" key={item.id}>
          <div className="flex flex-wrap justify-between gap-2">
            <strong>{item.inventory_code}</strong>
            <span className="rounded-full bg-(--brand-sand) px-2 py-1 text-xs">
              {item.reservation_code || item.status}
            </span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              [si ? 'වර්ගය' : 'Type', item.item_type === 'OFFCUT' ? 'Cut piece' : 'Original'],
              [
                si ? 'මුල් දිග' : 'Original length',
                item.original_length == null
                  ? null
                  : formatLength(Number(item.original_length), item.length_unit),
              ],
              [
                si ? 'දැනට දිග' : 'Current length',
                item.current_length == null
                  ? null
                  : formatLength(Number(item.current_length), item.length_unit),
              ],
              [
                si ? 'ලැබුණු දිනය' : 'Received',
                item.received_at &&
                  new Date(item.received_at).toLocaleDateString('en-GB', {
                    timeZone: 'Asia/Colombo',
                  }),
              ],
              [si ? 'ස්ථානය' : 'Rack', item.location],
              [si ? 'මුල් කෑල්ල' : 'Parent piece', item.parent_inventory_code],
              ...(manager ? [[si ? 'සැපයුම්කරු / ලදුපත' : 'Supplier / receipt', item.source]] : []),
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-gray-500">{label}</dt>
                <dd>{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      {pages > 1 && (
        <div className="flex justify-between">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          {page} / {pages}
          <button disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  )
}
