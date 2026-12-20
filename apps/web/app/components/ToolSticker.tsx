'use client'
import { QRCodeSVG } from 'qrcode.react'
import { useRef } from 'react'
import type { Tool } from '@/lib/tools'

export default function ToolSticker({ tool, si }: { tool: Tool; si: boolean }) {
  const sticker = useRef<HTMLDivElement>(null)
  function print() {
    const popup = window.open('', '_blank', 'width=480,height=420')
    if (!popup || !sticker.current) {
      window.alert('Allow pop-ups to print labels.')
      return
    }
    const doc = popup.document
    doc.title = tool.code
    const style = doc.createElement('style')
    style.textContent =
      '@page{size:60mm 40mm;margin:0} body{margin:0} div{box-sizing:border-box;width:60mm;height:40mm;padding:2mm;text-align:center;font:10pt Arial;color:black;overflow:hidden} svg{display:block;width:23mm;height:23mm;margin:auto} span,strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    doc.head.append(style)
    doc.body.append(doc.importNode(sticker.current, true))
    popup.focus()
    popup.print()
  }
  return (
    <details name={'actions-' + tool.id} className="rounded-lg border border-gray-200 p-3">
      <summary className="cursor-pointer font-semibold">QR sticker · 60 × 40 mm</summary>
      <div
        ref={sticker}
        className="my-2 w-60 max-w-full rounded bg-white p-3 text-center text-black"
      >
        <span className="block">ISURU ENGINEERS</span>
        <QRCodeSVG value={tool.code} level="M" marginSize={4} size={132} className="mx-auto" />
        <strong className="block">{tool.code}</strong>
        <span>{tool.name}</span>
      </div>
      <button type="button" className="underline" onClick={print}>
        {si ? 'ස්ටිකරය මුද්‍රණය කරන්න' : 'Print sticker'}
      </button>
    </details>
  )
}
