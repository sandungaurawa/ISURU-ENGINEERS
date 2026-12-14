
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { createSession } from '@/lib/auth/session'



export async function POST(request: Request) {
  try {
    const body = await request.json()

    const username =
      typeof body.username === 'string'
        ? body.username.trim().toLowerCase()
        : ''

    const password =
      typeof body.password === 'string'
        ? body.password
        : ''

    if (
      !/^[a-z0-9._-]{3,30}$/.test(username) ||
      password.length === 0 ||
      password.length > 128
    ) {
      return NextResponse.json(
        { error: 'Invalid username or password.' },
        { status: 400 }
      )
    }

    const { data: user, error } = await supabaseAdmin
      .from('app_users')
      .select('id, username, password_hash, role, status, must_change_password')
      .eq('username', username)
      .maybeSingle()

    if (error) {
      console.error('Login database error:', error.message)

      return NextResponse.json(
        { error: 'Unable to process login.' },
        { status: 500 }
      )
    }

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid username or password.' },
        { status: 401 }
      )
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    )

    if (!passwordMatches) {
      return NextResponse.json(
        { error: 'Invalid username or password.' },
        { status: 401 }
      )
    }

    if (user.status !== 'approved') {
      return NextResponse.json(
        { error: 'Your account is not approved or is inactive.' },
        { status: 403 }
      )
    }

    await createSession(user.id)

    return NextResponse.json({
      success: true,
      message: 'Login successful.',
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        mustChangePassword: user.must_change_password,
      },
    })
  } catch (error) {
    console.error('Login error:', error)

    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    )
  }
}
