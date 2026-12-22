import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, Minus, Plus, Maximize2, Minimize2 } from 'lucide-react'

export type Chart = {
  nodes: [number, number, string, string, string, string?][]
  paths: string[]
  labels: [number, number, string, string][]
}

type Props = {
  chart: Chart
  titles: string[]
  flows: string[][]
  si: boolean
  go: (id: string) => void
  read: (index: number) => void
}

export default function WorkflowDiagrams({ chart, titles, flows, si, go, read }: Props) {
  const [index, select] = useState(0)
  const [zoom, scale] = useState(100)
  const [wide, expand] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = viewport.current
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
  }, [index, zoom, wide])
  const names = [si ? 'සමස්ත ව්‍යාපාර ක්‍රියාවලිය' : 'Overall business workflow', ...titles]
  const control =
    'rounded-lg border border-(--brand-line) bg-white p-2 text-(--brand-brown) disabled:opacity-40'
  return (
    <section
      className={
        wide
          ? 'fixed inset-0 z-[100] overflow-auto bg-white p-3'
          : 'min-w-0 overflow-hidden rounded-xl border border-(--brand-line) bg-white shadow-sm'
      }
      onKeyDown={(e) => {
        if (e.key === 'Escape') expand(false)
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--brand-line) p-4">
        <select
          aria-label={si ? 'ක්‍රියාවලිය' : 'Choose workflow'}
          className="min-w-0 max-w-full rounded-lg border border-(--brand-line) bg-white p-2.5 font-semibold"
          value={index}
          onChange={(e) => select(Number(e.target.value))}
        >
          {names.map((name, i) => (
            <option key={i} value={i}>
              {String(i + 1).padStart(2, '0')}. {name}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          {index === 0 && (
            <>
              <button
                className={control}
                aria-label="Zoom out"
                disabled={zoom <= 40}
                onClick={() => scale(zoom - 20)}
              >
                <Minus size={16} />
              </button>
              <button className="text-sm tabular-nums" title="Reset zoom" onClick={() => scale(100)}>
                {zoom}%
              </button>
              <button
                className={control}
                aria-label="Zoom in"
                disabled={zoom >= 160}
                onClick={() => scale(zoom + 20)}
              >
                <Plus size={16} />
              </button>
            </>
          )}
          <button
            aria-label={wide ? 'Exit full screen' : 'Full screen'}
            className={control}
            onClick={() => expand(!wide)}
          >
            {wide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>
      {index === 0 ? (
        <>
          <p className="px-4 py-3 text-sm text-stone-600">
            {si
              ? 'ඊතල අනුව බලන්න. ඉරි කඩින් දැක්වෙන්නේ තීරණයි. අනෙක් කොටුවක් ඔබා අදාළ පිටුව විවෘත කරන්න.'
              : 'Follow the arrows. Dashed boxes mark decisions. Select a step to open its page.'}
          </p>
          <div
            ref={viewport}
            className={
              'overflow-auto overscroll-contain bg-stone-50 ' +
              (wide ? 'h-[calc(100dvh-10rem)]' : 'max-h-[72dvh]')
            }
            tabIndex={0}
            aria-label={names[0]}
          >
            <div className="mx-auto" style={{ width: (860 * zoom) / 100, height: (1860 * zoom) / 100 }}>
              <div
                className="relative origin-top-left"
                style={{ width: 860, height: 1860, transform: 'scale(' + zoom / 100 + ')' }}
              >
                <svg width="860" height="1860" aria-hidden className="absolute inset-0">
                  <defs>
                    <marker
                      id="guide-arrow"
                      markerWidth="6"
                      markerHeight="6"
                      refX="5"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0 0L6 3L0 6Z" fill="#887366" />
                    </marker>
                  </defs>
                  {chart.paths.map((d) => (
                    <path
                      key={d}
                      d={d}
                      fill="none"
                      stroke="#887366"
                      strokeWidth="1.7"
                      markerEnd="url(#guide-arrow)"
                    />
                  ))}
                </svg>
                {chart.nodes.map(([col, row, en, local, id, kind]) => {
                  const tone =
                    kind === 'main'
                      ? 'border-transparent bg-(--brand-brown) text-white'
                      : kind === 'decision'
                        ? 'border-dashed border-(--brand-brown) bg-(--brand-sand)'
                        : kind === 'stop'
                          ? 'border-red-200 bg-red-50 text-red-800'
                          : 'border-(--brand-line) bg-white'
                  return (
                    <button
                      key={en}
                      disabled={!id}
                      onClick={() => go(id)}
                      className={
                        'absolute rounded-xl border-2 px-2 text-sm font-semibold leading-5 shadow-sm enabled:hover:border-(--brand-brown-dark) enabled:hover:shadow-md ' +
                        tone
                      }
                      style={{ width: 200, height: 64, left: 30 + col * 300, top: 18 + row * 110 }}
                    >
                      {si ? local : en}
                    </button>
                  )
                })}
                {chart.labels.map(([x, y, en, local]) => (
                  <span
                    key={x + '-' + y}
                    className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border border-(--brand-line) bg-white px-2 py-1 text-xs font-semibold text-(--brand-brown)"
                    style={{ left: x, top: y }}
                  >
                    {si ? local : en}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <p className="p-4 text-sm">
            {si
              ? 'පැමිණීම සහ වැටුප් වැඩයකට සම්බන්ධ කිරීම අනිවාර්ය නැහැ.'
              : 'Attendance and payroll can be recorded independently of a job.'}
          </p>
        </>
      ) : (
        <div key={index} className="bg-stone-50 p-5 text-center">
          <ol className="mx-auto max-w-md">
            {flows[index][si ? 1 : 0].split('|').map((step, i) => (
              <li key={i}>
                {i > 0 && <ArrowDown className="mx-auto my-1 text-stone-500" size={20} />}
                <div className="rounded-xl border border-(--brand-line) bg-white p-3 font-medium shadow-sm">
                  {step}
                </div>
              </li>
            ))}
          </ol>
          <button
            className="mt-5 rounded-lg bg-(--brand-brown) px-4 py-2 font-semibold text-white"
            onClick={() => read(index - 1)}
          >
            {si ? 'පියවර බලන්න' : 'Read step-by-step guide'}
          </button>
        </div>
      )}
    </section>
  )
}
