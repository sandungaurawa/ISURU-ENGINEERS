'use client'

import { useState } from 'react'
import { convertLength, scale, splitLength } from '@/lib/length'
import { useLanguage } from '../i18n/language'

type Props = {
  label: string
  value: string
  unit: string
  change: (value: string, unit: string) => void
  disabled?: boolean
  required?: boolean
  fixed?: boolean
}

export default function LengthInput({label,value,unit,change,disabled,required,fixed}:Props) {
  const { language } = useLanguage()
  const source = unit || 'inch'
  const [mode,setMode] = useState('imperial')
  const [draft,setDraft] = useState<{value:string;unit:string;feet:string;inches:string}>()
  const known = Boolean(scale(source))
  const parts = known && value ? splitLength(Number(value),source) : null
  const current = draft?.value === value && draft.unit === source ? draft : {
    feet: parts?.feet ? String(parts.feet) : '',
    inches: parts?.inches ? String(parts.inches) : '',
  }
  const input = 'w-full min-w-0 rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm text-gray-900'
  const target = fixed ? source : 'inch'
  function edit(feet:string,inches:string) {
    const total = Number(feet)*12 + Number(inches)
    const next = feet || inches ? String(convertLength(total,'inch',target)) : ''
    setDraft({value:next,unit:target,feet,inches})
    change(next,target)
  }
  const metric = known ? mode : source
  const options = fixed || !known ? [source] : ['mm','cm','m','inch','feet']
  return <fieldset disabled={disabled} className="min-w-0 space-y-1 text-sm">
    <legend className="font-medium text-gray-700">{label}</legend>
    <div className="flex flex-wrap items-end gap-2">
      {metric === 'imperial' ? <>
        <label className="min-w-20 flex-1 text-xs text-gray-600">{language==='si'?'අඩි':'Feet'}
          <input className={input} type="number" min="0" step="1" placeholder="0" value={current.feet}
            required={required && !current.inches} onChange={e=>edit(e.target.value,current.inches)}/>
        </label>
        <label className="min-w-20 flex-1 text-xs text-gray-600">{language==='si'?'අඟල්':'Inches'}
          <input className={input} type="number" min="0" max="11.999999" step="any" placeholder="0" value={current.inches}
            required={required && !current.feet} onChange={e=>edit(current.feet,e.target.value)}/>
        </label>
      </> : <input className={input+' flex-1'} aria-label={label} type="number" min="0" step="any" required={required}
        value={value && known ? String(convertLength(Number(value),source,metric)) : value}
        onChange={e=>change(e.target.value,metric)}/>}
      <select aria-label={label+' unit'} className="rounded-lg border border-gray-300 bg-white p-2 text-sm text-gray-900"
        value={metric} onChange={e=>setMode(e.target.value)}>
        {known && <option value="imperial">ft + in</option>}
        {options.map(u=><option key={u}>{u}</option>)}
      </select>
    </div>
    {metric==='imperial' && value && scale(source)!==25.4 && <p className="text-xs text-gray-500">{value} {source}</p>}
  </fieldset>
}
