'use client'

import Image from 'next/image'

export default function PrintLetterhead({ onError, autoPrint = true }: { autoPrint?: boolean; onError: () => void }) {
  return (
    <header className="mx-1 mb-2">
      <Image
        src="/isuru-letterhead.svg"
        width={660}
        height={140}
        alt="ISURU ENGINEERS letterhead"
        unoptimized
        loading="eager"
        className="block h-auto w-full"
        onLoad={event => {
          if (!autoPrint) return
          const image = event.currentTarget
          requestAnimationFrame(async () => {
            const drawing = image.closest('article')?.querySelector<HTMLImageElement>('img[data-sketch]')
            try {
              if (drawing) await drawing.decode()
              if (image.isConnected) window.print()
            } catch {
              if (image.isConnected) onError()
            }
          })
        }}
        onError={onError}
      />
    </header>
  )
}
