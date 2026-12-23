'use client'

import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
} from 'react'
import { GripVertical, Maximize2, Minus, Plus, RotateCcw } from 'lucide-react'
import { useLanguage } from '../i18n/language'

type Layout = { order: number[]; widths: number[]; scale: number | null }
const initial: Layout = { order: [], widths: [], scale: null }
function read(key: string): Layout {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null')
    if (
      value &&
      Array.isArray(value.order) &&
      Array.isArray(value.widths) &&
      value.order.every((n: number) => Number.isInteger(n) && n >= 0 && n < value.order.length) &&
      new Set(value.order).size === value.order.length &&
      value.widths.every((n: number) => Number.isFinite(n) && n >= 40 && n <= 3000) &&
      (value.scale === null || (value.scale >= 80 && value.scale <= 150 && value.scale % 10 === 0))
    )
      return value
  } catch {}
  return initial
}
type Controls = { layout: Layout; save: (next: Layout) => void; si: boolean }
const Context = createContext<Controls | null>(null)
export default function RegisterTable({
  name,
  children,
  className,
}: {
  name: string
  children: React.ReactNode
  className: string
}) {
  const { language } = useLanguage()
  const si = language === 'si'
  const key = 'register-layout:v1:' + name
  const [layout, setLayout] = useState(() => read(key))
  const [cards, setCards] = useState(false)
  const ref = useRef<HTMLTableElement>(null)
  useLayoutEffect(() => {
    const table = ref.current!
    const observer = new ResizeObserver(() => setCards(getComputedStyle(table).display === 'block'))
    observer.observe(table.parentElement!)
    return () => observer.disconnect()
  }, [])
  function save(next: Layout) {
    setLayout(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {}
  }
  const scale = layout.scale ?? 100
  const fixed = !cards && layout.widths.length > 0
  return (
    <>
      <div className="register-controls">
        <span className="mr-auto">
          {cards
            ? si
              ? 'කාඩ්පත්'
              : 'Card view'
            : si
              ? 'තීරු මාරු කිරීමට මාතෘකාව අදින්න. පළල වෙනස් කිරීමට දාරය අදින්න.'
              : 'Drag headings to move columns · Drag edges to resize'}
        </span>
        <button
          type="button"
          aria-pressed={layout.scale === null && !layout.widths.length}
          onClick={() => save({ ...layout, widths: [], scale: null })}
        >
          <Maximize2 size={14} />
          {si ? 'ස්වයංක්‍රීය' : 'Auto'}
        </button>
        <div className="flex items-center">
          <button
            type="button"
            aria-label={si ? 'කුඩා කරන්න' : 'Zoom out'}
            disabled={scale <= 80}
            onClick={() => save({ ...layout, scale: scale - 10 })}
          >
            <Minus size={15} />
          </button>
          <output className="w-12 text-center tabular-nums">{scale}%</output>
          <button
            type="button"
            aria-label={si ? 'විශාල කරන්න' : 'Zoom in'}
            disabled={scale >= 150}
            onClick={() => save({ ...layout, scale: scale + 10 })}
          >
            <Plus size={15} />
          </button>
        </div>
        <button type="button" onClick={() => save(initial)}>
          <RotateCcw size={14} />
          {si ? 'මුල් සැකසුම' : 'Reset'}
        </button>
      </div>
      <div className="overflow-x-auto">
        <div
          className={'register-viewport ' + (name === 'customers' ? 'customer-grid' : '')}
          style={{ zoom: scale / 100 }}
        >
          <Context.Provider value={cards ? null : { layout, save, si }}>
            <table
              ref={ref}
              className={className}
              style={
                fixed
                  ? {
                      tableLayout: 'fixed',
                      width: layout.widths.reduce((sum, n) => sum + n, 0),
                      minWidth: 0,
                    }
                  : undefined
              }
            >
              {children}
            </table>
          </Context.Provider>
        </div>
      </div>
    </>
  )
}

type Cell = ReactElement<ComponentProps<'th'>>
export function RegisterTr({ children, ...props }: ComponentProps<'tr'>) {
  const controls = useContext(Context)
  const drag = useRef<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  if (!controls) return <tr {...props}>{children}</tr>
  const { layout, save, si } = controls
  const cells = Children.toArray(children).filter((item): item is Cell => isValidElement(item))
  const order = layout.order.length === cells.length ? layout.order : cells.map((_, i) => i)
  const widths = layout.widths.length === cells.length ? layout.widths : []
  function move(from: number, to: number) {
    if (to < 0 || to >= cells.length || from === to) return
    const next = order.slice()
    next.splice(to, 0, ...next.splice(from, 1))
    save({ ...layout, order: next, widths })
  }
  function sizes(th: HTMLElement) {
    return Array.from(th.closest('tr')!.cells, (c) => c.offsetWidth)
  }
  function resize(start: number[], index: number, delta: number) {
    const next = start.slice()
    next[index] = Math.min(1600, Math.max(100, start[index] + Math.round(delta)))
    const mapped = next.slice()
    order.forEach((id, pos) => {
      mapped[id] = next[pos]
    })
    save({ ...layout, order, widths: mapped })
  }
  return (
    <tr {...props}>
      {order.map((id, pos) => {
        const cell = cells[id]
        const attr = { 'data-col': id, key: id }
        if (cell.type !== 'th') return cloneElement(cell, attr)
        const label = cell.props.children
        return (
          <th
            key={id}
            {...cell.props}
            data-col={id}
            scope="col"
            className={cell.props.className + ' register-heading'}
            style={{ width: widths[id], background: over === pos ? '#e2c8b8' : undefined }}
            onDragOver={(e) => {
              if (drag.current !== null) {
                e.preventDefault()
                setOver(pos)
              }
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (drag.current !== null) move(drag.current, pos)
              drag.current = null
              setOver(null)
            }}
          >
            <button
              type="button"
              key="move"
              draggable
              className="register-move"
              title={
                si
                  ? 'මාරු කිරීමට අදින්න හෝ වම් සහ දකුණු ඊතල භාවිත කරන්න'
                  : 'Drag or use left and right arrows to move'
              }
              onDragStart={(e) => {
                drag.current = pos
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', String(label))
              }}
              onDragEnd={() => {
                drag.current = null
                setOver(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault()
                  move(pos, pos + (e.key === 'ArrowLeft' ? -1 : 1))
                }
              }}
            >
              <GripVertical size={13} className="shrink-0" />
              {label}
            </button>
            <button
              type="button"
              key="resize"
              className="register-resize"
              aria-label={(si ? 'පළල වෙනස් කරන්න ' : 'Resize ') + label}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault()
                  resize(sizes(e.currentTarget), pos, e.key === 'ArrowLeft' ? -12 : 12)
                }
              }}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                e.preventDefault()
                const handle = e.currentTarget
                const th = handle.closest('th')!
                const ratio = th.getBoundingClientRect().width / th.offsetWidth
                const start = sizes(handle),
                  x = e.clientX
                handle.setPointerCapture(e.pointerId)
                handle.onpointermove = (ev) => resize(start, pos, (ev.clientX - x) / ratio)
                handle.onlostpointercapture = () => {
                  handle.onpointermove = null
                }
              }}
            />
          </th>
        )
      })}
    </tr>
  )
}
