import { useState } from 'react'

export type CustomerChoice = {
  mode: 'existing' | 'new' | 'walk'
  id: string
  name: string
  phone: string
  address: string
}
export const emptyChoice: CustomerChoice = {
  mode: 'existing',
  id: '',
  name: '',
  phone: '',
  address: '',
}
export type CustomerOption = {
  id: string
  name: string
  business_name?: string | null
  customer_code?: string | null
  phone?: string | null
}
export default function QuotationCustomer({
  value,
  change,
  customers,
  added,
  allowWalk = true,
  locked = false,
  si,
  busy,
  setBusy,
}: {
  value: CustomerChoice
  change: (v: CustomerChoice) => void
  customers: CustomerOption[]
  added: (customer: CustomerOption) => void
  allowWalk?: boolean
  locked?: boolean
  si: boolean
  busy: boolean
  setBusy: (busy: boolean) => void
}) {
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const input =
    'block w-full min-w-0 mt-1 rounded-lg border border-(--brand-line) bg-white p-2.5 text-sm'
  const walk = value.mode === 'walk'
  async function register() {
    if (value.name.trim().length < 2) {
      setError('Enter a customer name with at least two characters.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: value.name.trim(),
          phone: value.phone,
          address: value.address,
          customer_type: 'individual',
        }),
      })
      const result = await response.json()
      if (!response.ok || !result.customer)
        throw Error(result.error || 'Unable to register customer.')
      added(result.customer)
      setSearch('')
      change({ ...emptyChoice, id: result.customer.id })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Registration failed.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset
      disabled={busy}
      className="min-w-0 space-y-3 rounded-xl border border-(--brand-line) p-3 sm:col-span-2"
    >
      <legend className="px-1 text-sm font-semibold">{si ? 'පාරිභෝගිකයා' : 'Customer'}</legend>
      {!locked && (
        <div className="flex flex-wrap gap-1">
          {(['existing', 'new', 'walk'] as const)
            .filter((mode) => allowWalk || mode !== 'walk')
            .map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={mode === value.mode}
                className="rounded-lg px-3 py-2 text-sm font-medium aria-pressed:bg-(--brand-brown) aria-pressed:text-white"
                onClick={() => {
                  setSearch('')
                  setError('')
                  change({ ...value, mode })
                }}
              >
                {mode === 'existing'
                  ? si
                    ? 'ලියාපදිංචි'
                    : 'Existing customer'
                  : mode === 'new'
                    ? si
                      ? 'නව පාරිභෝගිකයා'
                      : 'New customer'
                    : 'Quick Quote'}
              </button>
            ))}
        </div>
      )}
      {value.mode === 'existing' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {!locked && (
            <input
              type="search"
              className={input}
              placeholder={si ? 'නම, කේතය හෝ දුරකථන අංකය' : 'Search name, code or phone'}
              aria-label="Search customers"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                change({ ...value, id: '' })
              }}
            />
          )}
          <select
            required
            disabled={locked}
            aria-label="Customer"
            className={input}
            value={value.id}
            onChange={(e) => change({ ...value, id: e.target.value })}
          >
            <option value="">{si ? 'තෝරන්න' : 'Select customer'}</option>
            {customers
              .filter((c) =>
                [c.name, c.business_name, c.customer_code, c.phone]
                  .join(' ')
                  .toLowerCase()
                  .includes(search.trim().toLowerCase()),
              )
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {[c.business_name || c.name, c.customer_code, c.phone]
                    .filter(Boolean)
                    .join(' · ')}
                </option>
              ))}
          </select>
        </div>
      ) : (
        <>
          <p className="text-xs text-stone-600">
            {walk
              ? si
                ? 'ලියාපදිංචිය අවශ්‍ය නැහැ. නම සහ දුරකථන අංකය හිස්ව තැබිය හැක.'
                : 'Create a quotation without registering a customer. Name and phone are optional.'
              : si
                ? 'ලියාපදිංචි කළ විට පාරිභෝගික ලැයිස්තුවට එකතු වේ.'
                : 'Register an individual in the directory now, even if you cancel this form later.'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['name', 'phone', 'address'] as const)
              .filter((k) => !walk || k !== 'address')
              .map((k) => (
                <label className="text-sm" key={k}>
                  {k === 'name'
                    ? si
                      ? 'නම'
                      : 'Customer name'
                    : k === 'phone'
                      ? si
                        ? 'දුරකථන අංකය'
                        : 'Phone'
                      : si
                        ? 'ලිපිනය'
                        : 'Address'}
                  {!walk && k === 'name' ? ' *' : ''}
                  <input
                    className={input}
                    type={k === 'phone' ? 'tel' : 'text'}
                    maxLength={k === 'name' ? 150 : k === 'phone' ? 50 : 1000}
                    value={value[k]}
                    onChange={(e) => change({ ...value, [k]: e.target.value })}
                  />
                </label>
              ))}
          </div>
          {!walk && (
            <button
              type="button"
              onClick={register}
              className="rounded-lg bg-(--brand-brown) px-4 py-2 text-sm text-white"
            >
              {si ? 'ලියාපදිංචි කර තෝරන්න' : 'Register & select'}
            </button>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
        </>
      )}
    </fieldset>
  )
}
