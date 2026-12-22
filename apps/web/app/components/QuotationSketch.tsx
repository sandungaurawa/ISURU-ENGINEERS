import Image from 'next/image'
import { ImagePlus, X } from 'lucide-react'

export type Sketch = { image: string; caption: string }

export async function prepareSketch(file: File): Promise<Sketch> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10000000)
    throw Error('Choose a JPG, PNG or WebP up to 10 MB.')
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('Cannot process the drawing.')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.94, 0.86, 0.74, 0.6]) {
      const image = canvas.toDataURL('image/jpeg', quality)
      if (image.length <= 2000000 && image.startsWith('data:image/jpeg;base64,/9j/'))
        return { image, caption: '' }
    }
    throw Error('Choose a smaller drawing.')
  } finally {
    bitmap.close()
  }
}

export function Drawing({ sketch, print = false }: { sketch: Sketch; print?: boolean }) {
  return (
    <figure className="my-3 break-inside-avoid">
      <Image
        data-sketch=""
        src={sketch.image}
        alt={sketch.caption || 'Proposed structure'}
        unoptimized
        loading="eager"
        width={1200}
        height={800}
        className={
          'w-full rounded-lg border border-stone-200 bg-white object-contain ' +
          (print ? 'h-auto max-h-[95mm]' : 'h-60')
        }
      />
      {sketch.caption && (
        <figcaption className="mt-1 text-center text-sm text-stone-700 wrap-anywhere">
          {sketch.caption}
        </figcaption>
      )}
    </figure>
  )
}

export default function QuotationSketch({
  sketch,
  change,
  busy,
  upload,
  si,
}: {
  sketch: Sketch | null
  change: (value: Sketch | null) => void
  busy: boolean
  upload: (file: File) => void
  si: boolean
}) {
  return (
    <section className="rounded-xl border border-dashed border-(--brand-line) bg-stone-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">
            {si ? 'ව්‍යුහයේ කටු සටහන' : 'Structure drawing (optional)'}
          </h3>
          <p className="text-xs text-stone-600">
            {si ? 'මිල ගණන් පත්‍රයේ මුද්‍රණය වේ.' : 'Printed on the customer quotation.'} JPG, PNG, WebP
            · 10 MB
          </p>
        </div>
        <label className="relative flex items-center gap-2 rounded-lg border border-(--brand-line) bg-white px-3 py-2 text-sm font-semibold text-(--brand-brown) focus-within:ring-2">
          <ImagePlus size={17} />
          {busy
            ? '…'
            : sketch
              ? si
                ? 'වෙනස් කරන්න'
                : 'Replace drawing'
              : si
                ? 'එක් කරන්න'
                : 'Upload drawing'}
          <input
            className="absolute inset-0 w-full cursor-pointer opacity-0"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) upload(file)
            }}
          />
        </label>
      </div>
      {sketch && (
        <>
          <Drawing sketch={sketch} />
          <div className="flex flex-wrap items-center gap-3">
            <input
              aria-label="Drawing caption"
              disabled={busy}
              className="min-w-0 flex-auto rounded-lg border border-(--brand-line) bg-white p-2 text-sm"
              maxLength={200}
              placeholder={si ? 'කටු සටහනේ විස්තරය' : 'Caption, e.g. Roof frame · front view'}
              value={sketch.caption}
              onChange={(e) => change({ ...sketch, caption: e.target.value })}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => change(null)}
              className="flex items-center gap-1 text-sm text-red-700"
            >
              <X size={16} />
              {si ? 'ඉවත් කරන්න' : 'Remove drawing'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
