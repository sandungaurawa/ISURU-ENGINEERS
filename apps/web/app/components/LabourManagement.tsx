'use client'

import RegisterTable, { RegisterTr } from './RegisterTable'
import { PaymentFields, type PaymentDetails, type BankSummary } from './BankAccounts'

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useLanguage } from '../i18n/language'

type Tab = 'workers' | 'attendance' | 'advances' | 'payroll'
type Worker = {
  id: string
  worker_code: string
  full_name: string
  phone: string | null
  daily_rate: number
  is_active: boolean
  notes: string | null
}
type Attendance = {
  id: string
  worker_id: string
  work_date: string
  paid_days: number
  daily_rate: number
  job_id: string | null
  notes: string | null
  workshop_workers: { worker_code: string; full_name: string } | null
  jobs: { job_code: string; title: string } | null
}
type Advance = {
  id: string
  worker_id: string
  amount: number
  advance_date: string
  notes: string | null
  payment_method: string
  bank?: BankSummary | null
  reference_number: string | null
  workshop_workers: { worker_code: string; full_name: string } | null
}
type PayrollPayment = {
  id: string
  amount: number
  payment_date: string
  payment_method: string
  bank?: BankSummary | null
  reference_number: string | null
}
type PayrollLine = {
  id: string
  worker_id: string
  paid_days: number
  gross_amount: number
  advance_amount: number
  net_amount: number
  paid_amount: number
  payment_status: 'UNPAID' | 'PARTIAL' | 'PAID'
  workshop_workers: { worker_code: string; full_name: string } | null
  payroll_payments: PayrollPayment[]
}
type PayrollRun = {
  id: string
  period_start: string
  period_end: string
  status: 'OPEN' | 'PARTIAL' | 'PAID'
  gross_total: number
  advances_total: number
  net_total: number
  paid_total: number
  payroll_lines: PayrollLine[]
}
type Job = { id: string; job_code: string; title: string; status: string }
type WorkerForm = {
  full_name: string
  phone: string
  daily_rate: string
  notes: string
  is_active: boolean
}
type AttendanceForm = {
  worker_id: string
  work_date: string
  paid_days: '0.5' | '1'
  job_id: string
  notes: string
}
type AdvanceForm = PaymentDetails & {
  worker_id: string
  amount: string
  advance_date: string
  reference_number: string
  notes: string
}
type PaymentForm = PaymentDetails & {
  amount: string
  payment_date: string
  reference_number: string
  notes: string
}
type Allocation = { advance_id: string; amount: number }

const tabs: Tab[] = ['workers', 'attendance', 'advances', 'payroll']
const inputClass =
  'w-full rounded-lg border border-(--brand-line) bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-(--brand-sand)'
const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'
const today = () => new Date().toLocaleDateString('en-CA')
const currentMonth = () => today().slice(0, 7)
const blankWorker: WorkerForm = {
  full_name: '',
  phone: '',
  daily_rate: '',
  notes: '',
  is_active: true,
}
const blankAttendance: AttendanceForm = {
  worker_id: '',
  work_date: today(),
  paid_days: '1',
  job_id: '',
  notes: '',
}
const blankAdvance: AdvanceForm = {
  worker_id: '',
  amount: '',
  advance_date: today(),
  payment_method: 'CASH',
  reference_number: '',
  notes: '',
}
const blankPayment: PaymentForm = {
  amount: '',
  payment_date: today(),
  payment_method: 'CASH',
  reference_number: '',
  notes: '',
}

function formatLkr(value: number) {
  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    minimumFractionDigits: 2,
  }).format(Number(value) || 0)
}

function monthDates(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) return null
  const [year, monthNumber] = month.split('-').map(Number)
  const start = `${month}-01`
  const end = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10)
  return { start, end }
}

function RegisterRow({ notes, columns, children }: {
  notes: string | null
  columns: number
  children: ReactNode
}) {
  const { t } = useLanguage()
  const note = notes?.trim()
  return (
    <>
      <RegisterTr>{children}</RegisterTr>
      {note && (
        <tr className="border-t-0">
          <td colSpan={columns} className="px-5 pb-4">
            <div className="flex w-fit max-w-[min(100%,75vw)] items-baseline gap-2 rounded-md border-l-2 border-(--brand-brown) bg-gray-50 px-3 py-2 text-sm text-gray-700">
              <span className="shrink-0 text-xs font-semibold text-(--brand-brown)">{t('Notes')}</span>
              <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">{note}</span>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

export default function LabourManagement({ userRole,attendance:recordToday,payroll }: { userRole: string;attendance?:boolean;payroll?:boolean }) {
  const { language, t } = useLanguage()
  const canManage = ['admin', 'manager'].includes(userRole.toLowerCase())
  const [activeTab, setActiveTab] = useState<Tab>(recordToday?'attendance':payroll?'payroll':'workers')
  const [workers, setWorkers] = useState<Worker[]>([])
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const [advances, setAdvances] = useState<Advance[]>([])
  const [payrolls, setPayrolls] = useState<PayrollRun[]>([])
  const [allocations, setAllocations] = useState<Allocation[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [workerFormOpen, setWorkerFormOpen] = useState(false)
  const [attendanceFormOpen, setAttendanceFormOpen] = useState(!!recordToday && canManage)
  const [advanceFormOpen, setAdvanceFormOpen] = useState(false)
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null)
  const [jobsUnavailable,setJobsUnavailable]=useState(false)
  const [editingAttendance, setEditingAttendance] = useState<Attendance | null>(null)
  const [paymentLine, setPaymentLine] = useState<PayrollLine | null>(null)
  const [workerForm, setWorkerForm] = useState<WorkerForm>(blankWorker)
  const [attendanceForm, setAttendanceForm] = useState<AttendanceForm>(()=>({...blankAttendance,work_date:today()}))
  const [advanceForm, setAdvanceForm] = useState<AdvanceForm>(blankAdvance)
  const [paymentForm, setPaymentForm] = useState<PaymentForm>(blankPayment)
  const [payrollMonth, setPayrollMonth] = useState(currentMonth())
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [labourResponse, jobsResponse] = await Promise.all([
        fetch('/api/labour'),
        fetch('/api/jobs?page=1',{signal:AbortSignal.timeout(5000)}).catch(()=>null),
      ])
      const [labourData, jobsData] = await Promise.all([
        labourResponse.json(),
        jobsResponse?.ok ? jobsResponse.json().catch(()=>null) : null,
      ])
      if (!labourResponse.ok) throw new Error(labourData.error || 'Unable to load labour records.')
      setJobsUnavailable(!jobsData?.jobs)
      setWorkers(labourData.workers ?? [])
      setAttendance(labourData.attendance ?? [])
      setAdvances(labourData.advances ?? [])
      setPayrolls(labourData.payrolls ?? [])
      setAllocations(labourData.advance_allocations ?? [])
      setJobs(jobsData?.jobs ?? [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load labour records.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!canManage) return
    const timer = setTimeout(() => void loadData(), 0)
    return () => clearTimeout(timer)
  }, [canManage, loadData])

  async function submitAction(payload: Record<string, unknown>, message: string) {
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/labour', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to save labour records.')
      setSuccess(t(message))
      await loadData()
      return true
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to save labour records.')
      return false
    } finally {
      setSaving(false)
    }
  }

  function openWorkerForm(worker?: Worker) {
    setError('')
    setEditingWorker(worker ?? null)
    setWorkerForm(worker ? {
      full_name: worker.full_name,
      phone: worker.phone ?? '',
      daily_rate: String(worker.daily_rate),
      notes: worker.notes ?? '',
      is_active: worker.is_active,
    } : { ...blankWorker })
    setWorkerFormOpen(true)
  }

  function openAttendanceForm(entry?: Attendance) {
    setError('')
    setEditingAttendance(entry ?? null)
    setAttendanceForm(entry ? {
      worker_id: entry.worker_id,
      work_date: entry.work_date,
      paid_days: Number(entry.paid_days) === 0.5 ? '0.5' : '1',
      job_id: entry.job_id ?? '',
      notes: entry.notes ?? '',
    } : { ...blankAttendance, work_date: today() })
    setAttendanceFormOpen(true)
  }

  async function saveWorker(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const saved = await submitAction({
      action: editingWorker ? 'update_worker' : 'create_worker',
      worker_id: editingWorker?.id,
      ...workerForm,
      daily_rate: Number(workerForm.daily_rate),
    }, editingWorker ? 'Worker details updated successfully.' : 'Worker created successfully.')
    if (saved) setWorkerFormOpen(false)
  }

  const si = language === 'si'
  const existingDay = !editingAttendance && attendance.find(row => row.worker_id === attendanceForm.worker_id && row.work_date === attendanceForm.work_date)
  const dayWorker = workers.find(worker => worker.id === attendanceForm.worker_id)
  const dayRate = editingAttendance?.daily_rate ?? dayWorker?.daily_rate
  async function saveAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (existingDay) return
    const saved = await submitAction({
      action: 'record_attendance',
      ...attendanceForm,
      paid_days: Number(attendanceForm.paid_days),
      job_id: attendanceForm.job_id || null,
    }, editingAttendance ? 'Attendance updated successfully.' : 'Attendance recorded successfully.')
    if (saved) {
      setAttendanceFormOpen(false)
      setEditingAttendance(null)
    }
  }

  async function saveAdvance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const saved = await submitAction({
      action: 'record_advance',
      ...advanceForm,
      amount: Number(advanceForm.amount),
    }, 'Worker advance recorded successfully.')
    if (saved) setAdvanceFormOpen(false)
  }

  async function generatePayroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const dates = monthDates(payrollMonth)
    if (!dates) return
    const saved = await submitAction({
      action: 'generate_payroll',
      period_start: dates.start,
      period_end: dates.end,
    }, 'Payroll generated successfully.')
    if (saved) setActiveTab('payroll')
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!paymentLine) return
    const saved = await submitAction({
      action: 'record_payment',
      payroll_line_id: paymentLine.id,
      ...paymentForm,
      amount: Number(paymentForm.amount),
    }, 'Payroll payment recorded successfully.')
    if (saved) setPaymentLine(null)
  }

  const allocatedByAdvance = useMemo(() => {
    const result = new Map<string, number>()
    for (const allocation of allocations) {
      result.set(
        allocation.advance_id,
        (result.get(allocation.advance_id) ?? 0) + Number(allocation.amount)
      )
    }
    return result
  }, [allocations])
  const outstandingAdvances = advances.reduce(
    (sum, advance) => sum + Math.max(0, Number(advance.amount) - (allocatedByAdvance.get(advance.id) ?? 0)),
    0
  )
  const payrollDue = payrolls.reduce(
    (sum, run) => sum + Number(run.net_total) - Number(run.paid_total),
    0
  )
  const dates = monthDates(payrollMonth)
  const canGeneratePayroll = Boolean(dates && dates.end <= today())

  if (!canManage) {
    return (
      <div className="rounded-xl border border-(--brand-line) bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-gray-900">{t('Access Restricted')}</h1>
        <p className="mt-2 text-sm text-gray-600">{t('You do not have permission to view labour and payroll.')}</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('Labour & Workers')}</h1>
          <p className="mt-1 text-sm text-gray-500">{t('Manage daily-wage workers, attendance, advances and monthly payroll.')}</p>
        </div>
        {canManage && activeTab === 'workers' && (
          <button type="button" onClick={() => openWorkerForm()} className="rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)">
            + {t('Add worker')}
          </button>
        )}
        {canManage && activeTab === 'attendance' && (
          <button type="button" onClick={() => {
            openAttendanceForm()
          }} disabled={!workers.some((worker) => worker.is_active)} className="rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            + {t('Record attendance')}
          </button>
        )}
        {canManage && activeTab === 'advances' && (
          <button type="button" onClick={() => {
            setError('')
            setAdvanceForm({ ...blankAdvance, advance_date: today() })
            setAdvanceFormOpen(true)
          }} disabled={!workers.length} className="rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            + {t('Record advance')}
          </button>
        )}
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
      {success && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{success}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">{t('Active workers')}</p>
          <p className="mt-2 text-xl xl:text-2xl font-bold text-gray-900">{workers.filter((worker) => worker.is_active).length}</p>
        </div>
        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">{t('Unallocated advances')}</p>
          <p className="mt-2 text-xl xl:text-2xl font-bold text-amber-700">{formatLkr(outstandingAdvances)}</p>
        </div>
        <div className="min-w-0 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm [overflow-wrap:anywhere] tabular-nums">
          <p className="text-sm text-gray-500">{t('Payroll still due')}</p>
          <p className="mt-2 text-xl xl:text-2xl font-bold text-gray-900">{formatLkr(payrollDue)}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 rounded-xl border border-(--brand-line) bg-white p-2">
        {tabs.map((tab) => (
          <button key={tab} type="button" aria-pressed={activeTab === tab} onClick={() => setActiveTab(tab)} className={`rounded-lg px-4 py-2.5 text-sm font-medium ${activeTab === tab ? 'bg-(--brand-brown) text-white' : 'text-gray-500 hover:text-gray-800'}`}>
            {t(tab === 'workers' ? 'Workers' : tab === 'attendance' ? 'Attendance' : tab === 'advances' ? 'Advances' : 'Payroll')}
          </button>
        ))}
      </div>

      {activeTab === 'payroll' && canManage && (
        <form onSubmit={generatePayroll} className="flex flex-wrap items-end gap-3 rounded-xl border border-(--brand-line) bg-white p-4">
          <label className="w-full max-w-xs">
            <span className={labelClass}>{t('Payroll month')}</span>
            <input type="month" required max={currentMonth()} value={payrollMonth} onChange={(event) => setPayrollMonth(event.target.value)} className={inputClass} />
          </label>
          <button type="submit" disabled={saving || !canGeneratePayroll} className="rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {saving ? t('Processing...') : t('Generate payroll')}
          </button>
          <p className="w-full text-xs text-gray-500">{t('Payroll locks attendance for the selected month. Advances are deducted in date order and unused balances carry forward.')}</p>
        </form>
      )}

      {loading ? (
        <p className="rounded-xl border border-(--brand-line) bg-white p-8 text-center text-sm text-gray-500">{t('Loading labour records...')}</p>
      ) : activeTab === 'workers' ? (
        <section className="overflow-hidden rounded-xl border border-(--brand-line) bg-white">
          <div className="border-b border-(--brand-line) px-5 py-4">
            <h2 className="font-semibold text-gray-900">{t('Worker register')} <span className="ml-2 text-sm font-normal text-gray-500">{workers.length}</span></h2>
          </div>
          {!workers.length ? (
            <p className="p-8 text-center text-sm text-gray-500">{t('No workers have been recorded yet.')}</p>
          ) : (
            <div className="work-directory finance-register overflow-x-auto">
              <RegisterTable name="workers" className="w-full min-w-[800px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500"><RegisterTr>
                  <th className="px-5 py-3">{t('Worker')}</th><th className="px-5 py-3">{t('Phone')}</th><th className="px-5 py-3">{t('Daily wage (LKR)')}</th><th className="px-5 py-3">{t('Status')}</th><th className="px-5 py-3 text-right">{t('Actions')}</th>
                </RegisterTr></thead>
                <tbody className="divide-y divide-gray-100">
                  {workers.map((worker) => (
                    <RegisterRow key={worker.id} notes={worker.notes} columns={5}>
                      <td className="px-5 py-4"><p className="font-semibold text-gray-900">{worker.full_name}</p><p className="mt-1 text-xs text-gray-500">{worker.worker_code}</p></td>
                      <td data-label={t('Phone')} className="px-5 py-4 text-gray-600">{worker.phone || '—'}</td>
                      <td data-label={t('Daily wage (LKR)')} className="px-5 py-4 text-gray-900">{formatLkr(Number(worker.daily_rate))}</td>
                      <td data-label={t('Status')} className="px-5 py-4"><span className={`rounded-full px-3 py-1 text-xs font-medium ${worker.is_active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{t(worker.is_active ? 'Active' : 'Inactive')}</span></td>
                      <td data-actions className="px-5 py-4 text-right">{canManage && <button type="button" onClick={() => openWorkerForm(worker)} className="text-xs font-medium text-(--brand-brown) hover:underline">{t('Edit')}</button>}</td>
                    </RegisterRow>
                  ))}
                </tbody>
              </RegisterTable>
            </div>
          )}
        </section>
      ) : activeTab === 'attendance' ? (
        <section className="overflow-hidden rounded-xl border border-(--brand-line) bg-white">
          <div className="border-b border-(--brand-line) px-5 py-4"><h2 className="font-semibold text-gray-900">{t('Attendance register')} <span className="ml-2 text-sm font-normal text-gray-500">{attendance.length}</span></h2></div>
          {!attendance.length ? <p className="p-8 text-center text-sm text-gray-500">{t('No attendance has been recorded yet.')}</p> : (
            <div className="work-directory finance-register overflow-x-auto"><RegisterTable name="attendance" className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500"><RegisterTr><th className="px-5 py-3">{t('Date')}</th><th className="px-5 py-3">{t('Worker')}</th><th className="px-5 py-3">{t('Workshop job')}</th><th className="px-5 py-3">{t('Paid days')}</th><th className="px-5 py-3">{t('Daily wage (LKR)')}</th><th className="px-5 py-3">{t('Earned (LKR)')}</th>{canManage && <th className="px-5 py-3 text-right">{t('Actions')}</th>}</RegisterTr></thead>
              <tbody className="divide-y divide-gray-100">{attendance.map((entry) => (
                  <RegisterRow key={entry.id} notes={entry.notes} columns={canManage ? 7 : 6}>
                    <td className="px-5 py-4 text-gray-600">{new Intl.DateTimeFormat(language === 'si' ? 'si-LK' : 'en-LK').format(new Date(`${entry.work_date}T00:00:00`))}</td>
                    <td data-label={t('Worker')} className="px-5 py-4"><p className="font-medium text-gray-900">{entry.workshop_workers?.full_name ?? '—'}</p><p className="text-xs text-gray-500">{entry.workshop_workers?.worker_code}</p></td>
                    <td data-label={t('Workshop job')} className="px-5 py-4 text-gray-600">{entry.jobs ? `${entry.jobs.job_code} — ${entry.jobs.title}` : (si ? 'සාමාන්‍ය වැඩ' : 'General / mixed work')}</td>
                    <td data-label={t('Paid days')} className="px-5 py-4">{Number(entry.paid_days).toFixed(1)}</td>
                    <td data-label={t('Daily wage (LKR)')} className="px-5 py-4">{formatLkr(Number(entry.daily_rate))}</td>
                    <td data-label={t('Earned (LKR)')} className="px-5 py-4 font-medium">{formatLkr(Number(entry.paid_days) * Number(entry.daily_rate))}</td>
                    {canManage && <td data-actions className="px-5 py-4 text-right">{!payrolls.some((run) => run.period_start === `${entry.work_date.slice(0, 7)}-01`) && <button type="button" onClick={() => openAttendanceForm(entry)} className="text-xs font-medium text-(--brand-brown) hover:underline">{t('Edit')}</button>}</td>}
                  </RegisterRow>
              ))}</tbody>
            </RegisterTable></div>
          )}
        </section>
      ) : activeTab === 'advances' ? (
        <section className="overflow-hidden rounded-xl border border-(--brand-line) bg-white">
          <div className="border-b border-(--brand-line) px-5 py-4"><h2 className="font-semibold text-gray-900">{t('Worker advances')} <span className="ml-2 text-sm font-normal text-gray-500">{advances.length}</span></h2></div>
          {!advances.length ? <p className="p-8 text-center text-sm text-gray-500">{t('No worker advances have been recorded yet.')}</p> : (
            <div className="work-directory finance-register overflow-x-auto"><RegisterTable name="advances" className="w-full min-w-[800px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500"><RegisterTr><th className="px-5 py-3">{t('Date')}</th><th className="px-5 py-3">{t('Worker')}</th><th className="px-5 py-3">{t('Amount (LKR)')}</th><th className="px-5 py-3">{t('Allocated (LKR)')}</th><th className="px-5 py-3">{t('Remaining (LKR)')}</th><th className="px-5 py-3">{t('Payment method')}</th></RegisterTr></thead>
              <tbody className="divide-y divide-gray-100">{advances.map((advance) => {
                const allocated = allocatedByAdvance.get(advance.id) ?? 0
                return (
                  <RegisterRow key={advance.id} notes={advance.notes} columns={6}>
                    <td className="px-5 py-4 text-gray-600">{advance.advance_date}</td>
                    <td data-label={t('Worker')} className="px-5 py-4"><p className="font-medium text-gray-900">{advance.workshop_workers?.full_name ?? '—'}</p><p className="text-xs text-gray-500">{advance.workshop_workers?.worker_code}</p></td>
                    <td data-label={t('Amount (LKR)')} className="px-5 py-4">{formatLkr(Number(advance.amount))}</td>
                    <td data-label={t('Allocated (LKR)')} className="px-5 py-4">{formatLkr(allocated)}</td>
                    <td data-label={t('Remaining (LKR)')} className="px-5 py-4 font-medium">{formatLkr(Math.max(0, Number(advance.amount) - allocated))}</td>
                    <td data-label={t('Payment method')} className="px-5 py-4">{t(advance.payment_method)}{advance.bank && ` - ${advance.bank.bank_name} ****${advance.bank.last_four}`}</td>
                  </RegisterRow>
                )
              })}</tbody>
            </RegisterTable></div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          {!payrolls.length ? <p className="rounded-xl border border-(--brand-line) bg-white p-8 text-center text-sm text-gray-500">{t('No payroll has been generated yet.')}</p> : payrolls.map((run) => (
            <article key={run.id} className="overflow-hidden rounded-xl border border-(--brand-line) bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--brand-line) px-5 py-4">
                <div><h2 className="font-semibold text-gray-900">{new Intl.DateTimeFormat(language === 'si' ? 'si-LK' : 'en-LK', { month: 'long', year: 'numeric' }).format(new Date(`${run.period_start}T00:00:00`))}</h2><p className="mt-1 text-xs text-gray-500">{t('Gross')}: {formatLkr(Number(run.gross_total))} · {t('Advances')}: {formatLkr(Number(run.advances_total))} · {t('Net payable')}: {formatLkr(Number(run.net_total))} · {t('Paid')}: {formatLkr(Number(run.paid_total))}</p></div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-(--brand-brown)">{t(run.status)}</span>
              </div>
              <div className="work-directory finance-register overflow-x-auto"><RegisterTable name="payroll" className="w-full min-w-[950px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500"><RegisterTr><th className="px-5 py-3">{t('Worker')}</th><th className="px-5 py-3">{t('Paid days')}</th><th className="px-5 py-3">{t('Gross (LKR)')}</th><th className="px-5 py-3">{t('Advance deduction')}</th><th className="px-5 py-3">{t('Net payable')}</th><th className="px-5 py-3">{t('Paid')}</th><th className="px-5 py-3">{t('Status')}</th><th className="px-5 py-3 text-right">{t('Actions')}</th></RegisterTr></thead>
                <tbody className="divide-y divide-gray-100">{run.payroll_lines.map((line) => {
                  const due = Number(line.net_amount) - Number(line.paid_amount)
                  return <RegisterTr key={line.id}>
                    <td className="px-5 py-4"><p className="font-medium text-gray-900">{line.workshop_workers?.full_name ?? '—'}</p><p className="text-xs text-gray-500">{line.workshop_workers?.worker_code}</p>{line.payroll_payments.length > 0 && <details className="mt-1 text-xs text-gray-500"><summary className="cursor-pointer">{t('Payment history')} ({line.payroll_payments.length})</summary><ul className="mt-1">{line.payroll_payments.map((entry) => <li key={entry.id}>{entry.payment_date} · {t(entry.payment_method)}{entry.bank && ` - ${entry.bank.bank_name} ****${entry.bank.last_four}`} · {formatLkr(Number(entry.amount))}</li>)}</ul></details>}</td>
                    <td data-label={t('Paid days')} className="px-5 py-4">{Number(line.paid_days).toFixed(1)}</td><td data-label={t('Gross (LKR)')} className="px-5 py-4">{formatLkr(Number(line.gross_amount))}</td><td data-label={t('Advance deduction')} className="px-5 py-4">{formatLkr(Number(line.advance_amount))}</td><td data-label={t('Net payable')} className="px-5 py-4 font-medium">{formatLkr(Number(line.net_amount))}</td><td data-label={t('Paid')} className="px-5 py-4">{formatLkr(Number(line.paid_amount))}</td><td data-label={t('Status')} className="px-5 py-4">{t(line.payment_status)}</td>
                    <td data-actions className="px-5 py-4 text-right">{userRole === 'admin' && due > 0 && <button type="button" onClick={() => {
                      setPaymentForm({ ...blankPayment, amount: due.toFixed(2), payment_date: today() })
                      setPaymentLine(line)
                    }} className="text-xs font-medium text-(--brand-brown) hover:underline">{t('Record payment')}</button>}</td>
                  </RegisterTr>
                })}</tbody>
              </RegisterTable></div>
            </article>
          ))}
        </section>
      )}

      {workerFormOpen && (
        <Modal title={editingWorker ? t('Edit worker') : t('Add worker')} onClose={() => setWorkerFormOpen(false)}>
          {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
          <form onSubmit={saveWorker} className="space-y-4">
            <label className="block"><span className={labelClass}>{t('Worker name *')}</span><input required minLength={2} maxLength={150} value={workerForm.full_name} onChange={(event) => setWorkerForm({ ...workerForm, full_name: event.target.value })} className={inputClass} /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>{t('Phone')}</span><input maxLength={30} value={workerForm.phone} onChange={(event) => setWorkerForm({ ...workerForm, phone: event.target.value })} className={inputClass} /></label>
              <label><span className={labelClass}>{t('Daily wage (LKR) *')}</span><input required type="number" min="0.01" step="0.01" readOnly={!!editingWorker && userRole !== 'admin'} value={workerForm.daily_rate} onChange={(event) => setWorkerForm({ ...workerForm, daily_rate: event.target.value })} className={inputClass} /></label>
            </div>
            <label className="block"><span className={labelClass}>{t('Notes')}</span><textarea rows={2} maxLength={2000} value={workerForm.notes} onChange={(event) => setWorkerForm({ ...workerForm, notes: event.target.value })} className={inputClass} /></label>
            {editingWorker && <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={workerForm.is_active} onChange={(event) => setWorkerForm({ ...workerForm, is_active: event.target.checked })} />{t('Worker is active')}</label>}
            <FormActions saving={saving} onCancel={() => setWorkerFormOpen(false)} submitLabel={editingWorker ? 'Save changes' : 'Add worker'} />
          </form>
        </Modal>
      )}

      {attendanceFormOpen && (
        <Modal title={t(editingAttendance ? 'Edit attendance' : 'Record attendance')} onClose={() => {
          setAttendanceFormOpen(false)
          setEditingAttendance(null)
        }}>
          {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
          <form onSubmit={saveAttendance} className="space-y-4">
            <label className="block"><span className={labelClass}>{t('Worker *')}</span><select required disabled={!!editingAttendance} value={attendanceForm.worker_id} onChange={(event) => setAttendanceForm({ ...attendanceForm, worker_id: event.target.value })} className={inputClass}><option value="">{t('Select worker')}</option>{workers.filter((worker) => worker.is_active || worker.id === editingAttendance?.worker_id).map((worker) => <option key={worker.id} value={worker.id}>{worker.worker_code} — {worker.full_name}</option>)}</select></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>{t('Work date *')}</span><input required disabled={!!editingAttendance} type="date" max={today()} value={attendanceForm.work_date} onChange={(event) => setAttendanceForm({ ...attendanceForm, work_date: event.target.value })} className={inputClass} /></label>
              <label><span className={labelClass}>{t('Paid days *')}</span><select value={attendanceForm.paid_days} onChange={(event) => setAttendanceForm({ ...attendanceForm, paid_days: event.target.value as AttendanceForm['paid_days'] })} className={inputClass}><option value="1">{t('Full day')}</option><option value="0.5">{t('Half day')}</option></select></label>
            </div>
            {existingDay ? <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm">
              {si ? 'මේ දිනයට පැමිණීම සටහන් කර ඇත.' : 'Attendance already recorded for this date.'}
              <button type="button" className="ml-2 font-semibold underline" onClick={()=>openAttendanceForm(existingDay)}>{t('Edit')}</button>
            </div> : <>
            <div className="rounded-lg bg-(--brand-soft) p-3 text-sm">
              {dayRate != null && <strong className="mb-1 block">{t('Earned (LKR)')} · {formatLkr(Number(dayRate)*Number(attendanceForm.paid_days))}</strong>}
              {si ? 'එකම දවසේ වැඩ කිහිපයක් කළත් පැමිණීම එක් වරක් සටහන් කරන්න. හදිසි වැඩ සටහන්වල ලියන්න.' : 'Record attendance once per day. List multiple jobs or walk-in repairs in Notes.'}
            </div>
            <label className="block"><span className={labelClass}>{si?'වැටුප එක් වැඩකට වෙන් කරන්න (අවශ්‍ය නම්)':'Charge this wage to one job (optional)'}</span>
            <select value={attendanceForm.job_id} onChange={event=>setAttendanceForm({...attendanceForm,job_id:event.target.value})} className={inputClass}>
              <option value="">{si?'සාමාන්‍ය වැඩ / වැඩ කිහිපයක්':'General / mixed work'}</option>
              {editingAttendance?.job_id && !jobs.some(j=>j.id===editingAttendance.job_id && j.status!=='CANCELLED') && <option value={editingAttendance.job_id}>{editingAttendance.jobs?.job_code ?? editingAttendance.job_id}</option>}
              {jobs.filter(job=>job.status!=='CANCELLED').map(job=><option key={job.id} value={job.id}>{job.job_code} — {job.title}</option>)}
            </select></label>
            {jobsUnavailable && <p className="text-sm text-amber-800">{si?'වැඩ ලැයිස්තුව ලබාගත නොහැක. පැමිණීම සටහන් කළ හැක.':'Job list unavailable. You can still record attendance.'}</p>}
            {!attendanceForm.job_id && <p className="text-xs text-gray-600">{si?'වැටුප පඩි ලේඛනයට ඇතුළත් වේ. තනි වැඩක වියදමට එකතු නොවේ.':'Included in payroll. No individual job will be charged.'}</p>}
            <label className="block"><span className={labelClass}>{t('Notes')}</span><textarea rows={2} placeholder={si?"උදේ ගේට්ටුව, සවස රාක්කය සහ හදිසි පෑස්සුමක්":"Morning gate, afternoon rack and a walk-in weld"} maxLength={1000} value={attendanceForm.notes} onChange={(event) => setAttendanceForm({ ...attendanceForm, notes: event.target.value })} className={inputClass} /></label>
            <FormActions saving={saving} onCancel={() => setAttendanceFormOpen(false)} submitLabel="Save attendance" /></>}
          </form>
        </Modal>
      )}

      {advanceFormOpen && (
        <Modal title={t('Record advance')} onClose={() => setAdvanceFormOpen(false)}>
          {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
          <form onSubmit={saveAdvance} className="space-y-4">
            <label className="block"><span className={labelClass}>{t('Worker *')}</span><select required value={advanceForm.worker_id} onChange={(event) => setAdvanceForm({ ...advanceForm, worker_id: event.target.value })} className={inputClass}><option value="">{t('Select worker')}</option>{workers.map((worker) => <option key={worker.id} value={worker.id}>{worker.worker_code} — {worker.full_name}</option>)}</select></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>{t('Amount (LKR) *')}</span><input required type="number" min="0.01" step="0.01" value={advanceForm.amount} onChange={(event) => setAdvanceForm({ ...advanceForm, amount: event.target.value })} className={inputClass} /></label>
              <label><span className={labelClass}>{t('Advance date *')}</span><input required type="date" max={today()} value={advanceForm.advance_date} onChange={(event) => setAdvanceForm({ ...advanceForm, advance_date: event.target.value })} className={inputClass} /></label>
              <PaymentFields value={advanceForm} change={details => setAdvanceForm({ ...advanceForm, ...details })} />
              <label><span className={labelClass}>{t('Reference number')}</span><input maxLength={100} value={advanceForm.reference_number} onChange={(event) => setAdvanceForm({ ...advanceForm, reference_number: event.target.value })} className={inputClass} /></label>
            </div>
            <label className="block"><span className={labelClass}>{t('Notes')}</span><textarea rows={2} maxLength={1000} value={advanceForm.notes} onChange={(event) => setAdvanceForm({ ...advanceForm, notes: event.target.value })} className={inputClass} /></label>
            <p className="text-xs text-gray-500">{t('Advances are deducted from the next generated payroll, oldest first.')}</p>
            <FormActions saving={saving} onCancel={() => setAdvanceFormOpen(false)} submitLabel="Save advance" />
          </form>
        </Modal>
      )}

      {paymentLine && (
        <Modal title={t('Record payroll payment')} onClose={() => setPaymentLine(null)}>
          {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
          <form onSubmit={recordPayment} className="space-y-4">
            <p className="text-sm text-gray-600">{paymentLine.workshop_workers?.full_name} · {t('Outstanding')}: {formatLkr(Number(paymentLine.net_amount) - Number(paymentLine.paid_amount))}</p>
            <label className="block"><span className={labelClass}>{t('Amount (LKR) *')}</span><input required type="number" min="0.01" max={Number(paymentLine.net_amount) - Number(paymentLine.paid_amount)} step="0.01" value={paymentForm.amount} onChange={(event) => setPaymentForm({ ...paymentForm, amount: event.target.value })} className={inputClass} /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>{t('Payment date *')}</span><input required type="date" max={today()} value={paymentForm.payment_date} onChange={(event) => setPaymentForm({ ...paymentForm, payment_date: event.target.value })} className={inputClass} /></label>
              <PaymentFields value={paymentForm} change={details => setPaymentForm({ ...paymentForm, ...details })} />
              <label><span className={labelClass}>{t('Reference number')}</span><input maxLength={100} value={paymentForm.reference_number} onChange={(event) => setPaymentForm({ ...paymentForm, reference_number: event.target.value })} className={inputClass} /></label>
            </div>
            <label className="block"><span className={labelClass}>{t('Notes')}</span><textarea rows={2} maxLength={1000} value={paymentForm.notes} onChange={(event) => setPaymentForm({ ...paymentForm, notes: event.target.value })} className={inputClass} /></label>
            <FormActions saving={saving} onCancel={() => setPaymentLine(null)} submitLabel="Record payment" />
          </form>
        </Modal>
      )}
    </div>
  )
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useLanguage()
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
      <div className="my-8 w-full max-w-xl rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="font-bold text-gray-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="text-2xl text-gray-400">×</button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  )
}

function FormActions({ saving, onCancel, submitLabel }: { saving: boolean; onCancel: () => void; submitLabel: string }) {
  const { t } = useLanguage()
  return (
    <div className="flex justify-end gap-3 border-t pt-4">
      <button type="button" onClick={onCancel} disabled={saving} className="rounded-lg border border-(--brand-line) px-4 py-2.5 text-sm">{t('Cancel')}</button>
      <button type="submit" disabled={saving} className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? t('Saving...') : t(submitLabel)}</button>
    </div>
  )
}
