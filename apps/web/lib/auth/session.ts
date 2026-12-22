
import 'server-only'

import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { supabaseAdmin } from '@/lib/supabase/admin'

const COOKIE_NAME = 'isuru_session'
const SESSION_DAYS = 7

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(
    Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000
  )

  const { error } = await supabaseAdmin
    .from('app_sessions')
    .insert({
      user_id: userId,
      token_hash: hashToken(token),
      expires_at: expiresAt.toISOString(),
    })

  if (error) throw error

  const cookieStore = await cookies()

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  })
}

export async function getCurrentUser({ allowTemporaryPassword = false, allowStaff = false } = {}) {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value

  if (!token) return null

  const { data: session, error: sessionError } = await supabaseAdmin
    .from('app_sessions')
    .select('app_users!inner(id, full_name, username, role, status, must_change_password, ui_language)')
    .eq('app_users.status', 'approved')
    .eq('token_hash', hashToken(token))
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()

  if (sessionError || !session) return null

  const user = Array.isArray(session.app_users) ? session.app_users[0] : session.app_users
  if (!user || user.status !== 'approved') return null
  if (user.must_change_password && !allowTemporaryPassword) return null

  if (!allowStaff && !['admin', 'manager'].includes(user.role)) return null
  return user
}

export async function destroySession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value

  if (token) {
    await supabaseAdmin
      .from('app_sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('token_hash', hashToken(token))
      .is('revoked_at', null)
  }

  cookieStore.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}
