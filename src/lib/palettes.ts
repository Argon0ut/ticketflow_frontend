import type { EventCategory } from '../api/client'

// Orb palettes: every category has one, so an event without a cover image still gets a picture.

type Palette = readonly [string, string, string, string]

const PALETTES: Record<EventCategory | 'all', Palette> = {
  all: ['#f5f5f4', '#a8a29e', '#e7e5e4', '#78716c'],
  concert: ['#ffb36b', '#ff5a1f', '#b4123a', '#ff7a2e'],
  conference: ['#9fd8ff', '#3b6cf6', '#14246b', '#5b8cff'],
  education: ['#d9f99d', '#34d399', '#0f6e66', '#5fdcae'],
  sports: ['#fef08a', '#84cc16', '#166534', '#a3e635'],
  theatre: ['#fecdd3', '#e11d48', '#4c0519', '#be123c'],
  festival: ['#fbcfe8', '#f59e0b', '#9333ea', '#f472b6'],
  meetup: ['#f5d0fe', '#a78bfa', '#5b8cff', '#d8b4fe'],
  exhibition: ['#fef3c7', '#e0a872', '#7c3a12', '#e9c9a2'],
  other: ['#e2e8f0', '#94a3b8', '#334155', '#b6c2d4'],
}

export const paletteOf = (category?: string | null): Palette => PALETTES[category as EventCategory] ?? PALETTES.other

/** A flat, grain-ready gradient in the category's colours, for panels and ticket headers. */
export function meshBackground(category?: string | null) {
  const [a, b, c, d] = paletteOf(category)
  return `radial-gradient(80% 110% at 0% 0%, ${a}, transparent 60%), radial-gradient(70% 90% at 100% 15%, ${b}, transparent 62%), radial-gradient(90% 90% at 35% 100%, ${c}, transparent 66%), ${d}`
}
