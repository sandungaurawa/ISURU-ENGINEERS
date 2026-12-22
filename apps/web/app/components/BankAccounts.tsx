'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import PrintLetterhead from './PrintLetterhead'
import { Landmark } from 'lucide-react'
import { useLanguage } from '../i18n/language'

export type BankSummary = { bank_name: string; last_four: string }
export type Bank = BankSummary & {
  id: string
  branch: string
  account_holder: string
  account_number?: string
  is_active: boolean
}
export type PaymentDetails = {
  payment_method: 'CASH' | 'BANK_TRANSFER'
  bank_account_id?: string
}

const input = 'mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900'
const fields = [
  ['bank_name', 'Bank name', 100],
  ['branch', 'Branch', 100],
  ['account_holder', 'Account holder', 150],
  ['account_number', 'Account number', 34],
] as const

function useAccounts(manage: boolean) {
  const [accounts, setAccounts] = useState<Bank[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    fetch('/api/bank-accounts' + (manage ? '?manage=1' : ''), { signal })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error)
        if (!signal.aborted) setAccounts(result.accounts)
      })
      .catch(err => { if (!signal.aborted) setError(err.message || 'Cannot load bank accounts.') })
      .finally(() => { if (!signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [manage, version])
  function reload() {
    setError('')
    setLoading(true)
    setVersion(value => value + 1)
  }
  return { accounts, loading, error, reload }
}

function AccountSelect({ value, change }: { value: string; change: (id: string) => void }) {
  const { t } = useLanguage()
  const { accounts, loading, error, reload } = useAccounts(false)
  return (
    <div className="sm:col-span-2">
      <label className="block text-sm font-medium">
        {t('Bank account')} *
        <select required className={input} value={value} onChange={event => change(event.target.value)}>
          <option value="">{t(loading ? 'Loading...' : 'Select bank account')}</option>
          {accounts.map(a => <option key={a.id} value={a.id}>
            {a.bank_name} · {a.branch} · {a.account_holder} · •••• {a.last_four}
          </option>)}
        </select>
      </label>
      {!loading && !accounts.length && <p role="alert" className="mt-2 text-sm text-red-700">
        {t(error || 'Ask an admin to add an active account in Bank Accounts.')}
        <button type="button" onClick={reload} className="ml-2 underline">{t('Refresh')}</button>
      </p>}
    </div>
  )
}

export function PaymentFields({ value, change }: {
  value: PaymentDetails
  change: (details: PaymentDetails) => void
}) {
  const { t } = useLanguage()
  return <>
    <label className="block text-sm font-medium">
      {t('Payment method *')}
      <select className={input} value={value.payment_method} onChange={event =>
        change({ payment_method: event.target.value === 'CASH' ? 'CASH' : 'BANK_TRANSFER', bank_account_id: '' })}>
        <option value="CASH">{t('Cash')}</option>
        <option value="BANK_TRANSFER">{t('Bank Transfer')}</option>
      </select>
    </label>
    {value.payment_method === 'BANK_TRANSFER' &&
      <AccountSelect value={value.bank_account_id || ''} change={id => change({ payment_method: 'BANK_TRANSFER', bank_account_id: id })} />}
  </>
}

export function BankAccountsButton({ admin, onClose }: { admin: boolean; onClose?: () => void }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open) dialog.current?.showModal()
  }, [open])
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}
      className="inline-flex items-center gap-2 rounded-lg border border-(--brand-line) bg-white px-4 py-2.5 text-sm font-semibold text-(--brand-brown) hover:bg-(--brand-sand)">
      <Landmark size={16} />{t('Bank Accounts')}
    </button>
    {open && createPortal(
      <dialog ref={dialog} aria-label={t('Bank Accounts')} onCancel={event => event.stopPropagation()} onClose={event => {
        event.stopPropagation()
        setOpen(false)
        onClose?.()
      }} className="m-auto max-h-[90dvh] w-[94vw] max-w-3xl overflow-y-auto overscroll-contain rounded-2xl bg-(--background) p-4 text-(--foreground) shadow-xl backdrop:bg-black/50 sm:p-6">
        <div className="mb-3 flex justify-end">
          <button type="button" onClick={() => dialog.current?.close()}
            className="rounded-lg border border-(--brand-line) bg-white px-4 py-2 text-sm">{t('Close')}</button>
        </div>
        <BankAccounts admin={admin} />
      </dialog>, document.body
    )}
  </>
}

export function TransferDetails({ bank, reference }: { bank: Bank; reference?: string }) {
  const { t } = useLanguage()
  return (
    <section className="mt-5 break-inside-avoid border-y border-[#b99469] py-3 text-sm">
      <h3 className="mb-2 font-bold text-(--brand-brown)">{t('Bank transfer details')}</h3>
      <dl className="grid grid-cols-2 gap-x-5 gap-y-2">
        {fields.map(([name, label]) => <div key={name} className="min-w-0">
          <dt className="text-xs text-gray-600">{t(label)}</dt>
          <dd className="break-words font-semibold tabular-nums">{bank[name]}</dd>
        </div>)}
      </dl>
      {reference && <p className="mt-2">{t('Use this transfer reference')} <strong>{reference}</strong></p>}
    </section>
  )
}

export function PrintOptions({ reference, close, print, actionLabel }: {
  actionLabel?: string
  reference: string
  close: () => void
  print: (bank: Bank | null) => void
}) {
  const { t } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const { accounts, loading, error, reload } = useAccounts(true)
  const [selected, setSelected] = useState('')
  const active = accounts.filter(a => a.is_active && a.account_number)
  const bank = active.find(a => a.id === selected)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog ref={dialog} onCancel={close} aria-labelledby="print-title"
      className="m-auto max-h-[90dvh] w-[92vw] max-w-lg rounded-xl bg-white p-6 shadow-xl backdrop:bg-black/50">
      <h2 id="print-title" className="text-lg font-bold">{actionLabel ?? t('Print')} · {reference}</h2>
      <label className="mt-4 block text-sm font-medium">
        {t('Receiving bank account')}
        <select className={input} value={selected} onChange={event => setSelected(event.target.value)}>
          <option value="">{actionLabel ? 'Without bank details' : t('Print without bank details')}</option>
          {active.map(a => <option key={a.id} value={a.id}>
            {a.bank_name} · {a.branch} · •••• {a.last_four}
          </option>)}
        </select>
      </label>
      {loading && <p className="mt-2 text-sm">{t('Loading...')}</p>}
      {!loading && !active.length && <p className="mt-2 text-sm">
        {t(error || 'No active accounts. Add one in Bank Accounts.')}
        <span className="mt-3 flex items-center gap-4">
          <BankAccountsButton admin onClose={reload} />
          <button onClick={reload} className="underline">{t('Refresh')}</button>
        </span>
      </p>}
      {bank && <TransferDetails bank={bank} reference={reference} />}
      <div className="mt-5 flex justify-end gap-5 text-sm">
        <button onClick={close}>{t('Cancel')}</button>
        <button onClick={() => print(bank ?? null)} className="rounded-lg bg-(--brand-brown) px-5 py-2 text-white">
          {actionLabel ?? t('Print')}
        </button>
      </div>
    </dialog>
  )
}

export default function BankAccounts({ admin }: { admin: boolean }) {
  const { t } = useLanguage()
  const { accounts, loading, error, reload } = useAccounts(admin)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [revealed, setRevealed] = useState('')
  const [printing, setPrinting] = useState<Bank | null>(null)
  useEffect(() => {
    const clear = () => setPrinting(null)
    window.addEventListener('afterprint', clear)
    return () => window.removeEventListener('afterprint', clear)
  }, [])
  async function save(event: FormEvent<HTMLFormElement> | null, account?: Bank) {
    event?.preventDefault()
    if (busy) return
    const data = event ? Object.fromEntries(new FormData(event.currentTarget)) :
      { id: account?.id, is_active: !account?.is_active }
    setBusy(true)
    setProblem('')
    try {
      const response = await fetch('/api/bank-accounts', {
        method: event ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      setOpen(false)
      setRevealed('')
      reload()
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Cannot save bank account.')
    } finally { setBusy(false) }
  }

  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{t('Bank Accounts')}</h1>
      {admin && !open && <button disabled={loading || !!error || busy} onClick={() => { setOpen(true); setProblem('') }}
        className="rounded-lg bg-(--brand-brown) px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
        + {t('Add bank account')}
      </button>}
    </div>
    {open && admin && <form onSubmit={event => save(event)} className="grid gap-4 rounded-xl bg-white p-5 shadow-sm sm:grid-cols-2">
      {fields.map(([name, title, max]) => <label key={name} className="text-sm font-medium">
        {t(title)} *
        <input required className={input} name={name} maxLength={max} autoComplete="off"
          {...(name === 'account_number' ? { inputMode: 'numeric', pattern: '[0-9]{4,34}' } : {})} />
      </label>)}
      <div className="flex justify-end gap-4 text-sm sm:col-span-2">
        <button type="button" disabled={busy} onClick={() => { setOpen(false); setProblem('') }}>{t('Cancel')}</button>
        <button disabled={busy} className="rounded-lg bg-(--brand-brown) px-5 py-2 text-white">{t(busy ? 'Saving...' : 'Save')}</button>
      </div>
    </form>}
    {(error || problem) && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">
      {t(error || problem)} {error && <button onClick={reload} className="underline">{t('Retry')}</button>}
    </p>}
    {loading ? <p>{t('Loading...')}</p> : !error && !accounts.length &&
      <p className="rounded-xl bg-white p-6">{t(admin
        ? 'Save your first bank account to print transfer details on quotations and unpaid invoices.'
        : 'No bank accounts available.')}</p>}
    <div className="grid gap-4 xl:grid-cols-2">
      {accounts.map(a => <article key={a.id} className="space-y-3 rounded-xl border border-(--brand-line) bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <Landmark className="shrink-0 text-(--brand-brown)" />
          <h2 className="flex-1 break-all font-bold">{a.bank_name}</h2>
          <span className="text-xs">{t(a.is_active ? 'Active' : 'Inactive')}</span>
        </div>
        <p className="break-words text-sm">{a.branch} · {a.account_holder}</p>
        <p className="break-all font-mono">{admin && revealed === a.id ? a.account_number : '•••• ' + a.last_four}</p>
        {admin && <div className="flex flex-wrap gap-2 border-t border-(--brand-line) pt-3 text-sm font-semibold text-(--brand-brown) [&>button]:min-h-11 [&>button]:rounded-lg [&>button]:border [&>button]:border-(--brand-line) [&>button]:px-3 [&>button:hover]:bg-(--brand-sand)">
          {a.is_active && a.account_number && <button disabled={busy || loading} onClick={() => setPrinting(a)}>{t('Print bank details')}</button>}
          <button onClick={() => setRevealed(revealed === a.id ? '' : a.id)}>{t(revealed === a.id ? 'Hide number' : 'Show number')}</button>
          <button disabled={busy || open || loading} onClick={() => void save(null, a)}>{t(a.is_active ? 'Deactivate' : 'Activate')}</button>
        </div>}
      </article>)}
    </div>
    {admin && printing && <article id="bank-print-sheet">
      <PrintLetterhead onError={() => {
        setPrinting(null)
        setProblem('Letterhead could not load. Please retry printing.')
      }} />
      <TransferDetails bank={printing} />
    </article>}
  </section>
}
