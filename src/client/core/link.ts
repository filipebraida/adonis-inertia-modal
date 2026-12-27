/*
 * adonis-inertia-modal — framework-agnostic core
 */

import type { HttpMethod } from './types.ts'

/** The part of a DOM event (or React's synthetic one) read here. */
interface LinkEvent {
  target: unknown
  currentTarget: unknown
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/**
 * Whether a click is the browser's: on a link, with a key that opens a new tab or
 * window, or downloads. Only when the link's address is all there is to the request.
 */
export function isBrowserClick(
  event: LinkEvent | undefined,
  link: { href: string; method: HttpMethod; data?: Record<string, unknown> }
): boolean {
  if (!event || !(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return false
  if (link.method !== 'get' || link.href.startsWith('#')) return false
  if (Object.keys(link.data ?? {}).length > 0) return false
  // The component given to `as` may draw its <a> inside another element.
  const anchor = (event.target as Partial<Element> | null)?.closest?.('a[href]')
  return !!anchor && (event.currentTarget as Element).contains(anchor)
}
