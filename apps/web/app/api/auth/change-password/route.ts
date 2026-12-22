
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  try {
    // Validate request origin
    const origin = request.headers.get('origin')

    if (origin && origin !== new URL(request.url).origin) {
      return NextResponse.json(
        { error: 'Invalid request origin' },
        { status: 403 }
      )
    }

    // Check logged-in user
    const currentUser = await getCurrentUser({ allowStaff: true, allowTemporaryPassword: true })

    if (!currentUser) {
      return NextResponse.json(
        { error: 'Please login first.' },
        { status: 401 }
      )
    }

    const body = await request.json()

    const { currentPassword, newPassword, confirmPassword } = body

    if (
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string' ||
      typeof confirmPassword !== 'string'
    ) {
      return NextResponse.json(
        { error: 'Please fill in all password fields.' },
        { status: 400 }
      )
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return NextResponse.json(
        { error: 'New password must be between 8 and 128 characters.' },
        { status: 400 }
      )
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: 'New passwords do not match.' },
        { status: 400 }
      )
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { error: 'New password must be different from current password.' },
        { status: 400 }
      )
    }

    // Get current password hash
    const { data: account, error: fetchError } = await supabaseAdmin
      .from('app_users')
      .select('password_hash')
      .eq('id', currentUser.id)
      .eq('status', 'approved')
      .single()

    if (fetchError || !account) {
      return NextResponse.json(
        { error: 'Unable to verify your account.' },
        { status: 400 }
      )
    }

    // Verify current password
    const passwordMatches = await bcrypt.compare(
      currentPassword,
      account.password_hash
    )

    if (!passwordMatches) {
      return NextResponse.json(
        { error: 'Current password is incorrect.' },
        { status: 400 }
      )
    }

    // Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, 12)

    // Update password
    const { error: updateError } = await supabaseAdmin
      .from('app_users')
      .update({
        password_hash: newPasswordHash,
        must_change_password: false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', currentUser.id)

    if (updateError) {
      console.error('Password update error:', updateError)

      return NextResponse.json(
        { error: 'Failed to update password.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      message: 'Password changed successfully.',
    })
  } catch (error) {
    console.error('Change password error:', error)

    return NextResponse.json(
      { error: 'Internal server error.' },
      { status: 500 }
    )
  }
}
