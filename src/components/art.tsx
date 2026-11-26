import type { CSSProperties } from 'react'

import type { EventSummary } from '../api/client'
import { paletteOf } from '../lib/palettes'

// Generated artwork in the category palettes; apart from these and the status tones, the site is
// ink on paper.

/** A grainy sphere in the category's colours. Size it with the class (`size-*` or `w-* aspect-square`). */
export function Orb({ category, className = '', style }: { category?: string | null; className?: string; style?: CSSProperties }) {
  const [a, b, c, d] = paletteOf(category)
  const positioned = /\b(absolute|fixed|relative|sticky)\b/.test(className)
  return (
    <span
      aria-hidden
      className={`block shrink-0 rounded-full grain ${positioned ? '' : 'relative'} ${className}`}
      style={{
        // Shade towards the lower right for volume, then the three colour lights.
        background: `radial-gradient(circle at 68% 76%, transparent 42%, rgb(0 0 0 / 0.26) 100%), radial-gradient(circle at 30% 26%, rgb(255 255 255 / 0.4), transparent 30%), radial-gradient(circle at 30% 30%, ${a}, transparent 58%), radial-gradient(circle at 78% 38%, ${b}, transparent 62%), radial-gradient(circle at 46% 88%, ${c}, transparent 66%), ${d}`,
        ...style,
      }}
    />
  )
}

/** The event's cover image, or its category orb on a soft panel. Fills its sized parent. */
export function Cover({
  event,
  className = '',
  orbClassName = 'w-[56%]',
}: {
  event: Pick<EventSummary, 'category' | 'cover_image_url'>
  className?: string
  orbClassName?: string
}) {
  if (event.cover_image_url) {
    return <img src={event.cover_image_url} alt="" loading="lazy" className={`size-full object-cover ${className}`} />
  }
  return (
    <div className={`flex size-full items-center justify-center bg-[radial-gradient(circle_at_50%_40%,#fff,#f5f5f4_70%)] ${className}`}>
      <Orb category={event.category} className={`aspect-square ${orbClassName}`} />
    </div>
  )
}

/** BiletFlow's mark: a ticket stub with a tear line. */
export function LogoMark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M5 5h14a3 3 0 0 1 3 3v1.5a2.5 2.5 0 0 0 0 5V16a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-1.5a2.5 2.5 0 0 0 0-5V8a3 3 0 0 1 3-3z"
      />
      <path stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="0.1 2.6" d="M15.5 7.5v9" />
    </svg>
  )
}
