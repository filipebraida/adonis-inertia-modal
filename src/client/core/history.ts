/*
 * adonis-inertia-modal — framework-agnostic core
 *
 * Optional browser-history integration for modals opened with `history: true`.
 * Opening such a modal pushes a history entry (carrying Inertia's current state
 * so its own popstate handler restores the same page instead of reloading);
 * pressing Back closes the top tracked modal, and closing it via the UI rolls
 * the matching history entry back. One popstate listener is installed lazily.
 *
 * Scope: back-to-close only. Forward does not re-open a closed modal.
 */

interface TrackedEntry {
  id: string
  /** The address it was pushed at; null once closing must not go back over it. */
  href: string | null
}

export class ModalHistory {
  #entries: TrackedEntry[] = []
  #rollback = 0
  #suppressNextPop = false
  #restoringPage = false
  /** What was tracked before the page that came in the current task. */
  #beforePage: TrackedEntry[] | null = null
  #installed = false
  #closeModal: ((id: string) => void) | null = null

  /**
   * Install the popstate listener once. `closeModal` closes a modal by id with
   * no history side effects (the browser entry is already gone on a Back press).
   */
  install(closeModal: (id: string) => void): void {
    this.#closeModal = closeModal
    if (this.#installed || typeof window === 'undefined') {
      return
    }
    this.#installed = true
    window.addEventListener('popstate', this.#onPopstate)
  }

  tracks(id: string): boolean {
    return this.#entries.some((entry) => entry.id === id)
  }

  /** Push a history entry for a modal opened with `history: true`. */
  push(id: string): void {
    if (typeof window === 'undefined') {
      return
    }
    const { href } = window.location
    this.#restoringPage = false
    this.#entries.push({ id, href })
    window.history.pushState({ ...(window.history.state ?? {}), aimModalId: id }, '', href)
  }

  /**
   * A tracked modal was closed via the UI (button/Esc/backdrop): roll its
   * browser entry back. Modals closed together travel together, so there is a
   * single popstate, which is suppressed so it doesn't close another modal.
   */
  release(id: string): void {
    const entry = this.#entries.find((item) => item.id === id)
    if (!entry) {
      return
    }
    this.#entries = this.#entries.filter((item) => item !== entry)
    // Another address or page came in since: going back would undo that.
    if (window.location.href !== entry.href) {
      return
    }
    this.#rollback += 1
    if (this.#rollback === 1) {
      queueMicrotask(() => {
        const delta = -this.#rollback
        this.#rollback = 0
        this.#suppressNextPop = true
        window.history.go(delta)
      })
    }
  }

  /**
   * The Inertia page under the modals changed. Unless a refused form brought it,
   * the entries before it hold an older page: going back there on close would
   * undo what was just saved, so they are no longer ours to roll back. Back still
   * closes their modals: by then the browser has gone back already.
   */
  pageChanged({ left, refused }: { left: boolean; refused: boolean }): void {
    // Inertia restoring the page of the entry Back (or a rollback) landed on.
    if (this.#restoringPage && !left) {
      this.#restoringPage = false
      return
    }
    this.#restoringPage = false
    // Inertia may hear of a popstate first and, with React, render the page from
    // there. That popstate then reaches us in this same task: see #onPopstate.
    this.#beforePage = left ? [] : this.#entries
    setTimeout(() => (this.#beforePage = null))
    if (left) {
      this.#entries = []
    } else if (!refused) {
      this.#entries = this.#entries.map(({ id }) => ({ id, href: null }))
    }
  }

  #onPopstate = (): void => {
    if (this.#beforePage) {
      this.#entries = this.#beforePage
      this.#beforePage = null
    } else {
      this.#restoringPage = true
    }
    if (this.#suppressNextPop) {
      this.#suppressNextPop = false
      return
    }
    const entry = this.#entries.pop()
    if (entry) {
      this.#closeModal?.(entry.id)
    }
  }
}
