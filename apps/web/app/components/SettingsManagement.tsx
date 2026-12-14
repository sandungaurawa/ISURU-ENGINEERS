'use client'

import { useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/language'

type SettingsUser = {
  full_name: string | null
  username: string
  role: string
}

export default function SettingsManagement({ user }: { user: SettingsUser }) {
  const { language, setLanguage, t } = useLanguage()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)
  const [savingLanguage, setSavingLanguage] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSavingPassword(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to change password.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSuccess(t('Password changed successfully!'))
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : 'Unable to change password.')
    } finally {
      setSavingPassword(false)
    }
  }

  async function changeLanguage(nextLanguage: string) {
    if (nextLanguage !== 'si' && nextLanguage !== 'en') return
    setSavingLanguage(true)
    setError('')
    setSuccess('')
    try {
      await setLanguage(nextLanguage)
      setSuccess(t('Language preference saved.'))
    } catch (languageError) {
      setError(languageError instanceof Error ? languageError.message : 'Unable to save language preference.')
    } finally {
      setSavingLanguage(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">{t('Settings')}</h1>
        <p className="mt-1 text-sm text-gray-500">{t('Manage your account, security and language preferences.')}</p>
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
      {success && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{success}</p>}

      <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 className="font-semibold text-gray-900">{t('Account details')}</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          <div><dt className="text-xs font-medium uppercase text-gray-500">{t('Full name')}</dt><dd className="mt-1 text-sm text-gray-900">{user.full_name || '—'}</dd></div>
          <div><dt className="text-xs font-medium uppercase text-gray-500">{t('Username')}</dt><dd className="mt-1 text-sm text-gray-900">{user.username}</dd></div>
          <div><dt className="text-xs font-medium uppercase text-gray-500">{t('Role')}</dt><dd className="mt-1 text-sm text-gray-900">{t(user.role)}</dd></div>
        </dl>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="max-w-2xl">
          <h2 className="font-semibold text-gray-900">{t('Language preference')}</h2>
          <p className="mt-1 text-sm text-gray-500">{t('Choose the language used across the management system.')}</p>
          <label className="mt-4 block max-w-xs">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">{t('Language')}</span>
            <select
              value={language}
              disabled={savingLanguage}
              onChange={(event) => void changeLanguage(event.target.value)}
              className={inputClass}
            >
              <option value="si">සිංහල</option>
              <option value="en">English</option>
            </select>
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="max-w-2xl">
          <h2 className="font-semibold text-gray-900">{t('Change password')}</h2>
          <p className="mt-1 text-sm text-gray-500">{t('Use at least 8 characters. Your current password is required.')}</p>
          <form onSubmit={changePassword} className="mt-5 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">{t('Current password')}</span>
              <input required type="password" autoComplete="current-password" maxLength={128} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className={inputClass} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                <span className="mb-1.5 block text-sm font-medium text-gray-700">{t('New password')}</span>
                <input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={inputClass} />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium text-gray-700">{t('Confirm new password')}</span>
                <input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={inputClass} />
              </label>
            </div>
            <button type="submit" disabled={savingPassword} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {savingPassword ? t('Saving...') : t('Update password')}
            </button>
          </form>
        </div>
      </section>
    </div>
  )
}
