
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const allowedRoles = ['admin', 'manager', 'cashier', 'staff']
const allowedStatuses = ['approved', 'rejected', 'inactive']

function isSameOrigin(request: Request) {
  const origin = request.headers.get('origin')

  if (!origin) return true

  return origin === new URL(request.url).origin
}

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser()

    if (!currentUser || currentUser.role !== 'admin') {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 403 }
      )
    }

    const params = new URL(request.url).searchParams
    const view = params.get('view')
    if (view === 'audit') {
      if (currentUser.must_change_password) {
        return NextResponse.json({ error: 'Change your password first.' }, { status: 403 })
      }
      const before = params.get('before')
      const action = params.get('action')
      const actor = params.get('actor')?.trim()
      const date = params.get('date')
      const start = new Date(date + 'T00:00:00+05:30')
      if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(start.getTime()) ||
          new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date)) {
        return NextResponse.json({ error: 'Invalid date.' }, { status: 400 })
      }
      if (action && !/^[a-z_]{1,40}$/.test(action)) {
        return NextResponse.json({ error: 'Invalid action.' }, { status: 400 })
      }
      function fetchEvents(legacy: boolean) {
        const columns = 'id, occurred_at, actor_username, target_username, target_id, action'
        let events = supabaseAdmin.from('admin_account_audit')
          .select(legacy ? columns : columns + ', target_label, old_values, new_values')
          .order('id', { ascending: false }).limit(21)
        if (action) events = events.eq('action', action)
        if (actor) events = events.eq('actor_username', actor)
        if (date) events = events.gte('occurred_at', start.toISOString())
          .lt('occurred_at', new Date(start.getTime() + 86400000).toISOString())
        if (before && /^\d+$/.test(before)) events = events.lt('id', before)
        return events
      }
      const result = await fetchEvents(false)
      const legacy = result.error?.code === '42703'
      const { data, error } = legacy ? await fetchEvents(true) : result
      if (error) return NextResponse.json({ error: 'Unable to load audit log.' }, { status: 500 })
      return NextResponse.json({ entries: data.slice(0, 20), more: data.length > 20, legacy },
        { headers: { 'Cache-Control': 'private, no-store' } })
    }

    let query = supabaseAdmin
      .from('app_users')
      .select('id, full_name, username, role, status, created_at')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })

    // Default view: pending users only
    if (view !== 'all') {
      query = query.eq('status', 'pending')
    }

    const { data, error } = await query

    if (error) {
      console.error('User fetch error:', error)

      return NextResponse.json(
        { error: 'Failed to load users' },
        { status: 500 }
      )
    }

    return NextResponse.json({ users: data ?? [] })
  } catch (error) {
    console.error('GET users error:', error)

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: Request) {
  try {
    if (new URL(request.url).searchParams.get('view') === 'audit') {
      return NextResponse.json({ error: 'Read only.' }, { status: 405, headers: { Allow: 'GET' } })
    }
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { error: 'Invalid request origin' },
        { status: 403 }
      )
    }

    const currentUser = await getCurrentUser()

    if (!currentUser || currentUser.role !== 'admin') {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 403 }
      )
    }

    const body = await request.json()

    const { userId, role, status } = body

    if (
      typeof userId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
    ) {
      return NextResponse.json(
        { error: 'Invalid user ID' },
        { status: 400 }
      )
    }

    if (body.action !== undefined) {
      const { action, password } = body
      if (currentUser.must_change_password || currentUser.id === userId.toLowerCase()) {
        return NextResponse.json({ error: 'Action not allowed.' }, { status: 403 })
      }
      if (action !== 'reset_password' && action !== 'delete_account') {
        return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
      }
      if (action === 'reset_password' && (typeof password !== 'string' ||
          password.trim().length < 8 || bcrypt.truncates(password))) {
        return NextResponse.json({ error: 'Use at least 8 characters and at most 72 UTF-8 bytes.' }, { status: 400 })
      }
      const { data, error } = await supabaseAdmin.rpc('admin_account_action', {
        p_actor: currentUser.id,
        p_target: userId,
        p_action: action,
        p_hash: action === 'reset_password' ? await bcrypt.hash(password, 12) : null,
      })
      if (error || data !== 'ok') {
        return NextResponse.json({ error: 'Account action failed. Refresh and try again.' },
          { status: error ? 500 : data === 'forbidden' ? 403 : 409 })
      }
      return NextResponse.json({ success: true })
    }

    if (!allowedRoles.includes(role)) {
      return NextResponse.json(
        { error: 'Invalid role' },
        { status: 400 }
      )
    }

    if (!allowedStatuses.includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status' },
        { status: 400 }
      )
    }

    // Prevent changing your own account
    if (userId.toLowerCase() === currentUser.id) {
      return NextResponse.json(
        { error: 'You cannot modify your own account' },
        { status: 400 }
      )
    }

    // Get target user
    const { data: targetUser, error: fetchError } = await supabaseAdmin
      .from('app_users')
      .select('id, role, status')
      .is('deleted_at', null)
      .eq('id', userId)
      .maybeSingle()

    if (fetchError) {
      console.error('Target user fetch error:', fetchError)

      return NextResponse.json(
        { error: 'Failed to find user' },
        { status: 500 }
      )
    }

    if (!targetUser) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    const isPending = targetUser.status === 'pending'
    const isExistingUser = ['approved', 'inactive'].includes(
      targetUser.status
    )

    // Pending users can only be approved or rejected
    if (isPending && !['approved', 'rejected'].includes(status)) {
      return NextResponse.json(
        { error: 'Pending users can only be approved or rejected' },
        { status: 400 }
      )
    }

    // Existing users can only be activated or deactivated
    if (isExistingUser && !['approved', 'inactive'].includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status change for existing user' },
        { status: 400 }
      )
    }

    // Rejected accounts cannot be modified through this endpoint
    if (!isPending && !isExistingUser) {
      return NextResponse.json(
        { error: 'This account cannot be modified' },
        { status: 400 }
      )
    }

    if (role === 'cashier' && targetUser.role !== 'cashier') {
      return NextResponse.json({error:'Select Staff, Manager or Admin.'},{status:400})
    }
    // Protect the last active administrator
    const removesAdminAccess =
      targetUser.role === 'admin' &&
      (role !== 'admin' || status !== 'approved')

    if (removesAdminAccess) {
      const { count, error: countError } = await supabaseAdmin
        .from('app_users')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'admin')
        .eq('status', 'approved')
        .neq('id', userId)

      if (countError) {
        console.error('Admin count error:', countError)

        return NextResponse.json(
          { error: 'Could not verify administrator accounts' },
          { status: 500 }
        )
      }

      if (count === 0) {
        return NextResponse.json(
          { error: 'At least one active administrator must remain' },
          { status: 400 }
        )
      }
    }

    const now = new Date().toISOString()

    const updateData: Record<string, unknown> = {
      role,
      status,
      updated_at: now,
    }

    // Set approval details only during the initial approval process
    if (isPending) {
      updateData.approved_by = status === 'approved'
        ? currentUser.id
        : null

      updateData.approved_at = status === 'approved'
        ? now
        : null
    }

    const { data: updatedUser, error: updateError } = await supabaseAdmin
      .from('app_users')
      .update(updateData)
      .is('deleted_at', null)
      .eq('id', userId)
      .select('id, full_name, username, role, status')
      .single()

    if (updateError) {
      console.error('User update error:', updateError)

      return NextResponse.json(
        { error: 'Failed to update user' },
        { status: 500 }
      )
    }

    // Revoke existing sessions when a user is deactivated
    if (status === 'inactive') {
      const { error: sessionError } = await supabaseAdmin
        .from('app_sessions')
        .update({ revoked_at: now })
        .eq('user_id', userId)
        .is('revoked_at', null)

      if (sessionError) {
        console.error('Session revocation error:', sessionError)
      }
    }

    return NextResponse.json({
      message: 'User updated successfully',
      user: updatedUser,
    })
  } catch (error) {
    console.error('PATCH users error:', error)

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
