'use client'

import { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

type PasswordFieldProps = {
  id?: string
  name?: string
  label: string
  value?: string
  onChange?: (value: string) => void
  required?: boolean
  minLength?: number
  maxLength?: number
  autoComplete?: string
  placeholder?: string
  disabled?: boolean
  className?: string
  labelClassName?: string
  inputClassName?: string
}

export default function PasswordField({
  id,
  name,
  label,
  value,
  onChange,
  required = false,
  minLength,
  maxLength = 128,
  autoComplete = 'current-password',
  placeholder,
  disabled = false,
  className,
  labelClassName,
  inputClassName,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)
  const [uncontrolledValue, setUncontrolledValue] = useState('')
  const fieldId = id ?? name ?? label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const hasValue = value !== undefined ? value.length > 0 : uncontrolledValue.length > 0

  useEffect(() => {
    if (!hasValue) setVisible(false)
  }, [hasValue])

  return (
    <div className={className}>
      <label htmlFor={fieldId} className={labelClassName ?? 'mb-2 block text-sm font-medium text-gray-700'}>
        {label}
      </label>
      <div className="relative">
        <input
          id={fieldId}
          name={name}
          type={visible ? 'text' : 'password'}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          autoComplete={autoComplete}
          placeholder={placeholder}
          disabled={disabled}
          {...(value !== undefined ? { value } : {})}
          onChange={(event) => {
            setUncontrolledValue(event.target.value)
            onChange?.(event.target.value)
            if (!event.target.value) setVisible(false)
          }}
          className={inputClassName ?? 'min-h-11 w-full rounded-lg border border-(--brand-line) px-3 pr-12 outline-none focus:border-(--brand-brown)'}
        />
        <button
          type="button"
          disabled={disabled || !hasValue}
          onClick={() => setVisible((current) => !current)}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label}`}
          title={`${visible ? 'Hide' : 'Show'} ${label}`}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-stone-600 transition-colors hover:bg-(--brand-sand) hover:text-(--brand-brown) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-brown) disabled:cursor-not-allowed disabled:opacity-45"
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  )
}
