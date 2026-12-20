import { connection, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

import { summarize, type Snapshot } from '@/lib/workshopOverview'
import { workshopDate } from '@/lib/tools'

async function overview(manager: boolean) {
  const today = workshopDate()
  async function rows<K extends Exclude<keyof Snapshot, 'customers'>>(
    key: K,
    table: string,
    fields: string,
    filters: Record<string, string | boolean | string[]> = {},
  ): Promise<Snapshot[K] | null> {
    const result: unknown[] = []
    try {
      for (;;) {
        let query = supabaseAdmin.from(table).select(fields, { count: 'exact' })
        for (const [field, value] of Object.entries(filters))
          query = Array.isArray(value) ? query.in(field, value) : query.eq(field, value)
        if (key === 'events') query = query.lt('expected_return', today)
        const { data, count, error } = await query
          .order(key === 'balances' ? 'product_id' : 'id')
          .range(result.length, result.length + 499)
        if (error || !data) throw Error()
        result.push(...data)
        if (!data.length || result.length >= (count ?? 0)) return result as Snapshot[K]
      }
    } catch {
      console.error('Dashboard data unavailable', key)
      return null
    }
  }
  const [customers, jobs, materials, balances, quotes, bills, workers, attendance, tools, events] =
    await Promise.all([
      supabaseAdmin
        .from('customers')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true),
      rows('jobs', 'jobs', 'job_code,title,status,due_date', {
        status: ['PLANNED', 'IN_PROGRESS', 'ON_HOLD'],
      }),
      rows('materials', 'products', 'id,name,sku,category,unit,reorder_level,tracking_method', {
        is_active: true,
      }),
      rows('balances', 'inventory_balances', 'product_id,quantity'),
      rows('quotes', 'quotations', 'status,valid_until', { status: ['DRAFT', 'SENT', 'APPROVED'] }),
      manager
        ? rows('bills', 'invoices', 'total_amount,paid_amount,due_date', {
            status: ['ISSUED', 'PARTIAL'],
            currency: 'LKR',
          })
        : null,
      manager ? rows('workers', 'workshop_workers', 'id', { is_active: true }) : null,
      manager ? rows('attendance', 'worker_attendance', 'worker_id', { work_date: today }) : null,
      manager ? rows('tools', 'tools', 'id,version,name,code,status,next_service') : null,
      manager ? rows('events', 'tool_transactions', 'tool_id,version,expected_return') : null,
    ])
  return NextResponse.json(
    summarize(
      {
        customers: customers.count,
        jobs,
        materials,
        balances,
        quotes,
        bills,
        workers,
        attendance,
        tools,
        events,
      },
      manager,
      today,
    ),
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}

export async function GET(request: Request) {
  await connection()

  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (new URL(request.url).searchParams.get('overview') === '1') {
      return await overview(['admin', 'manager'].includes(user.role))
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
      return NextResponse.json({ error: 'Unable to load dashboard summary.' }, { status: 500 })
    }

    return NextResponse.json({
      activeCustomers: customers.count ?? 0,
      activeMaterials: materials.count ?? 0,
      openJobs: jobs.count ?? 0,
    })
  } catch (error) {
    console.error('Dashboard summary error:', error)
    return NextResponse.json({ error: 'Unable to load dashboard summary.' }, { status: 500 })
  }
}
