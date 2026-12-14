'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Image from 'next/image'
import AdminUserManagement from './components/AdminUserManagement'
import AdminUserDirectory from './components/AdminUserDirectory'
import DashboardLayout from './components/DashboardLayout'
import ProductsManagement from './components/ProductsManagement'
import CategoriesManagement from './components/CategoriesManagement'
import SuppliersManagement from './components/SuppliersManagement'
import StandardMaterialSizesManagement from './components/StandardMaterialSizesManagement'
import MaterialReceiptsManagement from './components/MaterialReceiptsManagement'
import CustomersManagement from './components/CustomersManagement'
import QuotationsManagement from './components/QuotationsManagement'
import ExpensesManagement from './components/ExpensesManagement'
import InvoicesManagement from './components/InvoicesManagement'
import LabourManagement from './components/LabourManagement'
import ReportsManagement from './components/ReportsManagement'
import SettingsManagement from './components/SettingsManagement'
import InventoryManagement from './components/InventoryManagement'
import JobTypesManagement from './components/JobTypesManagement'
import JobsManagement from './components/JobsManagement'
import MaterialIssuesManagement from './components/MaterialIssuesManagement'
import MaterialReservationsManagement from './components/MaterialReservationsManagement'
import MaterialReturnsManagement from './components/MaterialReturnsManagement'
import MaterialCuttingManagement from './components/MaterialCuttingManagement'
import MaterialUsageManagement from './components/MaterialUsageManagement'
import ScrapManagement from './components/ScrapManagement'
import { LanguageProvider, translate } from './i18n/language'

type AppUser = {
  id: string
  full_name: string | null
  username: string
  role: string
  must_change_password: boolean
  ui_language: 'si' | 'en'
}

type DashboardSummary = {
  activeCustomers: number
  activeMaterials: number
  openJobs: number
}

export default function Home() {
  const [user, setUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [isRegister, setIsRegister] = useState(false)
  const [activeSection, setActiveSection] = useState('dashboard')
  const [dashboardSummary, setDashboardSummary] =
    useState<DashboardSummary | null>(null)
  const [dashboardError, setDashboardError] = useState('')

  const [fullName, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')

  const [message, setMessage] = useState('')
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section')
    if (!section) return
    const frame = window.requestAnimationFrame(() => setActiveSection(section))
    return () => window.cancelAnimationFrame(frame)
  }, [])

  const generatedUsername = (() => {
    const parts = fullName
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((part) => part.replace(/[^a-z0-9]/g, ''))
      .filter(Boolean)

    if (parts.length < 2) return ''

    const firstName = parts[0]
    const initials = parts.slice(1).map((name) => name[0]).join('')

    return `${firstName}.${initials}`
  })()

  // Check current session
  useEffect(() => {
    let cancelled = false

    async function checkSession() {
      try {
        const response = await fetch('/api/auth/me')
        const data = await response.json()

        if (!cancelled) {
          setUser(response.ok ? (data.user ?? null) : null)
        }
      } catch {
        if (!cancelled) {
          setMessage('Unable to connect to server.')
          setUser(null)
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void checkSession()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!user) return

    let cancelled = false
    async function loadDashboardSummary() {
      try {
        const response = await fetch('/api/dashboard')
        const data = await response.json()
        if (!response.ok) {
          throw new Error(data.error || 'Unable to load dashboard summary.')
        }
        if (!cancelled) {
          setDashboardSummary(data as DashboardSummary)
          setDashboardError('')
        }
      } catch (error) {
        if (!cancelled) {
          setDashboardError(
            error instanceof Error
              ? error.message
              : 'Unable to load dashboard summary.'
          )
        }
      }
    }

    void loadDashboardSummary()
    return () => {
      cancelled = true
    }
  }, [user])

  // Login / Register
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    setSubmitting(true)
    setMessage('')
    setSuccess(false)

    try {
      if (isRegister) {
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.')
        }

        if (!generatedUsername) {
          throw new Error(
            'Please enter your full name using English letters.'
          )
        }
      }

      const endpoint = isRegister
        ? '/api/auth/register'
        : '/api/auth/login'

      const body = isRegister
        ? { fullName, password }
        : { username, password }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong.')
      }

      if (isRegister) {
        setSuccess(true)
        setMessage(data.message)

        setFullName('')
        setUsername('')
        setPassword('')
        setConfirmPassword('')
      } else {
        const meResponse = await fetch('/api/auth/me')
        const meData = await meResponse.json()

        if (!meResponse.ok || !meData.user) {
          throw new Error('Unable to load your account.')
        }

        setUser(meData.user)
        setActiveSection('dashboard')
        setPassword('')
        setMessage('')
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Something went wrong.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  // Change temporary password
  async function handleChangePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    setSubmitting(true)
    setMessage('')
    setSuccess(false)

    try {
      if (newPassword !== confirmNewPassword) {
        throw new Error('New passwords do not match.')
      }

      if (newPassword.length < 8) {
        throw new Error('New password must contain at least 8 characters.')
      }

      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Password change failed.')
      }

      setUser((previousUser) =>
        previousUser
          ? { ...previousUser, must_change_password: false }
          : null
      )

      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      setSuccess(true)
      setMessage('Password changed successfully!')
    } catch (error) {
      setSuccess(false)
      setMessage(
        error instanceof Error ? error.message : 'Unable to change password.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  // Logout
  async function handleLogout() {
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
      })

      if (!response.ok) {
        throw new Error('Logout failed.')
      }

      setUser(null)
      setActiveSection('dashboard')
      setPassword('')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      setMessage('')
      setSuccess(false)
      setIsRegister(false)
    } catch {
      setMessage('Unable to logout. Please try again.')
    }
  }

  async function handleLanguageChange(language: 'si' | 'en') {
    const response = await fetch('/api/auth/preferences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ui_language: language }),
    })
    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.error || 'Unable to save language preference.')
    }

    setUser((currentUser) =>
      currentUser ? { ...currentUser, ui_language: language } : null
    )
  }

  // Loading
  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f4f1ed]">
        <p className="text-[#8a4a3a]">Loading...</p>
      </main>
    )
  }

  // Logged-in user
  if (user) {
    // Force password change
    if (user.must_change_password) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-gray-100 p-6">
          <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
            <div className="mb-8 text-center">
              <h1 className="text-3xl font-bold text-gray-900">
                ISURU ENGINEERS
              </h1>
              <p className="mt-2 text-gray-500">Management System</p>
            </div>

            <div className="mb-6 rounded-lg bg-yellow-50 p-4">
              <h2 className="font-semibold text-yellow-800">
                Temporary Password
              </h2>
              <p className="mt-2 text-sm text-yellow-700">
                You must change your temporary password before accessing the system.
              </p>
            </div>

            <h2 className="mb-5 text-xl font-semibold text-gray-800">
              Change Your Password
            </h2>

            <form onSubmit={handleChangePassword} className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter temporary password"
                  className="w-full rounded-lg border border-gray-300 px-4 py-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full rounded-lg border border-gray-300 px-4 py-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded-lg border border-gray-300 px-4 py-3"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? 'Updating...' : 'Change Password'}
              </button>
            </form>

            {message && (
              <div
                className={`mt-5 rounded-lg p-4 text-sm ${
                  success
                    ? 'bg-green-50 text-green-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {message}
              </div>
            )}

            <button
              onClick={handleLogout}
              className="mt-6 w-full text-center text-sm text-gray-500 hover:text-red-600"
            >
              Logout
            </button>
          </div>
        </main>
      )
    }

    // Dashboard content
    return (
      <LanguageProvider
        language={user.ui_language}
        onLanguageChange={handleLanguageChange}
      >
        <DashboardLayout
          user={user}
          onLogout={handleLogout}
          activeSection={activeSection}
          onSectionChange={setActiveSection}
        >
        {activeSection === 'dashboard' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                {user.ui_language === 'si' ? 'සාදරයෙන් පිළිගනිමු, ' : 'Welcome, '}
                {user.full_name || user.username}!
              </h1>
              <p className="mt-1 text-gray-500">
                {translate(
                  user.ui_language,
                  'Welcome to your ISURU ENGINEERS management dashboard.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                {
                  label: translate(user.ui_language, 'Open workshop jobs'),
                  value: dashboardSummary?.openJobs,
                  icon: '🔧',
                },
                {
                  label: translate(user.ui_language, 'Active customers'),
                  value: dashboardSummary?.activeCustomers,
                  icon: '♧',
                },
                {
                  label: translate(user.ui_language, 'Active materials'),
                  value: dashboardSummary?.activeMaterials,
                  icon: '▣',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center gap-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#d8d0c5] bg-[#ede7df] text-xl text-[#8a4a3a]">
                    {item.icon}
                  </span>
                  <div>
                    <p className="text-sm text-gray-500">{item.label}</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">
                      {item.value ?? '—'}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-gray-900">
                {translate(user.ui_language, 'Workshop activity')}
              </h2>
              {dashboardError ? (
                <p role="alert" className="mt-2 text-sm text-red-600">
                  {translate(user.ui_language, dashboardError)}
                </p>
              ) : (
                <p className="mt-2 text-sm text-gray-500">
                  {translate(
                    user.ui_language,
                    'Live counts from your active customers, materials, and open workshop jobs.'
                  )}
                </p>
              )}
            </div>
          </div>
        )}

        {activeSection === 'users' && (
          user.role === 'admin' ? (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  {translate(user.ui_language, 'User Management')}
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                  {translate(
                    user.ui_language,
                    'Create and manage system user accounts.'
                  )}
                </p>
              </div>

              <AdminUserManagement />
              <AdminUserDirectory />
            </div>
          ) : (
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-red-600">
                {translate(user.ui_language, 'Access Restricted')}
              </h2>
              <p className="mt-2 text-sm text-gray-600">
                {translate(
                  user.ui_language,
                  'You do not have permission to manage users.'
                )}
              </p>
            </div>
          )
        )}

        {activeSection === 'customers' && (
          <CustomersManagement userRole={user.role} />
        )}

        {activeSection === 'quotations' && (
          <QuotationsManagement
            userRole={user.role}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'expenses' && (
          <ExpensesManagement userRole={user.role} />
        )}

        {activeSection === 'invoices' && (
          <InvoicesManagement
            userRole={user.role}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'labour' && (
          <LabourManagement userRole={user.role} />
        )}

        {activeSection === 'reports' && (
          <ReportsManagement userRole={user.role} />
        )}

        {activeSection === 'settings' && (
          <SettingsManagement user={user} />
        )}

        {activeSection === 'job-types' && (
          <JobTypesManagement userRole={user.role} />
        )}

        {activeSection === 'jobs' && (
          <JobsManagement userRole={user.role} />
        )}

        {activeSection === 'material-issue' && (
          <MaterialIssuesManagement userRole={user.role} />
        )}

        {activeSection === 'material-reservations' && (
          <MaterialReservationsManagement userRole={user.role} />
        )}

        {activeSection === 'material-cutting' && (
          <MaterialCuttingManagement userRole={user.role} />
        )}

        {activeSection === 'material-usage' && (
          <MaterialUsageManagement userRole={user.role} />
        )}

        {activeSection === 'scrap' && (
          <ScrapManagement userRole={user.role} />
        )}

        {activeSection === 'material-returns' && (
          <MaterialReturnsManagement userRole={user.role} />
        )}

        {activeSection === 'inventory' && (
          <InventoryManagement userRole={user.role} />
        )}

        {activeSection === 'categories' && (
          <CategoriesManagement userRole={user.role} />
        )}

        {activeSection === 'products' && (
          <ProductsManagement userRole={user.role} />
        )}

        {/* Suppliers Management */}
        {activeSection === 'suppliers' && (
          <SuppliersManagement userRole={user.role} />
        )}

        {/* Standard Material Sizes Management */}
        {activeSection === 'standard-material-sizes' && (
          <StandardMaterialSizesManagement userRole={user.role} />
        )}

        {activeSection === 'material-receipts' && (
          <MaterialReceiptsManagement userRole={user.role} />
        )}

        </DashboardLayout>
      </LanguageProvider>
    )
  }

  // Login / Register page
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f1ed] p-4 sm:p-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-[#d8d0c5] bg-white shadow-[0_24px_70px_rgba(40,39,39,0.14)] lg:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden min-h-[620px] flex-col justify-between bg-[#282727] p-10 text-white lg:flex">
          <div>
            <Image
              src="/isuru-letterhead.png"
              alt="ISURU ENGINEERS"
              width={795}
              height={172}
              unoptimized
              className="h-auto w-full rounded-sm bg-white"
            />
          </div>
          <div>
            <div className="mb-5 h-1 w-16 bg-[#8a4a3a]" />
            <p className="text-3xl font-serif font-bold tracking-wide">
              Workshop Management
            </p>
            <p className="mt-3 max-w-md text-sm leading-6 text-[#ddd6cf]">
              Fabrication, welding, jobs, materials, inventory, quotations,
              payments and workshop operations in one system.
            </p>
          </div>
        </section>
        <section className="p-6 sm:p-10">
        <div className="mb-8 text-center lg:text-left">
          <div className="mx-auto mb-5 h-1 w-14 bg-[#8a4a3a] lg:mx-0" />
          <h1 className="font-serif text-3xl font-bold tracking-wide text-[#282727]">
            ISURU ENGINEERS
          </h1>
          <p className="mt-2 text-sm text-[#777067]">
            Fabrication &amp; Workshop Management
          </p>
        </div>

        <h2 className="mb-6 text-xl font-semibold text-gray-800">
          {isRegister ? 'Create Account' : 'Login to Your Account'}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-5">
          {isRegister && (
            <>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-lg border border-[#d8d0c5] px-4 py-3 outline-none focus:border-[#8a4a3a] focus:ring-2 focus:ring-[#8a4a3a]/10"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Generated Username
                </label>
                <div className="rounded-lg border border-[#d8d0c5] bg-[#ede7df] px-4 py-3 font-medium text-[#6f392e]">
                  {generatedUsername || 'Enter your full name'}
                </div>
              </div>
            </>
          )}

          {!isRegister && (
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Username
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={30}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                className="w-full rounded-lg border border-[#d8d0c5] px-4 py-3 outline-none focus:border-[#8a4a3a] focus:ring-2 focus:ring-[#8a4a3a]/10"
              />
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              type="password"
              required
              minLength={isRegister ? 8 : 1}
              maxLength={128}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-lg border border-[#d8d0c5] px-4 py-3 outline-none focus:border-[#8a4a3a] focus:ring-2 focus:ring-[#8a4a3a]/10"
            />
          </div>

          {isRegister && (
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Confirm Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full rounded-lg border border-[#d8d0c5] px-4 py-3 outline-none focus:border-[#8a4a3a] focus:ring-2 focus:ring-[#8a4a3a]/10"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (isRegister && !generatedUsername)}
            className="w-full rounded-lg bg-[#8a4a3a] px-4 py-3 font-semibold text-white shadow-sm hover:bg-[#6f392e] disabled:opacity-50"
          >
            {submitting
              ? 'Please wait...'
              : isRegister
                ? 'Register Account'
                : 'Login'}
          </button>
        </form>

        {message && (
          <div
            className={`mt-5 rounded-lg p-4 text-sm ${
              success
                ? 'bg-green-50 text-green-700'
                : 'bg-red-50 text-red-700'
            }`}
          >
            {message}
          </div>
        )}

        <div className="mt-6 text-center text-sm text-gray-600">
          {isRegister ? 'Already have an account?' : "Don't have an account?"}
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister)
              setMessage('')
              setSuccess(false)
              setFullName('')
              setUsername('')
              setPassword('')
              setConfirmPassword('')
            }}
            className="ml-2 font-semibold text-[#8a4a3a] hover:text-[#6f392e] hover:underline"
          >
            {isRegister ? 'Login' : 'Register'}
          </button>
        </div>

        {isRegister && (
          <p className="mt-5 text-center text-xs text-gray-500">
            Your account requires administrator approval before login.
          </p>
        )}
        </section>
      </div>
    </main>
  )
}
