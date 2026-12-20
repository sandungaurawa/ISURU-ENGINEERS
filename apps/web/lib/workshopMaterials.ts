import { convertLength, scale } from './length'

export const materialSections: Record<string, string> = {
  'stock-detail': 'inventory',
  products: 'categories',
  'standard-material-sizes': 'categories',
  'material-issue': 'use-materials',
  'material-reservations': 'use-materials',
  'material-cutting': 'use-materials',
  'material-returns': 'use-materials',
  'material-usage': 'use-materials',
  scrap: 'material-history',
}
export function priority(name?: string | null) {
  const key = (name || '').toLowerCase()
  return /steel|metal/.test(key) ? 0 : /welding|fabrication/.test(key) ? 1 : 2
}
export function workshopOrder<T extends { name: string }>(rows: T[]) {
  return [...rows].sort((a, b) => priority(a.name) - priority(b.name))
}
export type Piece = {
  id: string
  inventory_code: string
  item_type: string
  current_length: number | null
  length_unit: string | null
  location?: string | null
  reserved_job_id?: string | null
  reserved?: boolean
  received_at?: string
  source?: string | null
}
export type Need = { length: string; quantity: string }
export const mm = (p: Piece) =>
  p.length_unit && scale(p.length_unit)
    ? convertLength(Number(p.current_length), p.length_unit, 'mm')
    : 0

export function pieceCuts(piece: Piece, entries: Need[]) {
  const cuts: number[] = []
  for (const row of entries) {
    const n = Number(row.quantity),
      length = Number(row.length)
    if (
      !Number.isInteger(n) ||
      n < 1 ||
      n + cuts.length > 100 ||
      !Number.isFinite(length) ||
      length <= 0
    )
      return null
    for (let i = 0; i < n; i++) cuts.push(length)
  }
  const left = Number((mm(piece) - cuts.reduce((sum, x) => sum + x, 0)).toFixed(7))
  return { cuts, left }
}
