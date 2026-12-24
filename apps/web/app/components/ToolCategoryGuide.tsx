'use client'
import { useState } from 'react'
import { Check } from 'lucide-react'
import { useLanguage } from '../i18n/language'

type Category = { id: string; name: string; sample_image?: string | null; description?: string | null }
const guides = [
  {
    name: 'Power Tools',
    en: 'Angle grinder, electric drill, cut-off saw',
    si: 'ග්‍රයින්ඩරය, විදුලි ඩ්‍රිල් එක, කැපුම් යන්ත්‍රය',
    match: /grinder|grind[ei]r|drill|cut[ -]?off saw|circular saw|sander|ග්‍රයින්ඩ|ඩ්‍රිල්/,
    art: (
      <>
        <path fill="#98533e" d="M12 10h31v19H30l3 16H20l-3-16h-5q-6-9 0-19Z" />
        <path fill="#475461" d="M43 13h7v13h-7zM19 43h17v7H16v-5z" />
        <path d="M50 19h12M15 16h9m-9 5h9M31 30h5v5h-4" />
        <path stroke="white" d="M35 15v8" />
      </>
    ),
  },
  {
    name: 'Welding Equipment',
    en: 'Welding machine, MIG torch, electrode holder',
    si: 'වෙල්ඩින් යන්ත්‍රය, MIG ටෝච් එක, රොඩ් හෝල්ඩරය',
    match: /weld(er|ing)|mig torch|tig torch|electrode holder|වෙල්ඩින්/,
    art: (
      <>
        <rect x="4" y="14" width="36" height="30" rx="4" fill="#98533e" />
        <path d="M12 14V8h19v6M11 44q-1 9 17 7t19-12l3-9" />
        <circle cx="14" cy="24" r="5" fill="#fff" />
        <path stroke="white" d="M25 22h8m-8 5h8M11 36h21" />
        <path strokeWidth="5" d="m49 36 5-15" />
        <path d="m54 21-6-6" />
        <path stroke="#bc7321" d="M45 10 42 5m8 4 3-6m-12 9h-5" />
      </>
    ),
  },
  {
    name: 'Hand Tools',
    en: 'Hammer, pliers, spanner, screwdriver',
    si: 'මිටිය, ප්ලයරය, ස්පැනරය, ඉස්කුරුප්පු නියන',
    match: /hammer|pliers|spanner|screwdriver|wrench|hacksaw|මිටිය/,
    art: (
      <g transform="rotate(32 32 28)">
        <rect x="27" y="15" width="9" height="38" rx="3" fill="#bf8150" />
        <path fill="#556371" d="M12 6h10v3h5V6h10q11 1 16 13l-15-3-2 5H24v-4h-3v3h-9Z" />
        <path d="M28 39h7m-7 5h7" />
      </g>
    ),
  },
  {
    name: 'Measuring & Marking Tools',
    en: 'Tape measure, steel rule, square, caliper',
    si: 'මිනුම් පටිය, වානේ රූල, ස්කුවෙයාර් එක, කැලිපරය',
    match: /tape measure|measuring|caliper|square|ruler|spirit level|මිනුම්/,
    art: (
      <>
        <path fill="#eab353" d="M5 27a17 17 0 0 1 35 0v17H14Q5 41 5 27Z" />
        <circle cx="23" cy="27" r="10" fill="#fff" />
        <path fill="#fff2cf" d="M34 36h25v8H34Z" />
        <path d="M41 36v5m6-5v3m6-3v5m6-5v11M14 10l9-4 3 3" />
      </>
    ),
  },
  {
    name: 'Safety Equipment',
    en: 'Welding helmet, goggles, gloves, hard hat',
    si: 'වෙල්ඩින් හිස්වැස්ම, ආරක්ෂක කණ්ණාඩි, අත්වැසුම්',
    match: /mask|helmet|glove|goggle|safety|hard hat|visor|හිස්වැස්ම/,
    art: (
      <>
        <path fill="#efb548" d="M8 36q1-23 24-24 22 1 24 24l5 3v5H4v-5Z" />
        <path fill="#ffd88c" d="M26 29 24 10q7-4 16 0l-2 19" />
        <path d="M8 36h48M16 29l3-10m29 10-3-10" />
      </>
    ),
  },
  {
    name: 'Lifting & Clamping Equipment',
    en: 'G-clamp, bench vice, chain block, jack',
    si: 'ක්ලැම්ප් එක, බෙන්ච් වයිස් එක, චේන් බ්ලොක් එක, ජැක් එක',
    match: /clamp|vice|vise|hoist|chain block|jack|ක්ලැම්ප්/,
    art: (
      <>
        <path fill="#98533e" d="M47 7v10H34v-3H20v21h14v-3h13v11H18Q9 43 9 33V16Q9 7 18 7Z" />
        <path d="M40 24v26m-9 0h19M33 24h14m-10 4h6" />
      </>
    ),
  },
  {
    name: 'Electrical Tools & Equipment',
    en: 'Extension cable, multimeter, voltage tester',
    si: 'එක්ස්ටෙන්ෂන් කේබලය, මල්ටිමීටරය, ටෙස්ටරය',
    match: /cable|extension|tester|multimeter|socket|adapter|කේබල්/,
    art: (
      <>
        <rect x="7" y="6" width="30" height="43" rx="4" fill="#eab353" />
        <path fill="#daece7" d="M12 12h20v9H12Z" />
        <circle cx="22" cy="33" r="7" fill="#53606b" />
        <path stroke="white" d="m22 33 3-4" />
        <path d="M30 45q21 14 21-8V26" />
        <path fill="#98533e" d="M43 16h16v8q-8 10-16 0Z" />
        <path d="M47 16V7m8 9V7" />
      </>
    ),
  },
  {
    name: 'Other Workshop Equipment',
    en: 'Workbench, ladder, trolley, workshop fan',
    si: 'වැඩ මේසය, ඉණිමඟ, ට්‍රොලිය, කර්මාන්තශාලා විදුලි පංකාව',
    match: /workbench|ladder|trolley|workshop fan|ඉණිම/,
    art: (
      <>
        <path fill="#b77750" d="M4 13h56v8H4Z" />
        <path fill="#59646c" d="M9 21h6v28H9Zm40 0h6v28h-6Z" />
        <path d="M15 40h34M30 21v11h19M37 26h5" />
      </>
    ),
  },
]
const normalize = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/\band\b/g, '&')
    .replace(/\s+/g, ' ')
const guide = (c: Category) => guides.find((g) => normalize(g.name) === normalize(c.name))

export function CategoryPicture({ category }: { category: Category }) {
  if (category.sample_image)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        alt={category.name}
        src={category.sample_image}
        className="size-20 shrink-0 rounded-xl bg-white object-contain"
      />
    )
  return (
    <svg
      aria-hidden="true"
      className="size-14 shrink-0 rounded-xl bg-[#f6f1ea] p-1"
      viewBox="0 0 64 56"
      fill="none"
      stroke="#343538"
      strokeWidth="2.2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {guide(category)?.art ?? (
        <path fill="#c5896a" d="M5 16h54v30H5ZM23 16V9h18v7M5 27h54M28 24h8v7h-8Z" />
      )}
    </svg>
  )
}

export function CategoryDescription({ category }: { category: Category }) {
  const { language } = useLanguage()
  const g = guide(category)
  return (
    <span className="block whitespace-pre-line wrap-anywhere text-xs leading-5 text-stone-600">
      {category.description || (g ? (language === 'si' ? g.si : g.en) : null)}
    </span>
  )
}

export default function ToolCategoryGuide({
  categories,
  field,
}: {
  categories: Category[]
  field: string
}) {
  const { language } = useLanguage()
  const si = language === 'si'
  const [name, setName] = useState('')
  const [chosen, choose] = useState('')
  const text = name.toLowerCase().trim()
  const best =
    guides.find((g) => g.name === 'Safety Equipment' && g.match.test(text)) ??
    guides.find((g) => g.match.test(text))
  const suggested = best && categories.find((c) => guide(c) === best)
  return (
    <div className="space-y-4 sm:col-span-2">
      <label className="block">
        {si ? 'උපකරණයේ නම' : 'Tool name'} *
        <input
          className={field}
          name="name"
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={si ? 'උදා. Angle Grinder' : 'e.g. Angle Grinder'}
        />
      </label>
      <fieldset>
        <legend className="font-semibold">{si ? 'උපකරණ වර්ගය තෝරන්න' : 'Choose a category'} *</legend>
        <p aria-live="polite" className="my-2 text-sm text-(--brand-brown)">
          {suggested
            ? (si ? 'යෝජිත වර්ගය · ' : 'Suggested category · ') + suggested.name
            : si
              ? 'ගැළපෙන රූපය තෝරන්න.'
              : 'Select the card that best matches your tool.'}
        </p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {categories.map((c) => (
            <label
              key={c.id}
              className={
                'relative flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition focus-within:ring-2 focus-within:ring-(--brand-brown) hover:border-(--brand-brown) ' +
                (chosen === c.id
                  ? 'border-(--brand-brown) bg-[#f7eee9]'
                  : suggested?.id === c.id
                    ? 'border-(--brand-brown) border-dashed bg-amber-50'
                    : 'border-(--brand-line) bg-white')
              }
            >
              <input
                className="sr-only"
                type="radio"
                name="category_id"
                value={c.id}
                required
                checked={chosen === c.id}
                onChange={() => choose(c.id)}
              />
              <CategoryPicture category={c} />
              <span className="min-w-0 wrap-anywhere">
                <strong className="mb-1 block pr-4 text-sm">{c.name}</strong>
                <CategoryDescription category={c} />
              </span>
              {chosen === c.id && (
                <Check
                  aria-hidden
                  size={18}
                  className="absolute right-2 top-2 rounded-full bg-(--brand-brown) p-0.5 text-white"
                />
              )}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
