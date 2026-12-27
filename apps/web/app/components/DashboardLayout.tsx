'use client'

import UserGuide from './UserGuide'
import SectionNavigation,{toolLinks} from './SectionNavigation'
import { canAccessExpenses } from '@/lib/expenseAccess'
import { canUseTools } from '@/lib/tools'

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen, LayoutDashboard, Users, ShieldCheck, History, FileText, BriefcaseBusiness, Tags, Landmark,
  Layers, PackagePlus, Boxes, Scissors, Wrench, Recycle,
  HardHat, Wallet, Receipt, Truck, ChartColumn, Settings,
  Bell, Languages, ChevronDown, Menu, Search, Pin, X, LogOut, Zap, Warehouse, CircleDollarSign,
} from 'lucide-react'
import { translate, useLanguage } from '../i18n/language'

import {materialSections} from '@/lib/workshopMaterials'

type DashboardLayoutProps = {
  user: {
    id: string
    full_name: string | null
    username: string
    role: string
  }
  onLogout: () => void
  activeSection: string
  onSectionChange: (section: string) => void
  children: ReactNode
}

const menuItems = [
  {
    title: 'Customers & jobs',
    icon: BriefcaseBusiness,
    items: [
      { id: 'customers-dashboard', label: 'Customers & jobs dashboard', icon: LayoutDashboard },
      { id: 'customers', label: 'Customers', icon: Users },
      { id: 'quotations', label: 'Quotations', icon: FileText },
      { id: 'jobs', label: 'Jobs / Projects', icon: BriefcaseBusiness },
      { id: 'job-types', label: 'Job Types', icon: Tags },
    ],
  },
  {
    title: 'Materials & inventory',
    icon: Warehouse,
    items: [
      {id:'materials-dashboard',label:'Inventory dashboard',icon:LayoutDashboard},
      {id:'inventory',label:'My Stock',icon:Boxes},
      {id:'material-receipts',label:'Add Stock',icon:PackagePlus},
      {id:'use-materials',label:'Use Materials',icon:Scissors},
      {id:'categories',label:'Material Catalogue',icon:Layers},
      {id:'scrap',label:'Scrap Management',icon:Recycle},
      {id:'material-history',label:'History & Reports',icon:History},
    ],
  },
  {
    title: 'Tool Management',
    icon: Wrench,
    items: toolLinks,
  },
  {
    title: 'Finance & operations',
    icon: CircleDollarSign,
    items: [
      {id:'finance-dashboard',label:'Finance dashboard',icon:LayoutDashboard},
      { id: 'labour', label: 'Labour & Workers', icon: HardHat },
      { id: 'expenses', label: 'Expenses', icon: Wallet },
      { id: 'invoices', label: 'Invoices & Payments', icon: Receipt },
      { id: 'bank-accounts', label: 'Bank Accounts', icon: Landmark },
      { id: 'suppliers', label: 'Suppliers', icon: Truck },
    ],
  },
  {
    title: 'Analytics',
    icon: ChartColumn,
    items: [
      { id: 'reports', label: 'Reports', icon: ChartColumn },
    ],
  },
  {
    title: 'System',
    icon: ShieldCheck,
    items: [
      { id: 'users', label: 'User Management', icon: Users },
      { id: 'audit-log', label: 'Audit Log', icon: History },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
]


const home = { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }
const guide = { id: 'user-guide', label: 'User Guide', icon: BookOpen }
const defaults = ['jobs', 'inventory', 'quotations', 'invoices']
type Preferences = { pins: string[], visits: string[] }

function preferences(key: string): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null')
    if (Array.isArray(saved?.pins) && Array.isArray(saved?.visits)) return saved
  } catch { /* Storage can be disabled in a WebView. */ }
  return { pins: [], visits: [] }
}

export default function DashboardLayout({
  user,
  onLogout,
  activeSection,
  onSectionChange,
  children,
}: DashboardLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [languageError, setLanguageError] = useState('')
  const [languageSaving, setLanguageSaving] = useState(false)
  const { language, setLanguage, t } = useLanguage()


  const key = 'isuru.nav.v1.' + user.id
  const [prefs, setPrefs] = useState(() => preferences(key))
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const scroll = useRef<HTMLElement>(null)
  const anchor = useRef<{button: HTMLButtonElement; top: number} | null>(null)
  useLayoutEffect(() => {
    const nav = scroll.current
    const saved = anchor.current
    if (!saved || !nav?.clientHeight) return
    anchor.current = null
    if (nav.contains(saved.button)) {
      nav.scrollTop += saved.button.getBoundingClientRect().top - saved.top
    }
  }, [sidebarOpen, activeSection, prefs])
  const admin = user.role === 'admin'
  const office = admin || user.role === 'manager'
  const [muted,setMuted] = useState(false)
  const [pending,setPending] = useState<number|null>(null)
  useEffect(()=>{
    if(!office)return
    let controller: AbortController | undefined
    async function update(){
      if(document.hidden)return
      controller?.abort()
      const current = new AbortController()
      controller=current
      try{
        const res=await fetch('/api/workshop-access?view=alerts',{cache:'no-store',signal:current.signal})
        if(!res.ok)throw Error()
        const {count, muted}=await res.json()
        if(!current.signal.aborted)setMuted(!!muted)
        if(!current.signal.aborted)setPending(count)
      }catch{if(!current.signal.aborted)setPending(null)}
    }
    void update()
    const timer=setInterval(update,60000)
    document.addEventListener('visibilitychange',update)
    window.addEventListener('workshop-reviewed',update)
    return ()=>{
      controller?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange',update)
      window.removeEventListener('workshop-reviewed',update)
    }
  },[office,user.role])
  const alertLabel = language==='si'?'අවධානය අවශ්‍ය ඉල්ලීම්':'Requests needing attention'
  const badge = office && pending ? <span className="rounded-full bg-red-700 px-1.5 py-0.5 text-[11px] font-bold leading-4 text-white">{pending>99?'99+':pending}</span> : null
  const requests = {id:'requests',label:'Workshop requests',icon:FileText}
  const staffPages = [
    {id:'work',label:'Active jobs',icon:BriefcaseBusiness},
    {id:'stock',label:'My Stock',icon:Boxes},
    {id:'catalogue',label:'Material Catalogue',icon:Layers},
    {id:'equipment',label:'Tools',icon:Wrench},
    {id:'records',label:'My records',icon:Wallet},
    {id:'settings',label:'Settings',icon:Settings},
  ]
  const groups = office ? menuItems.filter(group=>group.title !== 'Tool Management' || canUseTools(user.role)).map(group => ({
    ...group,
    items: group.items.filter(item => {
      if (item.id === 'expenses') return canAccessExpenses(user.role)
      if (['bank-accounts', 'labour', 'scrap'].includes(item.id)) return ['admin', 'manager'].includes(user.role)
      return !['users', 'audit-log'].includes(item.id) || user.role === 'admin'
    }),
  }))
    : [{title:'Workshop',icon:HardHat,items:staffPages}]
  const pages = [...(admin?[guide]:[]),requests,...groups.flatMap(group => group.items)]
  const navSection=activeSection==='attention'?'requests':materialSections[activeSection]??activeSection
  const current = groups.find(group => group.items.some(item => item.id === navSection))
  const navigation = current?.title === 'Materials & inventory' ? 'materials'
    : current?.title === 'Finance & operations' ? 'finance'
    : current?.title === 'Customers & jobs' ? 'customers' : null
  const activeLabel = pages.find(item => item.id === navSection)?.label ?? home.label
  const counts = new Map<string, number>()
  for (const id of prefs.visits) counts.set(id, (counts.get(id) ?? 0) + 1)
  const frequent = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!)
  const shortcuts = [...new Set([...prefs.pins, ...frequent, ...defaults])]
    .flatMap(id => pages.filter(item => item.id === id))
    .slice(0, Math.max(4, prefs.pins.length))
  const term = query.trim().toLowerCase()
  const matches = [home, ...pages].filter(item =>
    (item.label + ' ' + translate('si', item.label)).toLowerCase().includes(term))
  const opened = expanded ?? (shortcuts.some(item => item.id === navSection) ? '' : current?.title)

  function save(next: Preferences) {
    setPrefs(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* Keep in memory. */ }
  }

  function go(id: string, sourceGroup: string | null = null, button?: HTMLButtonElement) {
    anchor.current = sourceGroup && button && (id !== activeSection || sidebarOpen)
      ? {button, top: button.getBoundingClientRect().top} : null
    if (id !== activeSection && id !== home.id) {
      save({ ...prefs, visits: [id, ...prefs.visits].slice(0, 50) })
    }
    setQuery('')
    // Keep the source group open even when visits promote the page to Quick Access.
    setExpanded(sourceGroup)
    setSidebarOpen(false)
    onSectionChange(id)
    if (!sourceGroup) scroll.current?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  }

  const focusMenuSearch = useEffectEvent((desktop: boolean) => {
    if (desktop || sidebarOpen) {
      search.current?.select()
      return
    }
    setSidebarOpen(true)
    requestAnimationFrame(() => search.current?.select())
  })

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)')
    function resize() { if (desktop.matches) setSidebarOpen(false) }
    function shortcut(event: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        focusMenuSearch(desktop.matches)
      }
    }
    desktop.addEventListener('change', resize)
    window.addEventListener('keydown', shortcut)
    return () => {
      desktop.removeEventListener('change', resize)
      window.removeEventListener('keydown', shortcut)
    }
  }, [])

  useEffect(() => {
    if (!sidebarOpen) return
    const previous = document.body.style.overflow
    const trigger = opener.current
    document.body.style.overflow = 'hidden'
    document.getElementById('close-menu')?.focus()
    return () => {
      document.body.style.overflow = previous
      trigger?.focus()
    }
  }, [sidebarOpen])

  function row(item: typeof home, quick = false, sourceGroup: string | null = null) {
    const selected = item.id === navSection
    const pinned = prefs.pins.includes(item.id)
    const Icon = item.icon
    const pinText = t(pinned ? 'Unpin' : 'Pin') + ' · ' + t(item.label)
    return (
      <div key={item.id} className={`group flex items-center rounded-xl transition-colors ${
        selected ? 'bg-(--brand-brown) font-semibold text-white shadow-sm'
          : 'text-[#ddd6cf] hover:bg-[#353331]'
      }`}>
        <button type="button" aria-current={selected ? 'page' : undefined} onClick={event => go(item.id, sourceGroup, event.currentTarget)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-medium leading-5">
          <Icon size={18} className={selected || quick ? 'shrink-0 text-[#f6f1ea]' : 'shrink-0 text-[#b9a9a0]'} />
          {t(item.label)}{item.id===requests.id && badge}
        </button>
        {item.id !== home.id && (
          <button title={pinText} aria-label={pinText} aria-pressed={pinned}
            onClick={() => save({ ...prefs, pins: pinned ? prefs.pins.filter(id => id !== item.id) : [...prefs.pins, item.id] })}
            className={`grid size-10 shrink-0 place-items-center rounded-lg hover:bg-white/10 ${pinned ? 'text-[#f6f1ea]' : 'text-[#b9a9a0] hover:text-white'}`}>
            <Pin size={15} fill={pinned ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-(--background)">
      {sidebarOpen && <div aria-hidden="true" onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-40 bg-black/55 lg:hidden" />}
      <aside id="navigation" aria-label={t('MAIN MENU')}
        role={sidebarOpen ? 'dialog' : undefined}
        aria-modal={sidebarOpen ? true : undefined}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            if (query) setQuery('')
            else { setSidebarOpen(false); search.current?.blur() }
          }
        }}
        style={{ backgroundColor: '#282727', height: '100vh' }}
        className={`fixed inset-y-0 left-0 z-[60] flex h-screen w-[18rem] max-w-[calc(100vw-1rem)] shrink-0 flex-col text-white shadow-2xl lg:sticky lg:top-0 lg:flex ${sidebarOpen ? 'flex' : 'hidden'}`}>
        <div className="relative mb-3 border-b border-(--brand-brown-dark) px-6 py-5">
          <div className="mb-2 h-1 w-12 bg-(--brand-brown)" />
          <h1 className="text-xl font-serif font-bold tracking-wide text-[#f6f1ea]">
            ISURU ENGINEERS
          </h1>
          <p className="mt-1 text-xs text-[#b9a9a0]">
            {t('Fabrication Management System')}
          </p>
          <p className="mt-3 text-[10px] font-medium tracking-[0.16em] text-[#cbbdb4]">
            GATES · FABRICATION · WELDING
          </p>
          <button id="close-menu" onClick={() => setSidebarOpen(false)} aria-label={t('Close sidebar')} className="absolute right-1 top-1 p-2 lg:hidden"><X size={18}/></button>
        </div>
        <div className="mx-4 mb-3 flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 focus-within:border-[#cbbdb4]">
          <Search size={17} className="shrink-0 text-[#b9a9a0]" />
          <input ref={search} value={query} onChange={e => { setQuery(e.target.value); scroll.current?.scrollTo(0, 0) }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && matches[0] && term) go(matches[0].id) }}
            aria-label={t('Search menu')} placeholder={t('Search menu')} className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#b9a9a0]" />
          {query ? <button aria-label={t('Clear search')} onClick={() => { setQuery(''); search.current?.focus() }}><X size={17}/></button>
            : <kbd className="hidden rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-[#b9a9a0] lg:block">Ctrl K</kbd>}
        </div>
        <nav ref={scroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 [scrollbar-width:thin] [scrollbar-color:#6f554c_transparent]">
          {term ? (
            matches.length ? matches.map(item => row(item)) : <p role="status" className="p-4 text-sm text-[#b9a9a0]">{t('No matching pages')}</p>
          ) : (
            <>
              {row(home)}
              {admin && row(guide)}
              {row(requests)}
              <div className="my-3 rounded-2xl border border-white/5 bg-[#332d2b] p-1">
                <h3 className="flex items-center gap-2 px-3 py-2 text-[11px] font-bold tracking-wider text-[#f6f1ea]">
                  <Zap size={14} fill="currentColor" />{t('QUICK ACCESS')}
                </h3>
                {shortcuts.map(item => row(item, true))}
              </div>
              <h3 className="px-3 py-2 text-[11px] font-semibold tracking-wider text-[#b9a9a0]">{t('ALL PAGES')}</h3>
              {groups.map(group => {
                const open = opened === group.title
                const Icon = group.icon
                return (
                  <div key={group.title}>
                    <button aria-expanded={open} onClick={() => setExpanded(open ? '' : group.title)}
                      className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-medium hover:bg-white/5 ${current === group ? 'text-[#f6f1ea]' : 'text-[#ddd6cf]'}`}>
                      <Icon size={18} className="shrink-0" />
                      <span className="flex-1">{t(group.title)}</span>
                      <ChevronDown size={15} className={open ? 'rotate-180' : 'text-[#b9a9a0]'} />
                    </button>
                    {open && <div className="ml-5 border-l border-white/10 pl-1">{group.items.map(item => row(item, false, group.title))}</div>}
                  </div>
                )
              })}
            </>
          )}
        </nav>
        <div className="flex items-center gap-3 border-t border-white/10 px-4 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-(--brand-brown) font-bold text-[#f6f1ea]">{user.username.slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.full_name || user.username}</p>
            <p className="text-xs capitalize text-[#b9a9a0]">{t(user.role)}</p>
          </div>
          <button onClick={onLogout} aria-label={t('Logout')} title={t('Logout')} className="rounded-lg p-3 text-[#ddd6cf] hover:bg-red-500/20 hover:text-red-200"><LogOut size={18}/></button>
        </div>
      </aside>

      {/* Main Content */}
      <div inert={sidebarOpen} className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-2 border-b border-(--brand-line) bg-white px-3 shadow-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              ref={opener} aria-controls="navigation" aria-expanded={sidebarOpen} type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 lg:hidden"
              aria-label={t('Open sidebar')}
            >
              <Menu size={21} />
            </button>

            <h2 className="line-clamp-2 text-sm sm:text-lg font-semibold text-gray-800">
              {t(current?.title === 'Tool Management' ? current.title : activeLabel)}
            </h2>
          </div>

          <div className="relative flex shrink-0 items-center gap-2 sm:gap-4">
            {office && !muted && <button type="button" title={alertLabel} aria-label={alertLabel+' · '+(pending??'—')}
              className="relative grid size-9 place-items-center rounded-lg text-(--brand-brown) hover:bg-(--brand-sand)"
              onClick={()=>{if(activeSection==='attention')window.dispatchEvent(new Event('reload-attention'));else go('attention')}}>
              <Bell size={19}/><span className="absolute -right-1 -top-1">{badge}</span>
            </button>}
            <div className="relative flex min-h-10 items-center gap-2 rounded-xl border border-(--brand-line) bg-white px-2.5 text-sm font-medium text-(--brand-charcoal) hover:bg-stone-50 focus-within:ring-2 focus-within:ring-(--brand-brown) sm:px-3">
              <Languages aria-hidden size={17} className="text-(--brand-brown)" />
              <span aria-hidden className="hidden sm:inline">{language === 'si' ? 'සිංහල' : 'English'}</span>
              <span aria-hidden className="text-xs uppercase sm:hidden">{language === 'si' ? 'සිං' : 'EN'}</span>
              <ChevronDown aria-hidden size={14} className="text-(--brand-brown)" />
              <select
                id="ui-language"
                value={language}
                disabled={languageSaving}
                onChange={async (event) => {
                  const nextLanguage = event.target.value
                  if (nextLanguage !== 'si' && nextLanguage !== 'en') return
                  setLanguageError('')
                  setLanguageSaving(true)
                  try {
                    await setLanguage(nextLanguage)
                  } catch (error) {
                    setLanguageError(
                      error instanceof Error
                        ? error.message
                        : 'Unable to save language preference.'
                    )
                  } finally {
                    setLanguageSaving(false)
                  }
                }}
                aria-label={t('Language')}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-wait"
              >
                <option value="si">සිංහල</option>
                <option value="en">English</option>
              </select>
            </div>
            <span aria-hidden className="hidden h-8 w-px bg-(--brand-line) sm:block" />
            <button
              type="button"
              title={t('Settings')}
              aria-label={[t('Settings'), user.username, t(user.role)].join(' · ')}
              onClick={() => go('settings')}
              className="group flex min-h-11 items-center gap-3 rounded-xl p-1 text-left transition-colors hover:bg-(--brand-sand) focus-visible:outline-2 focus-visible:outline-(--brand-brown) sm:pr-3"
            >
              <span className="grid size-9 place-items-center rounded-full bg-(--brand-brown) text-sm font-semibold text-white">
                {(user.full_name?.trim() || user.username).split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}
              </span>
              <span className="hidden sm:block">
                <span className="block max-w-36 truncate text-sm font-semibold text-(--brand-charcoal)">{user.username}</span>
                <span className="flex items-center gap-1 text-xs font-medium capitalize text-(--brand-brown-dark)">
                  <ShieldCheck size={13} />{t(user.role)}
                </span>
              </span>
              <Settings size={16} className="hidden text-stone-500 group-hover:text-(--brand-brown) sm:block" />
            </button>
            {languageError && (
              <p role="alert" className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 shadow-sm">
                {t(languageError)}
              </p>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-7xl">
            {navigation && current && (
              <SectionNavigation key={navigation} kind={navigation} items={current.items} activeSection={navSection} onSelect={id=>go(id,current.title)} />
            )}
            {admin && activeSection === guide.id ? <UserGuide pages={[home,...pages]} go={go} /> : children}
          </div>
        </main>
      </div>
    </div>
  )
}
