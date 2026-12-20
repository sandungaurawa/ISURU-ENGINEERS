'use client'

import { UserPlus, RefreshCw, X } from 'lucide-react'
import { useEffect, useState } from 'react'

type PendingUser = {
  id: string
  full_name: string | null
  username: string
  role: string
  status: string
  created_at: string
}

type CreatedUser = {
  id: string
  full_name: string
  username: string
  role: string
  status: string
}

const roles = ['admin', 'manager', 'cashier', 'staff']

export default function AdminUserManagement({ heading }: { heading: React.ReactNode }) {
  const [users, setUsers] = useState<PendingUser[]>([])
  const [selectedRoles, setSelectedRoles] = useState<Record<string, string>>({})
  const [loadFailed, setLoadFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [success, setSuccess] = useState(false)

  // Create User Form
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('staff')
  const [creating, setCreating] = useState(false)
  const [createdUser, setCreatedUser] = useState<CreatedUser | null>(null)

  // Generate username preview
  const generatedUsername = (() => {
    const parts = fullName
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((part) => part.replace(/[^a-z0-9]/g, ''))
      .filter(Boolean)

    if (parts.length < 2) return ''

    const firstName = parts[0]
    const initials = parts
      .slice(1)
      .map((name) => name[0])
      .join('')

    return `${firstName}.${initials}`
  })()

  // Load pending users
  async function loadUsers() {
    setLoading(true)
    setMessage('')

    try {
      const response = await fetch('/api/admin/users')
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Unable to load users.')
      }

      setLoadFailed(false)
      setUsers(result.users || [])

      const roleMap: Record<string, string> = {}

      for (const user of result.users || []) {
        roleMap[user.id] = user.role
      }

      setSelectedRoles(roleMap)
    } catch (error) {
      setLoadFailed(true)
      setMessage(error instanceof Error ? error.message : 'Something went wrong.')
      setSuccess(false)
    } finally {
      setLoading(false)
    }
  }

  // Initial loading - avoids synchronous setState inside useEffect
  useEffect(() => {
    let cancelled = false

    const refresh = () =>
      fetch('/api/admin/users')
        .then(async (response) => {
          const result = await response.json()

          if (!response.ok) {
            throw new Error(result.error || 'Unable to load users.')
          }

          return result
        })
        .then((result) => {
          if (cancelled) return

          const pendingUsers: PendingUser[] = result.users || []
          setLoadFailed(false)
          setUsers(pendingUsers)

          const roleMap: Record<string, string> = {}

          for (const user of pendingUsers) {
            roleMap[user.id] = user.role
          }

          setSelectedRoles(roleMap)
        })
        .catch((error) => {
          if (cancelled) return

          setLoadFailed(true)
          setMessage(error instanceof Error ? error.message : 'Something went wrong.')
          setSuccess(false)
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false)
          }
        })

    refresh()
    window.addEventListener('pending-account-deleted', refresh)
    return () => {
      window.removeEventListener('pending-account-deleted', refresh)
      cancelled = true
    }
  }, [])

  // Approve / Reject user
  async function updateUser(userId: string, status: 'approved' | 'rejected') {
    const selectedRole = selectedRoles[userId] || 'staff'

    const confirmation =
      status === 'approved'
        ? `Approve this user as ${selectedRole}?`
        : 'Are you sure you want to reject this registration?'

    if (!window.confirm(confirmation)) return

    setProcessingId(userId)
    setMessage('')
    setSuccess(false)

    try {
      const response = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          role: selectedRole,
          status,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Unable to update user.')
      }

      setUsers((current) => current.filter((user) => user.id !== userId))

      setMessage(result.message)
      setSuccess(true)
      window.dispatchEvent(new Event('user-directory-updated'))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong.')
      setSuccess(false)
    } finally {
      setProcessingId(null)
    }
  }

  // Create new user
  async function createUser(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    setCreating(true)
    setMessage('')
    setSuccess(false)
    setCreatedUser(null)

    try {
      if (!generatedUsername) {
        throw new Error('Please enter at least two names using English letters.')
      }

      if (password.length < 8) {
        throw new Error('Password must be at least 8 characters.')
      }

      const response = await fetch('/api/admin/users/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fullName,
          password,
          role,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Unable to create user.')
      }

      setCreatedUser(result.user)
      setMessage(result.message)
      setSuccess(true)
      window.dispatchEvent(new Event('user-directory-updated'))

      setFullName('')
      setPassword('')
      setRole('staff')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong.')
      setSuccess(false)
    } finally {
      setCreating(false)
    }
  }

  return (
    <section className="space-y-5">
      {/* Create User Section */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {heading}

          <button
            type="button"
            onClick={() => {
              setShowCreateForm(!showCreateForm)
              setMessage('')
              setSuccess(false)
              setCreatedUser(null)
            }}
            aria-expanded={showCreateForm}
            className="flex items-center gap-2 rounded-lg bg-(--brand-brown) px-4 py-2 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
          >
            {showCreateForm ? <X size={17} /> : <UserPlus size={17} />}
            {showCreateForm ? 'Close Form' : 'Create User'}
          </button>
        </div>

        {showCreateForm && (
          <form
            onSubmit={createUser}
            className="mt-5 rounded-2xl border border-(--brand-line) bg-white p-5 shadow-sm grid gap-4 md:grid-cols-2"
          >
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Full Name</label>

              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter full name"
                className="w-full rounded-lg border border-(--brand-line) px-4 py-3 outline-none focus:border-(--brand-brown)"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Generated Username
              </label>

              <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 font-medium text-(--brand-brown-dark)">
                {generatedUsername || 'Enter full name'}
              </div>

              <p className="mt-1 text-xs text-gray-500">
                Username will be generated automatically. If it already exists, the system will
                generate another unique username.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Assign Role</label>

              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full rounded-lg border border-(--brand-line) bg-white px-4 py-3"
              >
                {roles.map((item) => (
                  <option key={item} value={item}>
                    {item.charAt(0).toUpperCase() + item.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Temporary Password
              </label>

              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter temporary password"
                className="w-full rounded-lg border border-(--brand-line) px-4 py-3 outline-none focus:border-(--brand-brown)"
              />

              <p className="mt-1 text-xs text-gray-500">
                The user must change this password after the first login.
              </p>
            </div>

            <button
              type="submit"
              disabled={creating || !generatedUsername}
              className="md:col-span-2 rounded-lg bg-(--brand-brown) px-4 py-3 font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50"
            >
              {creating ? 'Creating User...' : 'Create Account'}
            </button>
          </form>
        )}

        {createdUser && (
          <div className="mt-5 rounded-lg border border-green-200 bg-green-50 p-4">
            <h3 className="font-semibold text-green-800">Account Created Successfully!</h3>

            <p className="mt-3 text-sm text-gray-700">Full Name: {createdUser.full_name}</p>

            <p className="mt-1 text-sm text-gray-700">
              Username: <strong>{createdUser.username}</strong>
            </p>

            <p className="mt-1 text-sm text-gray-700">Role: {createdUser.role}</p>

            <p className="mt-1 text-sm text-gray-700">Status: {createdUser.status}</p>

            <p className="mt-3 text-xs text-green-800">
              Please securely share the temporary password with the user. It is not displayed again
              here.
            </p>
          </div>
        )}

        {message && (
          <div
            className={`mt-4 rounded-lg p-3 text-sm ${
              success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
            }`}
          >
            {message}
          </div>
        )}
      </div>

      {/* Pending Approvals */}
      <div className="rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-(--brand-charcoal)">Pending User Approvals</h2>
            <p className="mt-1 text-sm text-gray-500">Review and manage registration requests.</p>
          </div>
          <button
            onClick={loadUsers}
            disabled={loading}
            aria-label="Refresh approvals"
            className="flex items-center gap-2 rounded-lg border border-(--brand-line) px-4 py-2 text-sm font-medium text-(--brand-brown) hover:bg-(--brand-sand) disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
        <div role="status" className="mt-6 text-sm text-gray-600">
          {loading ? 'Loading registrations...' : loadFailed ? (
            <p className="text-red-700">Could not load registrations. Select Refresh to try again.</p>
          ) : (
            <>
              <p>Pending registrations: <strong className="text-gray-900">{users.length}</strong></p>
              {users.length === 0 && (
                <div className="mt-4 rounded-lg bg-stone-50 px-4 py-8 text-center">
                  <p className="text-base font-medium text-(--brand-charcoal)">No pending registrations</p>
                  <p className="mt-1">New registration requests will appear here.</p>
                </div>
              )}
            </>
          )}
        </div>
        {!loading && !loadFailed && users.length > 0 && (
          <div className="mt-3 space-y-4">
            {users.map((user) => (
              <div key={user.id} className="rounded-lg border border-gray-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {user.full_name || 'No name provided'}
                    </h3>

                    <p className="mt-1 text-sm text-gray-600">Username: {user.username}</p>

                    <p className="mt-1 text-xs text-gray-400">
                      Registered: {new Date(user.created_at).toLocaleString()}
                    </p>
                  </div>

                  <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-medium text-yellow-800">
                    Pending
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <div className="min-w-40 flex-1">
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Assign Role
                    </label>

                    <select
                      value={selectedRoles[user.id] || 'staff'}
                      onChange={(event) =>
                        setSelectedRoles((current) => ({
                          ...current,
                          [user.id]: event.target.value,
                        }))
                      }
                      disabled={processingId === user.id}
                      className="w-full rounded-lg border border-(--brand-line) bg-white px-3 py-2 text-sm"
                    >
                      {roles.map((item) => (
                        <option key={item} value={item}>
                          {item.charAt(0).toUpperCase() + item.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    onClick={() => updateUser(user.id, 'approved')}
                    disabled={processingId === user.id}
                    className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    {processingId === user.id ? 'Processing...' : 'Approve'}
                  </button>

                  <button
                    onClick={() => updateUser(user.id, 'rejected')}
                    disabled={processingId === user.id}
                    className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
