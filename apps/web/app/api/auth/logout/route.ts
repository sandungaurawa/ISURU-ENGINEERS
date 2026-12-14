
import { NextResponse } from 'next/server'
import { destroySession } from '@/lib/auth/session'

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

    await destroySession()

    return NextResponse.json({
      success: true,
      message: 'Logged out successfully.',
    })
  } catch {
    return NextResponse.json(
      { error: 'Unable to logout.' },
      { status: 500 }
    )
  }
}
