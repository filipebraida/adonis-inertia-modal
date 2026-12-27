/** What both fixtures share: a log the specs read, and what differs by `?variant=`. */

import '../../../styles.css'

export const log: string[] = []
export const say = (what: string) => () => void log.push(what)

const variant = new URLSearchParams(window.location.search).get('variant')
export const isGuarded = variant === 'guarded'
export const isLong = variant === 'long'
export const isExplicit = variant === 'explicit'

export const longText = 'A paragraph long enough to wrap on any phone. '.repeat(120)

export function expose(router: { on: (...args: any[]) => unknown }) {
  router.on('start', (event: any) => log.push(`visit ${event.detail.visit.url.pathname}`))
  // Inertia's own error overlay is a <dialog>, and would sit over the modal.
  router.on('httpException', (event: any) => event.preventDefault())
  Object.assign(window, { log, router })
}
