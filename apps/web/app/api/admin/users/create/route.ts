
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const allowedRoles = ['admin', 'manager', 'cashier', 'staff']

function generateUsernameCandidates(fullName: string): string[] {
  const parts = fullName
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((part) => part.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean)

  if (parts.length < 2) return []

  const firstName = parts[0]
  const otherNames = parts.slice(1)
  const candidates: string[] = []

  // First name + initials
  for (let i = 1; i <= otherNames.length; i++) {
    const initials = otherNames
      .slice(0, i)
      .map((name) => name[0])
      .join('')

    candidates.push(`${firstName}.${initials}`)
  }

  // Expand the last name
  const allInitials = otherNames.map((name) => name[0]).join('')
  const lastName = otherNames[otherNames.length - 1]
  const previousInitials = allInitials.slice(0, -1)

  for (let i = 2; i <= lastName.length; i++) {
    candidates.push(
      `${firstName}.${previousInitials}${lastName.slice(0, i)}`
    )
  }

  // Numeric fallback
  const baseUsername = `${firstName}.${allInitials}`

  for (let i = 1; i <= 999; i++) {
    candidates.push(`${baseUsername}${String(i).padStart(2, '0')}`)
  }

  return [...new Set(candidates)].filter(
    (username) => username.length >= 3 && username.length <= 30
  )
}

export async function POST(request: Request) {
  try {
    // Verify request origin
    const origin = request.headers.get('origin')
    const requestOrigin = new URL(request.url).origin

    if (origin !== requestOrigin) {
      return NextResponse.json(
        { error: 'Invalid request origin.' },
        { status: 403 }
      )
    }

    // Verify admin session
    const currentUser = await getCurrentUser()

    if (!currentUser || currentUser.role !== 'admin') {
      return NextResponse.json(
        { error: 'Admin access required.' },
        { status: 403 }
      )
    }

    const body = await request.json()

    const fullName =
      typeof body.fullName === 'string'
        ? body.fullName.trim().replace(/\s+/g, ' ')
        : ''

    const password =
      typeof body.password === 'string'
        ? body.password
        : ''

    const role =
      typeof body.role === 'string'
        ? body.role
        : ''

    if (fullName.length < 2 || fullName.length > 100) {
      return NextResponse.json(
        { error: 'Please enter a valid full name.' },
        { status: 400 }
      )
    }

    if (!allowedRoles.includes(role)) {
      return NextResponse.json(
        { error: 'Please select a valid role.' },
        { status: 400 }
      )
    }

    if (password.length < 8 || password.length > 128) {
      return NextResponse.json(
        { error: 'Password must be between 8 and 128 characters.' },
        { status: 400 }
      )
    }

    const candidates = generateUsernameCandidates(fullName)

    if (candidates.length === 0) {
      return NextResponse.json(
        {
          error: 'Please enter at least two names using English letters.',
        },
        { status: 400 }
      )
    }

    const passwordHash = await bcrypt.hash(password, 12)
    const now = new Date().toISOString()

    // Try usernames until a unique one is found
    for (const username of candidates) {
      const { data, error } = await supabaseAdmin
        .from('app_users')
        .insert({
          full_name: fullName,
          username,
          password_hash: passwordHash,
          role,
          status: 'approved',
          must_change_password: true,
          created_by: currentUser.id,
          approved_by: currentUser.id,
          approved_at: now,
        })
        .select('id, full_name, username, role, status')
        .single()

      if (!error && data) {
        return NextResponse.json({
          success: true,
          message: 'User created successfully.',
          user: data,
        })
      }

      if (error?.code === '23505') {
        continue
      }

      console.error('Create user database error:', error?.message)

      return NextResponse.json(
        { error: 'Unable to create user.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      { error: 'Unable to generate a unique username.' },
      { status: 409 }
    )
  } catch (error) {
    console.error('Create user error:', error)

    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    )
  }
}
