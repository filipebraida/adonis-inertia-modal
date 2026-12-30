/*
 * adonis-inertia-modal — framework-agnostic core
 *
 * Keeps the modal stack in step with the Inertia page under it: whether a page
 * is another one (which clears the stack), and whether a `modal` payload found in
 * its props is a new modal from the server or the one already on screen.
 */

import type { ModalHistory } from './history.ts'
import type { ModalStack } from './stack.ts'
import type { LeaveHooks, ModalResponsePayload } from './types.ts'

/**
 * Whether the page under the modals is another one, given the address of both.
 *
 * The server may write the same address another way (`roles[]` / `roles%5B%5D`),
 * so parameters are compared decoded — their order and repetition do matter. A
 * hash is not a page.
 *
 * `refused` says the page came with validation errors. They do not tell which form
 * they are from, so they never excuse a different parameter: they only allow for
 * what a redirect back does to the address the form was sent from.
 */
export function hasLeftPage(from: string, to: string, refused: boolean): boolean {
  if (from === to) {
    return false
  }
  const [a, b] = [new URL(from, 'http://internal'), new URL(to, 'http://internal')]
  if (a.pathname !== b.pathname) {
    return true
  }
  if (JSON.stringify([...a.searchParams]) === JSON.stringify([...b.searchParams])) {
    return false
  }
  return !(refused && isRedirectBack(a.searchParams, b.searchParams))
}

/**
 * AdonisJS's `redirect().back()` drops the query (`forwardQueryString: false`, the
 * default) or parses it and writes it again. That numbers the arrays, whether they
 * came as `roles[]=a`, as a repeated `roles=a` or as `roles=a,b`, and brings the
 * items of each together.
 */
function isRedirectBack(from: URLSearchParams, to: URLSearchParams): boolean {
  const values = (params: URLSearchParams) => {
    const byName = new Map<string, string[]>()
    for (const [key, value] of params) {
      const name = key.replace(/\[\d*\]/g, '[]').replace(/(\[\])+$/, '')
      byName.set(name, [...(byName.get(name) ?? []), ...value.split(',')])
    }
    return JSON.stringify([...byName].sort(([a], [b]) => (a < b ? -1 : 1)))
  }
  return to.toString() === '' || values(from) === values(to)
}

interface SyncedPage {
  url: string
  props: Record<string, unknown>
}

/** Fed by <ModalRoot> with every Inertia page; the same for React and Vue. */
export class PageSync {
  #current: SyncedPage | undefined
  /** The id of the modal that came with the page, rather than from a link. */
  #own: string | undefined
  #opening = new AbortController()

  constructor(
    private stack: ModalStack,
    private history: ModalHistory,
    /** Visit the page a deep-linked modal closes to. */
    private leave: (url: string, hooks: LeaveHooks) => void
  ) {}

  /** Aborts when the current page is left: what was being opened from it is not wanted there. */
  get signal(): AbortSignal {
    return this.#opening.signal
  }

  sync(page: SyncedPage): void {
    const previous = this.#current
    // `router.replace({ url: '?page=2' })` leaves the address of the page like that.
    const { href, pathname } = new URL(page.url, previous?.url ?? 'http://internal')
    this.#current = { url: href, props: page.props }
    // Not another page: <ModalRoot> remounted with its layout, or only the address was
    // rewritten in the browser, as <InfiniteScroll> does with the page in view.
    if (previous?.props === page.props && new URL(previous.url).pathname === pathname) {
      return
    }

    const modalOf = (from?: SyncedPage) => from?.props?.modal as ModalResponsePayload | undefined
    const modal = modalOf(page)
    const refused = Object.keys(page.props?.errors ?? {}).length > 0
    const left = previous !== undefined && hasLeftPage(previous.url, href, refused)

    // A real navigation closes what was open, e.g. a form that redirects elsewhere.
    if (left) {
      this.stack.reset()
      this.#opening.abort()
      this.#opening = new AbortController()
    } else if (!refused && !modal) {
      this.stack.finishLeaving()
    }
    if (previous) {
      this.history.pageChanged({ left, refused })
    }

    if (!modal?.key || this.stack.get(modal.key)) {
      return
    }
    // `ModalResponse` mints a fresh key for every modal it sends, so the previous
    // page's key on this one did not come from the server. Either the modal was
    // closed here and is still in the props, or an Inertia v3 instant visit carried
    // it along: those pre-render the destination with the current shared props, and
    // `modal` is one. Adopting it would reopen a modal the user has left.
    if (modal.key === modalOf(previous)?.key) {
      return
    }

    // The page's own modal again, with others opened over it since: a form sent from
    // one of those came back to the page. The page behind it may have changed with that.
    const own = this.#own ? this.stack.get(this.#own) : undefined
    if (own?.component === modal.component) {
      this.stack.updateProps(own.id, modal.props)
      return
    }

    /**
     * If the top modal is the same one re-rendered (same component + backdrop) —
     * e.g. a validation redirect-back re-rendered the modal route with a fresh
     * key — update it in place instead of stacking a duplicate. This keeps the
     * modal mounted (form state preserved) and surfaces the new `errors`.
     */
    const top = this.stack.top
    if (top && top.component === modal.component && top.baseUrl === modal.baseUrl) {
      this.stack.updateProps(top.id, modal.props)
      return
    }

    const { redirectUrl } = modal
    this.#own = this.stack.push(modal, {
      url: page.url,
      leave: redirectUrl ? (hooks) => this.leave(redirectUrl, hooks) : undefined,
    }).id
  }
}
