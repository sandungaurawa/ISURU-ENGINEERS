import { useRef, useEffect, useState } from 'react'

export function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export async function makePdf(sheet: HTMLElement, name: string) {
  const [{ default: capture }, { PDFDocument }] = await Promise.all([
    import('html2canvas-pro'),
    import('pdf-lib'),
  ])
  await Promise.all(Array.from(sheet.querySelectorAll('img'), (img) => img.decode()))
  await document.fonts.ready
  const pdf = await PDFDocument.create()
  const top = sheet.getBoundingClientRect().top
  const ends = Array.from(sheet.querySelectorAll('main > :not(table),tbody tr'), (el) =>
    Math.ceil(el.getBoundingClientRect().bottom - top),
  )
  const ratio = 515 / sheet.offsetWidth
  const limit = Math.floor(761 / ratio)
  for (let y = 0; y < sheet.offsetHeight;) {
    const end =
      sheet.offsetHeight <= y + limit
        ? sheet.offsetHeight
        : (ends.filter((n) => n > y && n <= y + limit).pop() ?? y + limit)
    const canvas = await capture(sheet, {
      scale: 2,
      logging: false,
      backgroundColor: '#fff',
      y,
      height: end - y,
      windowWidth: 1200,
    })
    const image = await pdf.embedJpg(canvas.toDataURL('image/jpeg', 0.96))
    const height = (end - y) * ratio
    pdf.addPage([595, 842]).drawImage(image, { x: 40, y: 802 - height, width: 515, height })
    y = end
  }
  return new File([new Uint8Array(await pdf.save())], name.replace(/[^a-z0-9_-]/gi, '_') + '.pdf', {
    type: 'application/pdf',
  })
}

export function ShareQuotation({
  file,
  phone,
  close,
}: {
  file: File
  phone?: string | null
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const [failed, setFailed] = useState(false)
  const number = (phone ?? '')
    .replace(/\D/g, '')
    .replace(/^00/, '')
    .replace(/^0(\d{9})$/, '94$1')
  const data = { files: [file], title: file.name }
  const native = !failed && navigator.canShare?.(data) && typeof navigator.share === 'function'
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className="m-auto w-[92vw] max-w-md rounded-xl bg-white p-6 shadow-xl backdrop:bg-black/50"
    >
      <h2 className="font-bold">Share quotation via WhatsApp</h2>
      <p className="my-3 text-sm">{file.name}</p>
      {native ? (
        <button
          className="rounded-lg bg-(--brand-brown) px-4 py-2 text-white"
          onClick={() =>
            navigator
              .share(data)
              .then(close)
              .catch((e) => {
                if (e.name !== 'AbortError') setFailed(true)
              })
          }
        >
          Share PDF · Choose WhatsApp
        </button>
      ) : null}
      <p className="my-3 text-sm">
        To send manually, download the PDF, open WhatsApp and attach the file as a document.
      </p>
      <div className="flex flex-wrap gap-4 text-sm font-medium">
        <button onClick={() => download(file)}>Download PDF</button>
        <a
          target="_blank"
          rel="noopener noreferrer"
          className="text-green-800"
          href={
            'https://wa.me/' +
            (/^[1-9]\d{7,14}$/.test(number) ? number : '?text=' + encodeURIComponent(file.name))
          }
        >
          Open WhatsApp
        </a>
        <button onClick={close}>Close</button>
      </div>
    </dialog>
  )
}
