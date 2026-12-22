import { BriefcaseBusiness, FileText, Search, Users } from 'lucide-react'
import type { ReactNode } from 'react'

type Props = {
  kind: 'customers' | 'quotations' | 'jobs'
  title: string
  count: ReactNode
  search: string
  onSearch: (value: string) => void
  label: string
  placeholder: string
  children: ReactNode
}

export default function RegisterHeader({ kind, title, count, search, onSearch, label, placeholder, children }: Props) {
  const Icon = kind === 'customers' ? Users : kind === 'jobs' ? BriefcaseBusiness : FileText
  return (
    <header className="space-y-4 border-b border-(--brand-line) p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-xl bg-(--brand-sand) p-2.5 text-(--brand-brown)">
          <Icon size={20} aria-hidden />
        </span>
        <h2 className="font-semibold text-(--brand-charcoal)">{title}</h2>
        <span aria-live="polite" className="ml-auto rounded-full bg-stone-100 px-3 py-1 text-xs font-medium tabular-nums text-stone-600">{count}</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-[1_1_19rem]">
          <Search aria-hidden size={17} className="absolute top-1/2 left-3 -translate-y-1/2 text-stone-500" />
          <input type="search" aria-label={label} value={search} onChange={e => onSearch(e.target.value)}
            placeholder={placeholder} className="w-full rounded-lg border border-(--brand-line) py-2.5 pr-3 pl-10 text-sm focus:outline-2 focus:outline-(--brand-brown)" />
        </label>
        {children}
      </div>
    </header>
  )
}
