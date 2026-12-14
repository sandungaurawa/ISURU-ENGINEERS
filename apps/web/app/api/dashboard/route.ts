import { connection, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function GET(request: Request) {
  await connection()

  try {
    void request
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const [customers, materials, jobs] = await Promise.all([
      supabaseAdmin
        .from('customers')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true),
      supabaseAdmin
        .from('products')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true),
      supabaseAdmin
        .from('jobs')
        .select('id', { count: 'exact', head: true })
        .in('status', ['PLANNED', 'IN_PROGRESS', 'ON_HOLD']),
    ])

    const failedQuery = [customers, materials, jobs].find((result) => result.error)
    if (failedQuery?.error) {
      console.error('Dashboard summary query failed:', failedQuery.error)
      return NextResponse.json(
        { error: 'Unable to load dashboard summary.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      activeCustomers: customers.count ?? 0,
      activeMaterials: materials.count ?? 0,
      openJobs: jobs.count ?? 0,
    })
  } catch (error) {
    console.error('Dashboard summary error:', error)
    return NextResponse.json(
      { error: 'Unable to load dashboard summary.' },
      { status: 500 }
    )
  }
}
