
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { supabaseAdmin } from '@/lib/supabase/admin'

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

  // 1. First name + initials
  for (let i = 1; i <= otherNames.length; i++) {
    const initials = otherNames
      .slice(0, i)
      .map((name) => name[0])
      .join('')

    candidates.push(`${firstName}.${initials}`)
  }

  // 2. Expand the last name letter by letter
  const allInitials = otherNames
    .map((name) => name[0])
    .join('')

  const lastName = otherNames[otherNames.length - 1]
  const previousInitials = allInitials.slice(0, -1)

  for (let i = 2; i <= lastName.length; i++) {
    candidates.push(
      `${firstName}.${previousInitials}${lastName.slice(0, i)}`
    )
  }

  // 3. Final fallback with numbers
  const baseUsername = `${firstName}.${allInitials}`

  for (let i = 1; i <= 999; i++) {
    candidates.push(
      `${baseUsername}${String(i).padStart(2, '0')}`
    )
  }

  return [...new Set(candidates)].filter(
    (username) => username.length >= 3 && username.length <= 30
  )
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get('origin')
    const requestOrigin = new URL(request.url).origin

    if (origin !== requestOrigin) {
      return NextResponse.json(
        { error: 'Invalid request origin.' },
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

    if (fullName.length < 2 || fullName.length > 100) {
      return NextResponse.json(
        { error: 'Please enter a valid full name.' },
        { status: 400 }
      )
    }

    const candidates = generateUsernameCandidates(fullName)

    if (candidates.length === 0) {
      return NextResponse.json(
        {
          error: 'Please enter your full name using English letters and at least two names.',
        },
        { status: 400 }
      )
    }

    if (password.length < 8 || password.length > 128) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters.' },
        { status: 400 }
      )
    }

    const passwordHash = await bcrypt.hash(password, 12)

    for (const username of candidates) {
      const { error } = await supabaseAdmin
        .from('app_users')
        .insert({
          full_name: fullName,
          username,
          password_hash: passwordHash,
          role: 'staff',
          status: 'pending',
          must_change_password: false,
        })

      if (!error) {
        return NextResponse.json({
          success: true,
          username,
          message: `Registration successful. Your username is ${username}. Please wait for admin approval.`,
        })
      }

      if (error.code === '23505') {
        continue
      }

      console.error('Registration database error:', error.message)

      return NextResponse.json(
        { error: 'Unable to create account.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      {
        error: 'Unable to generate a unique username. Please contact the administrator.',
      },
      { status: 409 }
    )
  } catch (error) {
    console.error('Registration error:', error)

    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    )
  }
}
