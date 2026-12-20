import { Search, CircleDollarSign, X } from 'lucide-react'
import { useLanguage } from '../i18n/language'

type Props = {
  invoices: boolean
  query: string
  search: (value: string) => void
  dueOnly: boolean
  toggle: (value: boolean) => void
}

export default function RegisterFilter({ invoices, query, search, dueOnly, toggle }: Props) {
  const { language } = useLanguage()
  const si = language === 'si'
  const hint = invoices
    ? si ? 'ඉන්වොයිසිය, පාරිභෝගිකයා හෝ වැඩ අංකය' : 'Search invoice, customer or job'
    : si ? 'වියදම, සැපයුම්කරු හෝ වැඩ අංකය' : 'Search expense, supplier or job code'
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-(--brand-line) p-4 text-sm">
      <label className="flex min-h-11 min-w-0 flex-[1_1_18rem] items-center gap-2 rounded-lg border border-(--brand-line) px-3 focus-within:ring-2 focus-within:ring-(--brand-brown)">
        <Search size={17} className="shrink-0 text-(--brand-brown)" />
        <input type="search" className="min-w-0 flex-1 outline-none" aria-label={hint} placeholder={hint}
          value={query} onChange={event => search(event.target.value)} />
      </label>
      <button type="button" aria-pressed={dueOnly} onClick={() => toggle(!dueOnly)}
        className="flex min-h-11 items-center gap-2 rounded-lg border border-(--brand-line) px-3 font-semibold text-(--brand-brown) hover:border-(--brand-brown) aria-pressed:bg-(--brand-brown) aria-pressed:text-white">
        <CircleDollarSign size={17} />
        {invoices ? si ? 'ලැබිය යුතු පමණයි' : 'To collect' : si ? 'ගෙවිය යුතු පමණයි' : 'To pay'}
      </button>
      {(query || dueOnly) && <button type="button" className="flex min-h-11 items-center gap-1 px-2 hover:underline"
        onClick={() => { search(''); toggle(false) }}>
        <X size={16} /> {si ? 'ඉවත් කරන්න' : 'Clear filters'}
      </button>}
    </div>
  )
}
