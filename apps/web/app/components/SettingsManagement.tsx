'use client'

import WorkshopPreferences from './WorkshopPreferences'
import { useState, type FormEvent } from 'react'
import {
  BadgeCheck,
  Check,
  Eye,
  EyeOff,
  Languages,
  LockKeyhole,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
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

  const [revision, resetFields] = useState(0)
  const [languageError, setLanguageError] = useState('')
  const [savedLanguage, setSavedLanguage] = useState('')
  const mismatch = confirmPassword.length > 0 && confirmPassword !== newPassword
  const unchanged = newPassword.length > 0 && currentPassword === newPassword

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mismatch || unchanged || savingPassword) return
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
      resetFields((n) => n + 1)
      setSuccess('Password changed successfully!')
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : 'Unable to change password.')
    } finally {
      setSavingPassword(false)
    }
  }

  async function changeLanguage(nextLanguage: string) {
    if (nextLanguage !== 'si' && nextLanguage !== 'en') return
    if (nextLanguage === language || savingLanguage) return
    setSavingLanguage(true)
    setLanguageError('')
    setSavedLanguage('')
    try {
      await setLanguage(nextLanguage)
      setSavedLanguage(nextLanguage)
    } catch (languageError) {
      setLanguageError(
        languageError instanceof Error
          ? languageError.message
          : 'Unable to save language preference.',
      )
    } finally {
      setSavingLanguage(false)
    }
  }

  const initials = (user.full_name?.trim() || user.username)
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
  const card = 'min-w-0 rounded-2xl border border-(--brand-line) bg-white p-5 shadow-sm sm:p-6'
  const heading = 'flex items-center gap-3 text-lg font-semibold text-(--brand-charcoal)'
  const icon = 'rounded-xl bg-(--brand-sand) p-2.5 text-(--brand-brown)'
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold">{t('Settings')}</h1>
        <p className="mt-1 text-sm text-stone-600">
          {t('Manage your account, security and language preferences.')}
        </p>
      </header>
      {user.role === 'admin' && <WorkshopPreferences />}
      <div className="grid items-start gap-5 xl:grid-cols-[2fr_3fr]">
        <div className="min-w-0 space-y-5">
          <section className={card}>
            <h2 className={heading}>
              <span className={icon}>
                <UserRound size={20} />
              </span>
              {t('Account details')}
            </h2>
            <div className="mt-5 flex items-center gap-4">
              <span
                aria-hidden
                className="grid size-14 shrink-0 place-items-center rounded-full bg-(--brand-brown) text-lg font-semibold text-white"
              >
                {initials}
              </span>
              <div className="min-w-0 wrap-anywhere">
                <p className="font-semibold">
                  <span className="sr-only">{t('Full name')} </span>
                  {user.full_name || user.username}
                </p>
                <p className="text-sm text-stone-600">
                  <span className="sr-only">{t('Username')} </span>@{user.username}
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-(--brand-sand) pt-4 text-sm">
              <span className="text-stone-600">{t('Role')}</span>
              <span className="flex items-center gap-2 rounded-full bg-(--brand-sand) px-3 py-1 font-semibold text-(--brand-brown-dark) capitalize">
                <BadgeCheck size={16} />
                {t(user.role)}
              </span>
            </div>
          </section>
          <section className={card}>
            <h2 className={heading}>
              <span className={icon}>
                <Languages size={20} />
              </span>
              {t('Language preference')}
            </h2>
            <p className="my-4 text-sm text-stone-600">
              {t('Choose the language used across the management system.')}
            </p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('Language')}>
              {(['en', 'si'] as const).map((code) => (
                <button
                  key={code}
                  lang={code}
                  type="button"
                  aria-pressed={language === code}
                  disabled={savingLanguage}
                  onClick={() => void changeLanguage(code)}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-(--brand-line) text-sm font-semibold hover:border-(--brand-brown) aria-pressed:bg-(--brand-brown) aria-pressed:text-white disabled:opacity-60"
                >
                  {code === language && <Check size={16} />}
                  {code === 'en' ? 'English' : 'සිංහල'}
                </button>
              ))}
            </div>
            {languageError && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {t(languageError)}
              </p>
            )}
            {(savingLanguage || savedLanguage === language) && (
              <p role="status" className="mt-3 text-sm text-green-800">
                {t(savingLanguage ? 'Saving...' : 'Language preference saved.')}
              </p>
            )}
          </section>
        </div>
        <section className={card}>
          <h2 className={heading}>
            <span className={icon}>
              <ShieldCheck size={20} />
            </span>
            {t('Change password')}
          </h2>
          <p className="mt-4 text-sm text-stone-600">
            {t('Use at least 8 characters. Your current password is required.')}
          </p>
          <form
            className="mt-5 space-y-5"
            onSubmit={changePassword}
            onInput={() => {
              setError('')
              setSuccess('')
            }}
          >
            <input type="hidden" name="username" autoComplete="username" value={user.username} />
            <fieldset key={revision} disabled={savingPassword} className="min-w-0 space-y-4">
              <SecretField
                id="current-password"
                label={t('Current password')}
                value={currentPassword}
                update={setCurrentPassword}
              />
              <SecretField
                id="new-password"
                label={t('New password')}
                value={newPassword}
                update={setNewPassword}
                invalid={unchanged}
              />
              {unchanged && (
                <p role="alert" className="text-sm text-red-700">
                  {t('New password must be different from current password.')}
                </p>
              )}
              <SecretField
                id="confirm-password"
                label={t('Confirm new password')}
                value={confirmPassword}
                update={setConfirmPassword}
                invalid={mismatch}
              />
              {confirmPassword && (
                <p
                  role="status"
                  className={mismatch ? 'text-sm text-red-700' : 'text-sm text-green-800'}
                >
                  {mismatch
                    ? t('New passwords do not match.')
                    : language === 'si'
                      ? 'මුරපද ගැළපේ'
                      : 'Passwords match'}
                </p>
              )}
            </fieldset>
            {error && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {t(error)}
              </p>
            )}
            {success && (
              <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
                {t(success)}
              </p>
            )}
            <button
              type="submit"
              disabled={savingPassword || mismatch || unchanged}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-(--brand-brown) px-5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50 sm:ml-auto sm:w-auto"
            >
              <LockKeyhole size={16} />
              {t(savingPassword ? 'Saving...' : 'Update password')}
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}
function SecretField({
  id,
  label,
  value,
  update,
  invalid = false,
}: {
  id: string
  label: string
  value: string
  update: (value: string) => void
  invalid?: boolean
}) {
  const [visible, show] = useState(false)
  const { language } = useLanguage()
  const revealed = visible && Boolean(value)
  const action = language === 'si' ? (revealed ? 'සඟවන්න' : 'පෙන්වන්න') : revealed ? 'Hide' : 'Show'
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          required
          type={revealed ? 'text' : 'password'}
          autoComplete={id === 'current-password' ? id : 'new-password'}
          minLength={id === 'current-password' ? undefined : 8}
          maxLength={128}
          value={value}
          onChange={(event) => {
            update(event.target.value)
            if (!event.target.value) show(false)
          }}
          aria-invalid={invalid}
          className="min-h-11 w-full rounded-lg border border-(--brand-line) pl-3 pr-12 text-base outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-(--brand-sand) aria-invalid:border-red-600"
        />
        <button
          type="button"
          disabled={!value}
          onClick={() => show(!visible)}
          aria-label={action + ' ' + label}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-stone-600 hover:bg-(--brand-sand) disabled:opacity-50"
        >
          {revealed ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  )
}
