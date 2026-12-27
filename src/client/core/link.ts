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

interface Link {
  href: string
  method: HttpMethod
  data?: Record<string, unknown>
  headers?: Record<string, string>
}

const isEmpty = (value?: object | null) => Object.keys(value ?? {}).length === 0

/**
 * Whether a click is the browser's: on a link, with a key that opens a new tab or
 * window, or downloads. Only when the link's address is all there is to the request,
 * as it always is for one that opens a full page (`isPage`).
 */
export function isBrowserClick(
  event: LinkEvent | undefined,
  { href, method, data, headers }: Link,
  isPage: boolean
): boolean {
  if (!event || !(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return false
  const isAddress = method === 'get' && !href.startsWith('#') && isEmpty(data) && isEmpty(headers)
  if (!isPage && !isAddress) return false
  // The component given to `as` may draw its <a> inside another element.
  const anchor = (event.target as Partial<Element> | null)?.closest?.('a[href]')
  return !!anchor && (event.currentTarget as Element).contains(anchor)
}
