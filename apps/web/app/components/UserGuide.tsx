'use client'

import { useEffect, useState } from 'react'
import WorkflowDiagrams, { type Chart } from './WorkflowDiagrams'
import { ArrowRight, BookOpen, Search, Workflow } from 'lucide-react'
import { translate, useLanguage } from '../i18n/language'

type Page = { id: string; label: string }
type Topic = { title: string; siTitle: string; steps: [string, string, string][] }

function Diagram({ steps }: { steps: string }) {
  return (
    <ol className="flex flex-col gap-2 p-4 sm:flex-row sm:flex-wrap sm:items-center">
      {steps.split('|').map((step, i) => (
        <li key={i} className="flex flex-col items-center gap-2 sm:flex-row">
          {i > 0 && <ArrowRight size={16} className="rotate-90 text-stone-400 sm:rotate-0" />}
          <span className="rounded-lg bg-(--brand-sand) px-3 py-2 text-center text-sm font-semibold text-(--brand-brown)">
            {step}
          </span>
        </li>
      ))}
    </ol>
  )
}

export default function UserGuide({ pages, go }: { pages: Page[]; go: (id: string) => void }) {
  const { language } = useLanguage()
  const [diagrams, setDiagrams] = useState(false)
  const [override, setOverride] = useState<boolean>()
  const si = override ?? language === 'si'
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [data, setData] = useState<{ topics: Topic[]; flows: string[][]; chart: Chart } | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/admin/guide', { cache: 'no-store', signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    return () => controller.abort()
  }, [])
  if (error) return <p role="alert">{si ? 'මාර්ගෝපදේශය ලබාගත නොහැක' : 'Guide unavailable'}</p>
  if (!data) return <p role="status">…</p>
  const { topics, flows } = data
  const term = query.trim().toLowerCase()
  const matches = topics.flatMap((topic) => {
    const steps = topic.steps.flatMap(([id, en, sinhala]) => {
      const page = pages.find((p) => p.id === id)
      if (!page) return []
      const label = translate('si', page.label)
      const hit = [en, sinhala, page.label, label].join(' ').toLowerCase().includes(term)
      return [{ id, hit, label: si ? label : page.label, text: si ? sinhala : en }]
    })
    if (
      !steps.length ||
      !(steps.some((s) => s.hit) || (topic.title + ' ' + topic.siTitle).toLowerCase().includes(term))
    )
      return []
    return [{ key: topic.title, title: si ? topic.siTitle : topic.title, steps }]
  })
  const current = matches.find((m) => m.key === selected) ?? matches[0]
  return (
    <section className="space-y-5 text-(--brand-charcoal)">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-2xl font-bold">
          <BookOpen className="text-(--brand-brown)" />
          {si ? 'පරිශීලක මාර්ගෝපදේශය' : 'User Guide'}
        </h1>
        <button
          className="rounded-lg border border-(--brand-line) bg-white px-4 py-2 text-sm font-semibold"
          onClick={() => setOverride(!si)}
        >
          {si ? 'Read in English' : 'සිංහලෙන් කියවන්න'}
        </button>
      </header>
      <nav className="flex flex-wrap gap-2 rounded-xl border border-(--brand-line) bg-white p-2">
        {[si ? 'පියවරෙන් පියවර' : 'Step-by-step guide', si ? 'ක්‍රියාවලි රූප සටහන්' : 'Workflow Diagrams'].map(
          (label, i) => (
            <button
              key={i}
              aria-pressed={diagrams === (i === 1)}
              onClick={() => setDiagrams(i === 1)}
              className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold aria-pressed:bg-(--brand-brown) aria-pressed:text-white"
            >
              {i ? <Workflow size={17} /> : <BookOpen size={17} />}
              {label}
            </button>
          ),
        )}
      </nav>
      {diagrams ? (
        <WorkflowDiagrams
          chart={data.chart}
          titles={topics.map((t) => (si ? t.siTitle : t.title))}
          flows={flows}
          si={si}
          go={go}
          read={(i) => {
            setQuery('')
            setSelected(topics[i].title)
            setDiagrams(false)
          }}
        />
      ) : (
        <>
          <p className="text-sm text-stone-600">
            {si
              ? 'මෙහි මුදල් හා මිනුම් උදාහරණ පමණයි. පහත බොත්තම් සැබෑ පද්ධතිය විවෘත කරනවා. සුරැකීමට පෙර ඔබේ දත්ත බලන්න.'
              : 'Amounts and measurements are examples. Links open your actual workspace. Check your own values before saving.'}
          </p>
          <section className="rounded-xl border border-(--brand-line) bg-white shadow-sm">
            <h2 className="px-5 pt-4 font-bold">
              {si ? 'සමස්ත ව්‍යාපාර ක්‍රියාවලිය' : 'Overall business workflow'}
            </h2>
            <Diagram steps={flows[0][si ? 1 : 0]} />
            <p className="border-t border-(--brand-sand) px-5 py-3 text-sm text-stone-600">
              {si
                ? 'සුළු අලුත්වැඩියාවක් නම් → කෙළින්ම වැඩය සාදන්න. පැමිණීම හා වැටුප් වැඩයකින් ස්වාධීනයි.'
                : 'Small repair without a quote → Create Job directly. Attendance and payroll run independently of jobs.'}
            </p>
          </section>
          <label className="flex items-center gap-3 rounded-xl border border-(--brand-line) bg-white px-4 py-3 focus-within:ring-2 focus-within:ring-(--brand-brown)">
            <Search size={18} />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setSelected('')
              }}
              aria-label={si ? 'මාර්ගෝපදේශය සොයන්න' : 'Search guide'}
              placeholder={si ? 'අත්තිකාරම්, බාර්, වැටුප්…' : 'Search for advances, bars, payroll…'}
              className="min-w-0 flex-1 text-sm outline-none"
            />
          </label>
          {current ? (
            <div className="grid items-start gap-4 lg:grid-cols-[17rem_1fr]">
              <nav
                aria-label={si ? 'මාතෘකා' : 'Topics'}
                className="grid gap-1 rounded-xl border border-(--brand-line) bg-white p-2"
              >
                {matches.map((m) => (
                  <button
                    key={m.key}
                    aria-pressed={current.key === m.key}
                    onClick={() => setSelected(m.key)}
                    className="rounded-lg px-4 py-3 text-left text-sm font-medium hover:bg-stone-50 aria-pressed:bg-(--brand-brown) aria-pressed:text-white"
                  >
                    {m.title}
                  </button>
                ))}
              </nav>
              <article className="rounded-xl border border-(--brand-line) bg-white shadow-sm">
                <h2 className="border-b border-(--brand-line) p-5 text-lg font-bold">{current.title}</h2>
                <Diagram steps={flows[topics.findIndex((t) => t.title === current.key) + 1][si ? 1 : 0]} />
                <ol className="divide-y divide-stone-100">
                  {current.steps.map((step, i) => (
                    <li
                      key={step.id + i}
                      className={
                        'flex items-start gap-3 p-4 sm:p-5 ' + (term && step.hit ? 'bg-amber-50' : '')
                      }
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-(--brand-sand) text-sm font-bold text-(--brand-brown)">
                        {i + 1}
                      </span>
                      <div>
                        <button
                          onClick={() => go(step.id)}
                          className="inline-flex min-h-8 items-center gap-2 text-left font-semibold text-(--brand-brown) hover:underline"
                        >
                          {step.label} <ArrowRight size={16} />
                        </button>
                        <p className="mt-1 text-sm leading-7 text-stone-700">{step.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </article>
            </div>
          ) : (
            <p role="status">
              {si ? 'ගැළපෙන මාතෘකා නැහැ.' : 'No matching topics.'}{' '}
              <button className="underline" onClick={() => setQuery('')}>
                {si ? 'සියල්ල බලන්න' : 'Show all'}
              </button>
            </p>
          )}
        </>
      )}
    </section>
  )
}
