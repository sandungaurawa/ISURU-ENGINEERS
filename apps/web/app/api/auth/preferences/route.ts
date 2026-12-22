import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin')

  if (origin) {
    try {
      if (new URL(origin).origin !== request.nextUrl.origin) return false
    } catch {
      return false
    }
  }

  return request.headers.get('sec-fetch-site') !== 'cross-site'
}

export async function PATCH(request: NextRequest) {
  try {
    if (!sameOrigin(request)) {
      return NextResponse.json(
        { error: 'Invalid request origin.' },
        { status: 403 }
      )
    }

    const user = await getCurrentUser({ allowStaff: true })
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { error: 'Request body must be valid JSON.' },
        { status: 400 }
      )
    }

    if (
      typeof body !== 'object' ||
      body === null ||
      !('ui_language' in body) ||
      (body.ui_language !== 'si' && body.ui_language !== 'en')
    ) {
      return NextResponse.json(
        { error: 'Choose Sinhala or English.' },
        { status: 400 }
      )
    }

    const { error } = await supabaseAdmin
      .from('app_users')
      .update({ ui_language: body.ui_language })
      .eq('id', user.id)
      .eq('status', 'approved')

    if (error) {
      console.error('User language preference update error:', error)
      return NextResponse.json(
        { error: 'Unable to save your language preference.' },
        { status: 500 }
      )
    }

    return NextResponse.json({ ui_language: body.ui_language })
  } catch (error) {
    console.error('User language preference PATCH error:', error)
    return NextResponse.json(
      { error: 'Unable to save your language preference.' },
      { status: 500 }
    )
  }
}
