'use client'

import { useState } from 'react'
import { useLanguage } from '../i18n/language'

export default function JobText({ description, notes, preview = false }: {
  description?: string | null
  notes?: string | null
  preview?: boolean
}) {
  const { t, language } = useLanguage()
  const [expanded, setExpanded] = useState(false)
  const fields = [
    { label: t('Description'), text: description?.trim() },
    { label: t('Notes'), text: notes?.trim() },
  ]
  if (!fields.some(field => field.text)) return null
  const long = preview && fields.some(({ text }) => text && Array.from(text).length > 150)
  return (
    <div className="space-y-2 border-l-2 border-(--brand-line) pl-3 text-sm">
      {fields.map(({ label, text }) => {
        if (!text) return null
        const chars = Array.from(text)
        return (
          <div key={label}>
            <p className="mb-0.5 text-xs font-semibold text-(--brand-brown)">{label}</p>
            <p className="whitespace-pre-wrap wrap-anywhere text-stone-700">
              {preview && !expanded && chars.length > 150 ? chars.slice(0, 150).join('') + '…' : text}
            </p>
          </div>
        )
      })}
      {long && (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
          className="py-1 text-sm font-semibold text-(--brand-brown) hover:underline">
          {language === 'si' ? (expanded ? 'හකුළන්න' : 'සම්පූර්ණ විස්තර බලන්න') : (expanded ? 'Show less' : 'Show more')}
        </button>
      )}
    </div>
  )
}
