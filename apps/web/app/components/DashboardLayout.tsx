'use client'

import { useState, type ReactNode } from 'react'
import { useLanguage } from '../i18n/language'

type DashboardLayoutProps = {
  user: {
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
    title: 'MAIN MENU',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: '▦' },
      { id: 'users', label: 'User Management', icon: '♙' },
    ],
  },
  {
    title: 'CUSTOMER & JOBS',
    items: [
      { id: 'customers', label: 'Customers', icon: '♧' },
      { id: 'quotations', label: 'Quotations', icon: '▤' },
      { id: 'jobs', label: 'Jobs / Projects', icon: '🔧' },
      { id: 'job-types', label: 'Job Types', icon: '▣' },
    ],
  },
  {
    title: 'MATERIALS & INVENTORY',
    items: [
      { id: 'categories', label: 'Material Categories', icon: '▤' },
      {
        id: 'standard-material-sizes',
        label: 'Standard Material Sizes',
        icon: '📐',
      },
      { id: 'products', label: 'Materials', icon: '▣' },
      { id: 'material-receipts', label: 'Material Receipts', icon: '📦' },
      { id: 'inventory', label: 'Inventory', icon: '▥' },
      { id: 'material-reservations', label: 'Material Reservations', icon: '🔒' },
      { id: 'material-issue', label: 'Material Issue', icon: '📤' },
      { id: 'material-cutting', label: 'Material Cutting & Offcuts', icon: '✂' },
      { id: 'material-usage', label: 'Material Usage', icon: '🔩' },
      { id: 'material-returns', label: 'Material Returns', icon: '📥' },
      { id: 'scrap', label: 'Scrap Management', icon: '♻' },
    ],
  },
  {
    title: 'FINANCE & OPERATIONS',
    items: [
      { id: 'labour', label: 'Labour & Workers', icon: '♙' },
      { id: 'expenses', label: 'Expenses', icon: '💰' },
      { id: 'invoices', label: 'Invoices & Payments', icon: '▧' },
      { id: 'suppliers', label: 'Suppliers', icon: '🚚' },
    ],
  },
  {
    title: 'ANALYTICS',
    items: [
      { id: 'reports', label: 'Reports', icon: '▥' },
    ],
  },
  {
    title: 'SYSTEM',
    items: [
      { id: 'settings', label: 'Settings', icon: '⚙' },
    ],
  },
]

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

  const activeLabel = menuItems
    .flatMap((group) => group.items)
    .find((item) => item.id === activeSection)?.label || 'Dashboard'

  return (
    <div className="flex min-h-screen bg-[#f4f1ed]">
      {/* Mobile Overlay */}
      {sidebarOpen && (
        <button
          aria-label={t('Close sidebar')}
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[#282727] text-white transition-transform duration-300 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Logo */}
        <div className="border-b border-[#6f392e] px-6 py-5">
          <div className="mb-2 h-1 w-12 bg-[#8a4a3a]" />
          <h1 className="text-xl font-serif font-bold tracking-wide text-[#f6f1ea]">
            ISURU ENGINEERS
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {t('Fabrication Management System')}
          </p>
          <p className="mt-3 text-[10px] font-medium tracking-[0.16em] text-[#cbbdb4]">
            GATES · FABRICATION · WELDING
          </p>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-6 overflow-y-auto px-4 py-6">
          {menuItems.map((group) => (
            <div key={group.title}>
              <p className="mb-3 px-3 text-xs font-semibold tracking-wider text-[#b9a9a0]">
                {t(group.title)}
              </p>

              <div className="space-y-1">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSectionChange(item.id)
                      setSidebarOpen(false)
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition ${
                      activeSection === item.id
                        ? 'bg-[#8a4a3a] font-semibold text-white shadow-sm'
                        : 'text-[#ddd6cf] hover:bg-[#353331] hover:text-white'
                    }`}
                  >
                    <span className="w-5 text-center text-base">
                      {item.icon}
                    </span>
                    {t(item.label)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* User Information */}
        <div className="border-t border-slate-700 p-4">
          <p className="truncate text-sm font-semibold text-white">
            {user.full_name || user.username}
          </p>
          <p className="mt-1 text-xs capitalize text-slate-400">
            {t(user.role)}
          </p>

          <button
            type="button"
            onClick={onLogout}
            className="mt-4 w-full rounded-lg border border-slate-600 px-3 py-2 text-sm text-slate-300 hover:bg-red-600 hover:text-white"
          >
            {t('Logout')}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 shadow-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 lg:hidden"
              aria-label={t('Open sidebar')}
            >
              ☰
            </button>

            <h2 className="text-lg font-semibold text-gray-800">
              {t(activeLabel)}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="ui-language" className="sr-only">
              {t('Language')}
            </label>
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
              className="rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-700"
            >
              <option value="si">සිංහල</option>
              <option value="en">English</option>
            </select>
            <div className="text-right">
              <p className="text-sm font-medium text-gray-800">
                {user.username}
              </p>
              <p className="text-xs capitalize text-gray-500">{t(user.role)}</p>
              {languageError && (
                <p role="alert" className="text-xs text-red-600">
                  {languageError}
                </p>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-7xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}