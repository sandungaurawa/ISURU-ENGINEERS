'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import {
  ChartColumn,
  FileText,
  History,
  LayoutDashboard,
  LayoutGrid,
  Shapes,
  Truck,
  Undo2,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import { toolPages } from '@/lib/tools'
import { useLanguage } from '../i18n/language'

const icons = {
  tools: LayoutDashboard,
  'tools-list': Wrench,
  'tools-categories': Shapes,
  'tools-register': FileText,
  'tools-issue': Truck,
  'tools-return': Undo2,
  'tools-history': History,
  'tools-reports': ChartColumn,
}
export const toolLinks = toolPages.map(([id, label]) => ({ id, label, icon: icons[id] }))

const groups = {
  finance: ['finance-links', 'Finance & operations', 'All finance and operations pages', 'සියලු මූල්‍ය හා මෙහෙයුම් පිටු'],
  tools: ['tool-links', 'Tool Management', 'All tool pages', 'සියලු උපකරණ පිටු'],
  materials: ['material-links', 'Materials & inventory', 'All material pages', 'සියලු ද්‍රව්‍ය පිටු'],
  customers: [
    'customer-links',
    'Customers & jobs',
    'All customer and job pages',
    'පාරිභෝගිකයන් සහ වැඩ පිටු සියල්ල',
  ],
}
type Props = {
  kind: keyof typeof groups
  items: { id: string; label: string; icon: LucideIcon }[]
  activeSection: string
  onSelect: (id: string) => void
  disabled?: boolean
}
export default function SectionNavigation({
  kind,
  items,
  activeSection,
  onSelect,
  disabled,
}: Props) {
  const { t, language } = useLanguage()
  const [linksId, title, en, si] = groups[kind]
  const toggleLabel = language === 'si' ? si : en
  const links = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  useLayoutEffect(() => {
    const strip = links.current
    const active = strip?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!strip || !active || expanded) return
    const centerActive = () => {
      strip.scrollLeft = active.offsetLeft + (active.offsetWidth - strip.clientWidth) / 2
    }
    centerActive()
    const observer = new ResizeObserver(centerActive)
    observer.observe(strip)
    return () => observer.disconnect()
  }, [activeSection, language, expanded])

  return (
    <nav
      aria-label={t(title)}
      className="mb-5 flex items-start gap-2 rounded-xl border border-(--brand-line) bg-white p-2 print:hidden"
    >
      <div
        ref={links}
        id={linksId}
        className={`relative min-w-0 flex-1 gap-1.5 md:flex md:flex-wrap ${
          expanded
            ? 'grid grid-cols-2'
            : 'flex overflow-x-auto overscroll-x-contain [scrollbar-width:thin]'
        }`}
      >
        {items.map(({ id, label, icon: Icon }) => {
          const selected = activeSection === id
          return (
            <button
              key={id}
              type="button"
              title={t(label)}
              aria-label={t(label)}
              aria-current={selected ? 'page' : undefined}
              disabled={disabled}
              onClick={() => {
                setExpanded(false)
                onSelect(id)
              }}
              className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 md:min-h-10 ${
                selected
                  ? 'bg-(--brand-brown) text-white'
                  : 'text-(--brand-charcoal) hover:bg-(--brand-sand)'
              }`}
            >
              <Icon size={16} aria-hidden="true" className="shrink-0" />
              <span className="wrap-anywhere">{t(label)}</span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        aria-controls={linksId}
        aria-expanded={expanded}
        aria-label={toggleLabel}
        onClick={() => setExpanded((value) => !value)}
        className="grid size-11 shrink-0 place-items-center rounded-lg bg-(--brand-sand) text-(--brand-brown-dark) md:hidden"
      >
        {expanded ? <X size={19} /> : <LayoutGrid size={19} />}
      </button>
    </nav>
  )
}
