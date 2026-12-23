'use client'

import { useEffect, useState, type FormEvent } from 'react'
import AdminUserManagement from './components/AdminUserManagement'
import AdminUserDirectory from './components/AdminUserDirectory'
import AdminAuditLog from './components/AdminAuditLog'
import BankAccounts from './components/BankAccounts'
import WorkshopMaterials from './components/WorkshopMaterials'
import SectionSummary from './components/SectionSummary'
import WorkshopDashboard from './components/WorkshopDashboard'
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
import WorkshopAccess from './components/WorkshopAccess'
import SettingsManagement from './components/SettingsManagement'
import JobTypesManagement from './components/JobTypesManagement'
import JobsManagement from './components/JobsManagement'
import MaterialIssuesManagement from './components/MaterialIssuesManagement'
import MaterialReservationsManagement from './components/MaterialReservationsManagement'
import MaterialReturnsManagement from './components/MaterialReturnsManagement'
import MaterialCuttingManagement from './components/MaterialCuttingManagement'
import MaterialUsageManagement from './components/MaterialUsageManagement'
import ScrapManagement from './components/ScrapManagement'
import { LanguageProvider, translate } from './i18n/language'
import { canAccessExpenses } from '@/lib/expenseAccess'
import { canUseTools, toolPages } from '@/lib/tools'
import ToolManagement from './components/ToolManagement'

type AppUser = {
  id: string
  full_name: string | null
  username: string
  role: string
  must_change_password: boolean
  ui_language: 'si' | 'en'
}

export default function Home() {
  const [user, setUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [isRegister, setIsRegister] = useState(false)
  const [stockProduct,setStockProduct]=useState('')
  const [fromScrap,setFromScrap]=useState(false)
  const [shortcut,setShortcut]=useState('')
  function openMaterial(section:string,id='',action=''){setShortcut(action);setFromScrap(false);setStockProduct(id);setActiveSection(section);window.scrollTo(0,0)}
  const [requestedSection, setActiveSection] = useState('dashboard')
  const toolPage = toolPages.find(([id])=>id===requestedSection)
  const office = user?.role === 'admin' || user?.role === 'manager'
  const activeSection = !office
    ? (['dashboard','work','stock','catalogue','equipment','records','settings','requests'].includes(requestedSection) ? requestedSection : 'dashboard')
    : (user?.role !== 'admin' && ['users','audit-log','user-guide'].includes(requestedSection)) ||
    (requestedSection === 'expenses' && !canAccessExpenses(user?.role)) ||
    (toolPage && !canUseTools(user?.role))
    ? 'dashboard' : requestedSection === 'stock-detail' ? 'inventory' : requestedSection
  const [registerSearch,setRegisterSearch]=useState('')
  function openSummaryItem(section:string,code='',action=''){
    setRegisterSearch(['jobs','quotations','invoices','customers'].includes(section)?code:'')
    openMaterial(section,['inventory','material-receipts'].includes(section)?code:'',action)
  }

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
    if (!user) return
    const url = new URL(window.location.href)
    if (activeSection === 'dashboard') url.searchParams.delete('section')
    else url.searchParams.set('section', activeSection)
    if (url.href !== window.location.href) window.history.replaceState(null, '', url.href)
  }, [activeSection, user])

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
          setActiveSection(new URLSearchParams(window.location.search).get('section') || 'dashboard')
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

      try {
        sessionStorage.removeItem('quotation:v1:' + user?.id)
      } catch { /* Browser storage may be disabled. */ }
      const url = new URL(window.location.href)
      url.searchParams.delete('section')
      window.history.replaceState(null, '', url.href)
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
          key={user.id}
          user={user}
          onLogout={handleLogout}
          activeSection={activeSection}
          onSectionChange={section=>{setRegisterSearch("");openMaterial(section)}}
        >
        {(activeSection === 'requests' || activeSection === 'attention' || (!office && activeSection !== 'settings')) && (
          <WorkshopAccess key={`access:${activeSection}`} role={user.role} section={activeSection} go={setActiveSection} />
        )}
        {office && activeSection === 'dashboard' && (
          <WorkshopDashboard name={user.full_name||user.username} role={user.role}
            navigate={openSummaryItem}/>
        )}

        {office && ['materials-dashboard','finance-dashboard','customers-dashboard'].includes(activeSection) && (
          <SectionSummary key={activeSection} kind={activeSection==='customers-dashboard'?'customers':activeSection==='materials-dashboard'?'materials':'finance'} admin={user.role==='admin'} go={openSummaryItem}/>
        )}

        {activeSection === 'audit-log' && user.role === 'admin' && <AdminAuditLog />}

        {activeSection === 'users' && (
          user.role === 'admin' ? (
            <div className="space-y-6">
              <AdminUserManagement heading={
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
              } />
              <AdminUserDirectory currentId={user.id} />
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
          <CustomersManagement initialSearch={registerSearch} shortcut={shortcut} userRole={user.role} />
        )}

        {activeSection === 'quotations' && (
          <QuotationsManagement shortcut={shortcut} initialSearch={registerSearch} userId={user.id}
            userRole={user.role}
            onNavigate={section=>{setRegisterSearch('');setShortcut('');setActiveSection(section)}}
          />
        )}

        {toolPage && canUseTools(user.role) && (
          <ToolManagement section={toolPage[0]} admin={user.role==='admin'} navigate={setActiveSection} />
        )}
        {activeSection === 'expenses' && (
          <ExpensesManagement userRole={user.role} />
        )}

        {activeSection === 'bank-accounts' && ['admin', 'manager'].includes(user.role) && (
          <BankAccounts admin={user.role === 'admin'} />
        )}

        {activeSection === 'invoices' && (
          <InvoicesManagement shortcut={shortcut} initialSearch={registerSearch}
            userRole={user.role}
            onNavigate={section=>{setRegisterSearch('');setShortcut('');setActiveSection(section)}}
          />
        )}

        {activeSection === 'labour' && (
          <LabourManagement payroll={shortcut==='payroll'} attendance={shortcut==="attendance"} userRole={user.role} />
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
          <JobsManagement shortcut={shortcut} userRole={user.role} initialSearch={registerSearch} />
        )}

        <WorkshopMaterials reorder={shortcut==='reorder'} key={`materials:${activeSection}`} section={activeSection} role={user.role} initial={stockProduct} go={openMaterial}/>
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
          <ScrapManagement userRole={user.role} openMaterials={() => {
            openMaterial('products')
            setFromScrap(true)
          }} />
        )}

        {activeSection === 'material-returns' && (
          <MaterialReturnsManagement userRole={user.role} />
        )}


        {activeSection === 'categories' && (
          <CategoriesManagement userRole={user.role} />
        )}

        {activeSection === 'products' && (
          <ProductsManagement userRole={user.role} go={openMaterial} fromScrap={fromScrap} />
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
          <MaterialReceiptsManagement initialProduct={stockProduct} userRole={user.role} />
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
          <header className="rounded-sm bg-white px-5 py-4 text-center text-[#24394f]">
            <div className="border-t-[3px] border-[#24394f] pt-4">
              <p className="font-serif text-[2rem] font-bold leading-tight text-[#805041]">ISURU ENGINEERS</p>
              <p className="mt-1 text-xs font-bold tracking-wide">ENGINEERING · FABRICATION · WELDING</p>
            </div>
            <address className="mt-4 text-sm not-italic">
              <p className="flex justify-center gap-4 text-base font-semibold tabular-nums">
                <a className="hover:underline" href="tel:0112702675">011 270 2675</a>
                <span aria-hidden="true" className="text-[#b99469]">|</span>
                <a className="hover:underline" href="tel:0766060796">076 6060 796</a>
              </p>
              <p className="mt-1">No. 50A/1, Honnantara, Kesbewa, Piliyandala</p>
            </address>
            <div className="mt-4 border-t border-[#d8d0c5] pt-3 text-xs leading-5">
              <p>GRILLS &amp; GATES · SLIDING &amp; ROLLER DOORS</p>
              <p>ALUMINIUM FABRICATION · PANTRY CUPBOARDS · WELDING</p>
              <p className="mt-2 border-b-2 border-[#b99469] pb-3 font-bold">REGISTRATION NO. W/J 1408</p>
            </div>
          </header>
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
