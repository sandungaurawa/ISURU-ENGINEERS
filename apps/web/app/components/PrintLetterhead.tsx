'use client'

import Image from 'next/image'

export default function PrintLetterhead({ onError }: { onError: () => void }) {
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
          const image = event.currentTarget
          requestAnimationFrame(() => {
            if (image.isConnected) window.print()
          })
        }}
        onError={onError}
      />
    </header>
  )
}
