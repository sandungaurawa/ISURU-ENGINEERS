
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

type AppUser = {
  id: string
  full_name: string | null
  username: string
  role: string
  status: string
  created_at: string
}

const roles = ['admin', 'manager', 'cashier', 'staff']

export default function AdminUserDirectory() {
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
      setMessage(
        error instanceof Error ? error.message : 'Unable to load users.'
      )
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
          setMessage(
            error instanceof Error ? error.message : 'Unable to load users.'
          )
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

  // Search and filters
  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const searchValue = search.toLowerCase().trim()

      const matchesSearch =
        !searchValue ||
        (user.full_name || '').toLowerCase().includes(searchValue) ||
        user.username.toLowerCase().includes(searchValue)

      const matchesRole =
        roleFilter === 'all' || user.role === roleFilter

      const matchesStatus =
        statusFilter === 'all' || user.status === statusFilter

      return matchesSearch && matchesRole && matchesStatus
    })
  }, [users, search, roleFilter, statusFilter])

  // Update user role or status
  async function updateUser(
    userId: string,
    role: string,
    status: string
  ) {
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
      setMessage(
        error instanceof Error ? error.message : 'Unable to update user.'
      )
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
    <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">

      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            User Directory
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Manage all registered user accounts.
          </p>
        </div>

        <button
          onClick={loadUsers}
          disabled={loading}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {/* Statistics */}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">

        <div className="rounded-lg bg-gray-50 p-4">
          <p className="text-sm text-gray-500">Total Users</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">
            {totalUsers}
          </p>
        </div>

        <div className="rounded-lg bg-green-50 p-4">
          <p className="text-sm text-green-700">Active</p>
          <p className="mt-1 text-2xl font-bold text-green-800">
            {activeUsers}
          </p>
        </div>

        <div className="rounded-lg bg-yellow-50 p-4">
          <p className="text-sm text-yellow-700">Pending</p>
          <p className="mt-1 text-2xl font-bold text-yellow-800">
            {pendingUsers}
          </p>
        </div>

        <div className="rounded-lg bg-red-50 p-4">
          <p className="text-sm text-red-700">Inactive</p>
          <p className="mt-1 text-2xl font-bold text-red-800">
            {inactiveUsers}
          </p>
        </div>

      </div>

      {/* Search and Filters */}
      <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or username..."
          className="rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
        />

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
        >
          <option value="all">All Roles</option>
          {roles.map((role) => (
            <option key={role} value={role}>
              {role.charAt(0).toUpperCase() + role.slice(1)}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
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
            success
              ? 'bg-green-50 text-green-700'
              : 'bg-red-50 text-red-700'
          }`}
        >
          {message}
        </div>
      )}

      {/* User List */}
      {loading ? (
        <div className="py-10 text-center text-gray-500">
          Loading users...
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-lg bg-gray-50 py-10 text-center text-gray-500">
          No users found.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[750px] text-left text-sm">

            <thead className="border-b bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {filteredUsers.map((user) => {
                const canEdit = ['approved', 'inactive'].includes(user.status)
                const isSaving = savingId === user.id

                return (
                  <tr key={user.id} className="hover:bg-gray-50">

                    <td className="px-4 py-4">
                      <p className="font-semibold text-gray-900">
                        {user.full_name || 'No name'}
                      </p>
                      <p className="mt-1 text-gray-500">
                        @{user.username}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      <span className="capitalize text-gray-700">
                        {user.role}
                      </span>
                    </td>

                    <td className="px-4 py-4">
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
                          : user.status.charAt(0).toUpperCase() +
                            user.status.slice(1)}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-gray-500">
                      {formatDate(user.created_at)}
                    </td>

                    <td className="px-4 py-4">
                      {canEdit ? (
                        <div className="flex flex-col gap-2">

                          <select
                            aria-label={`Role for ${user.username}`}
                            value={user.role}
                            disabled={isSaving}
                            onChange={(e) =>
                              updateUser(
                                user.id,
                                e.target.value,
                                user.status
                              )
                            }
                            className="rounded-md border border-gray-300 px-2 py-2 text-sm disabled:opacity-50"
                          >
                            {roles.map((role) => (
                              <option key={role} value={role}>
                                {role.charAt(0).toUpperCase() + role.slice(1)}
                              </option>
                            ))}
                          </select>

                          <button
                            disabled={isSaving}
                            onClick={() =>
                              updateUser(
                                user.id,
                                user.role,
                                user.status === 'approved'
                                  ? 'inactive'
                                  : 'approved'
                              )
                            }
                            className={`rounded-md px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                              user.status === 'approved'
                                ? 'bg-red-600 hover:bg-red-700'
                                : 'bg-green-600 hover:bg-green-700'
                            }`}
                          >
                            {isSaving
                              ? 'Saving...'
                              : user.status === 'approved'
                                ? 'Deactivate'
                                : 'Activate'}
                          </button>

                        </div>
                      ) : (
                        <span className="text-xs text-gray-400">
                          {user.status === 'pending'
                            ? 'Awaiting approval'
                            : user.status === 'rejected'
                              ? 'Rejected account'
                              : 'Not editable'}
                        </span>
                      )}
                    </td>

                  </tr>
                )
              })}
            </tbody>

          </table>
        </div>
      )}

      <p className="mt-4 text-xs text-gray-400">
        Showing {filteredUsers.length} of {totalUsers} users.
        Pending accounts must be handled through Pending Approvals.
      </p>

    </section>
  )
}
