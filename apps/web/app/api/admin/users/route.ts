
import { NextResponse } from 'next/server'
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

    const view = new URL(request.url).searchParams.get('view')

    let query = supabaseAdmin
      .from('app_users')
      .select('id, full_name, username, role, status, created_at')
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
    if (userId === currentUser.id) {
      return NextResponse.json(
        { error: 'You cannot modify your own account' },
        { status: 400 }
      )
    }

    // Get target user
    const { data: targetUser, error: fetchError } = await supabaseAdmin
      .from('app_users')
      .select('id, role, status')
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
