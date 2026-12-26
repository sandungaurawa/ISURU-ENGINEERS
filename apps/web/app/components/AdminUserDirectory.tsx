'use client'

import RegisterTable, { RegisterTr } from './RegisterTable'
import PasswordField from './PasswordField'
import {
  Users,
  UserCheck,
  Clock3,
  UserMinus,
  Settings2,
  RefreshCw,
  X,
  KeyRound,
  Trash2,
  UserRoundCheck,
  UserRoundX,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

type AppUser = {
  id: string
  full_name: string | null
  username: string
  role: string
  status: string
  created_at: string
}

const actionStyle =
  'flex min-h-11 w-full items-center gap-2.5 rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-brown) disabled:cursor-wait disabled:opacity-50'
const roles = ['admin', 'manager', 'cashier', 'staff']

export default function AdminUserDirectory({ currentId }: { currentId: string }) {
  const [expanded, expand] = useState<string | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [target, setTarget] = useState<AppUser | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [confirmValue, setConfirmValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  function openDialog(user: AppUser, remove = false) {
    setProblem('')
    setTemporaryPassword('')
    setConfirmValue('')
    setTarget(user)
    setDeleting(remove)
    dialog.current?.showModal()
  }

  async function submitAction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!target || busy) return
    const fields = new FormData(event.currentTarget)
    const password = fields.get('password')
    if (fields.get('confirm') !== (deleting ? target.username : password)) {
      setProblem(deleting ? 'Username does not match.' : 'Passwords do not match.')
      return
    }
    setBusy(true)
    setProblem('')
    try {
      const response = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: target.id,
          action: deleting ? 'delete_account' : 'reset_password',
          password: deleting ? undefined : password,
        }),
      })
      const result = await response.json()
      if (!response.ok) return setProblem(result.error || 'Action failed.')
      if (deleting) {
        setUsers((previous) => previous.filter((user) => user.id !== target.id))
        if (target.status === 'pending') window.dispatchEvent(new Event('pending-account-deleted'))
      }
      setMessage(
        deleting
          ? 'Account deleted for @' + target.username
          : 'Password reset for @' + target.username,
      )
      setSuccess(true)
      dialog.current?.close()
    } catch {
      setProblem('Could not confirm the result. Check the audit log before retrying.')
    } finally {
      setBusy(false)
    }
  }
  const [users, setUsers] = useState<AppUser[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [success, setSuccess] = useState(false)

  // Load all users
  const loadUsers = useCallback(async () => {
    try {
      setLoading(true)
      setMessage('')

      const response = await fetch('/api/admin/users?view=all')
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to load users.')
      }

      setUsers(data.users || [])
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load users.')
      setSuccess(false)
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial loading - asynchronous fetch
  useEffect(() => {
    let cancelled = false

    async function fetchUsers() {
      try {
        const response = await fetch('/api/admin/users?view=all')
        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.error || 'Failed to load users.')
        }

        if (!cancelled) {
          setUsers(data.users || [])
        }
      } catch (error) {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : 'Unable to load users.')
          setSuccess(false)
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    fetchUsers()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const refresh = () => void loadUsers()
    window.addEventListener('user-directory-updated', refresh)
    return () => window.removeEventListener('user-directory-updated', refresh)
  }, [loadUsers])
  // Search and filters
  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const searchValue = search.toLowerCase().trim()

      const matchesSearch =
        !searchValue ||
        (user.full_name || '').toLowerCase().includes(searchValue) ||
        user.username.toLowerCase().includes(searchValue)

      const matchesRole = roleFilter === 'all' || user.role === roleFilter

      const matchesStatus = statusFilter === 'all' || user.status === statusFilter

      return matchesSearch && matchesRole && matchesStatus
    })
  }, [users, search, roleFilter, statusFilter])

  // Update user role or status
  async function updateUser(userId: string, role: string, status: string) {
    try {
      setSavingId(userId)
      setMessage('')
      setSuccess(false)

      const response = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          role,
          status,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update user.')
      }

      setSuccess(true)
      setMessage(data.message || 'User updated successfully.')

      await loadUsers()
    } catch (error) {
      setSuccess(false)
      setMessage(error instanceof Error ? error.message : 'Unable to update user.')
    } finally {
      setSavingId(null)
    }
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }

  const totalUsers = users.length
  const activeUsers = users.filter((u) => u.status === 'approved').length
  const inactiveUsers = users.filter((u) => u.status === 'inactive').length
  const pendingUsers = users.filter((u) => u.status === 'pending').length

  return (
    <section className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(
          [
            ['all', 'Total users', totalUsers, Users],
            ['approved', 'Active', activeUsers, UserCheck],
            ['pending', 'Pending', pendingUsers, Clock3],
            ['inactive', 'Inactive', inactiveUsers, UserMinus],
          ] as const
        ).map(([key, label, count, Icon]) => (
          <button
            key={key}
            aria-pressed={statusFilter === key}
            onClick={() => setStatusFilter(key)}
            className="flex items-center gap-3 rounded-xl border border-(--brand-line) bg-white p-3 text-left shadow-sm hover:border-(--brand-brown) aria-pressed:border-(--brand-brown) aria-pressed:bg-(--brand-brown) aria-pressed:text-white lg:p-5"
          >
            <span className="rounded-xl bg-(--brand-sand) p-2 text-(--brand-brown)">
              <Icon size={19} />
            </span>
            <span className="text-sm">
              {label}
              <strong className="block text-2xl">{loading ? '?' : count}</strong>
            </span>
          </button>
        ))}
      </div>
      <div className="rounded-2xl border border-(--brand-line) bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">User Directory</h2>
          <button
            disabled={loading}
            onClick={loadUsers}
            className="flex items-center gap-2 rounded-lg border border-(--brand-line) px-3 py-2 text-sm hover:bg-(--brand-sand)"
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
        {/* Search and Filters */}
        <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            type="search"
            aria-label="Search users"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or username..."
            className="rounded-lg border border-(--brand-line) px-4 py-3 outline-none focus:border-(--brand-brown)"
          />

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-(--brand-line) px-4 py-3 outline-none focus:border-(--brand-brown)"
          >
            <option value="all">All Roles</option>
            {roles.map((role) => (
              <option key={role} value={role}>
                {role.charAt(0).toUpperCase() + role.slice(1)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-(--brand-line) px-4 py-3 outline-none focus:border-(--brand-brown)"
          >
            <option value="all">All Statuses</option>
            <option value="approved">Active</option>
            <option value="pending">Pending</option>
            <option value="inactive">Inactive</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        {/* Messages */}
        {message && (
          <div
            className={`mb-4 rounded-lg p-3 text-sm ${
              success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
            }`}
          >
            {message}
          </div>
        )}

        {/* User List */}
        {loading ? (
          <div className="py-10 text-center text-gray-500">Loading users...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="rounded-lg bg-gray-50 py-10 text-center text-gray-500">
            No users found.
          </div>
        ) : (
          <div className="work-directory rounded-lg">
            <RegisterTable name="users" className="w-full  text-left text-sm">
              <thead className="border-b bg-gray-50 text-gray-600">
                <RegisterTr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Action</th>
                </RegisterTr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredUsers.map((user) => {
                  const canEdit = ['approved', 'inactive'].includes(user.status)
                  const isSaving = savingId === user.id

                  return (
                    <RegisterTr key={user.id} className="hover:bg-stone-50">
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden
                            className="grid size-10 shrink-0 place-items-center rounded-full bg-(--brand-sand) font-bold text-(--brand-brown)"
                          >
                            {(user.full_name?.trim() || user.username)
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((word) => word[0])
                              .join('')
                              .toUpperCase()}
                          </span>
                          <div>
                            <p className="font-semibold text-gray-900">
                              {user.full_name || 'No name'}
                            </p>
                            <p className="mt-1 text-gray-500">@{user.username}</p>
                          </div>
                        </div>
                      </td>

                      <td data-label="Role" className="px-4 py-4">
                        <span className="capitalize text-gray-700">{user.role}</span>
                      </td>

                      <td data-label="Status" className="px-4 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            user.status === 'approved'
                              ? 'bg-green-100 text-green-700'
                              : user.status === 'pending'
                                ? 'bg-yellow-100 text-yellow-700'
                                : user.status === 'inactive'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {user.status === 'approved'
                            ? 'Active'
                            : user.status.charAt(0).toUpperCase() + user.status.slice(1)}
                        </span>
                      </td>

                      <td data-label="Created" className="px-4 py-4 text-gray-500">
                        {formatDate(user.created_at)}
                      </td>

                      <td data-actions className="px-4 py-4">
                        {user.id === currentId ? (
                          <span className="text-xs">Your account</span>
                        ) : (
                          <>
                            <button
                              aria-expanded={expanded === user.id}
                              onClick={() => expand(expanded === user.id ? null : user.id)}
                              className={
                                actionStyle +
                                ' max-w-32 justify-center border-(--brand-line) text-(--brand-brown) hover:bg-(--brand-sand) aria-expanded:border-(--brand-brown) aria-expanded:bg-(--brand-brown) aria-expanded:text-white'
                              }
                            >
                              {expanded === user.id ? <X size={17} /> : <Settings2 size={17} />}
                              {expanded === user.id ? 'Close' : 'Manage'}
                            </button>
                            {expanded === user.id && (
                              <div className="mt-3 grid min-w-52 gap-2 rounded-xl border border-(--brand-line) bg-stone-50 p-3">
                                {canEdit ? (
                                  <>
                                    <label className="mb-1 text-xs font-semibold text-stone-600">
                                      Account role
                                      <select
                                        aria-label={`Role for ${user.username}`}
                                        value={user.role}
                                        disabled={isSaving}
                                        onChange={(e) =>
                                          updateUser(user.id, e.target.value, user.status)
                                        }
                                        className="mt-1.5 block min-h-11 w-full rounded-lg border border-(--brand-line) bg-white px-3 text-sm font-medium text-stone-900 focus-visible:outline-(--brand-brown) disabled:opacity-50"
                                      >
                                        {roles.filter(r => r !== 'cashier' || user.role === 'cashier').map((role) => (
                                          <option key={role} value={role}>
                                            {role.charAt(0).toUpperCase() + role.slice(1)}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <button
                                      disabled={isSaving || busy}
                                      className={
                                        actionStyle +
                                        ' border-(--brand-line) bg-white text-(--brand-brown-dark) hover:bg-(--brand-sand)'
                                      }
                                      onClick={() => openDialog(user)}
                                    >
                                      <KeyRound size={17} /> Reset Password
                                    </button>
                                    <button
                                      disabled={isSaving || busy}
                                      onClick={() =>
                                        updateUser(
                                          user.id,
                                          user.role,
                                          user.status === 'approved' ? 'inactive' : 'approved',
                                        )
                                      }
                                      className={
                                        actionStyle +
                                        (user.status === 'approved'
                                          ? ' border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                          : ' border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100')
                                      }
                                    >
                                      {user.status === 'approved' ? (
                                        <UserRoundX size={17} />
                                      ) : (
                                        <UserRoundCheck size={17} />
                                      )}
                                      {isSaving
                                        ? 'Saving...'
                                        : user.status === 'approved'
                                          ? 'Deactivate'
                                          : 'Activate'}
                                    </button>
                                  </>
                                ) : (
                                  <span className="text-sm text-stone-600">
                                    {user.status === 'pending'
                                      ? 'Awaiting approval'
                                      : user.status === 'rejected'
                                        ? 'Rejected account'
                                        : 'Not editable'}
                                  </span>
                                )}
                                <div className="mt-1 border-t border-(--brand-line) pt-3">
                                  <button
                                    disabled={isSaving || busy}
                                    className={
                                      actionStyle +
                                      ' border-red-200 bg-white text-red-700 hover:bg-red-50'
                                    }
                                    onClick={() => openDialog(user, true)}
                                  >
                                    <Trash2 size={17} /> Delete Account
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </td>
                    </RegisterTr>
                  )
                })}
              </tbody>
            </RegisterTable>
          </div>
        )}

        <p className="mt-4 text-xs text-gray-400">
          Showing {filteredUsers.length} of {totalUsers} users.
        </p>

        <dialog
          ref={dialog}
          aria-labelledby="account-title"
          onClose={() => setTarget(null)}
          onCancel={(event) => {
            if (busy) event.preventDefault()
          }}
          className="m-auto max-h-[85dvh] w-[92vw] max-w-lg rounded-xl bg-white p-6 text-sm text-gray-900 shadow-xl backdrop:bg-black/60"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 id="account-title" className="text-lg font-bold">
              {deleting ? 'Delete Account' : 'Reset Password'}
            </h3>
            <button
              disabled={busy}
              onClick={() => dialog.current?.close()}
              className="rounded border px-3 py-1"
            >
              Cancel
            </button>
          </div>
          {target && (
            <form onSubmit={submitAction} className="space-y-4">
              <strong>@{target.username}</strong>
              <p>
                {deleting
                  ? 'This removes access permanently and ends all sessions. Business history and the username are retained.'
                  : 'All sessions will end. The web app will ask the user to change this temporary password at next sign-in.'}
              </p>
              {!deleting && (
                <PasswordField
                  id="reset-temporary-password"
                  name="password"
                  label="Temporary password (8 or more characters)"
                  value={temporaryPassword}
                  onChange={setTemporaryPassword}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  className="block"
                  labelClassName="mb-1 block"
                  inputClassName="mt-1 w-full rounded-lg border p-3 pr-12"
                />
              )}
              {deleting ? (
                <label className="block">
                  Type {target.username} to confirm
                  <input
                    name="confirm"
                    type="text"
                    required
                    autoComplete="off"
                    value={confirmValue}
                    onChange={(event) => setConfirmValue(event.target.value)}
                    className="mt-1 w-full rounded-lg border p-3"
                  />
                </label>
              ) : (
                <PasswordField
                  id="reset-confirm-password"
                  name="confirm"
                  label="Confirm password"
                  value={confirmValue}
                  onChange={setConfirmValue}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  className="block"
                  labelClassName="mb-1 block"
                  inputClassName="mt-1 w-full rounded-lg border p-3 pr-12"
                />
              )}
              <button
                disabled={busy}
                className={
                  'w-full rounded-lg p-3 font-semibold text-white ' +
                  (deleting ? 'bg-red-600' : 'bg-(--brand-brown)')
                }
              >
                {busy ? 'Saving…' : deleting ? 'Delete Account' : 'Reset Password'}
              </button>
            </form>
          )}
          {problem && (
            <p role="alert" className="mt-3 text-red-600">
              {problem}
            </p>
          )}
        </dialog>
      </div>
    </section>
  )
}
