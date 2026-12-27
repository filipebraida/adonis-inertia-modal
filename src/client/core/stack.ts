/*
 * adonis-inertia-modal — framework-agnostic core
 *
 * The modal stack. A small observable store (push/close/remove) designed to be
 * consumed by React's useSyncExternalStore (and a Vue equivalent later). Each
 * mutation produces a new array reference so subscribers re-render.
 */

import { EventEmitter } from './event_emitter.ts'
import type {
  CloseOptions,
  ModalEntry,
  ModalHandlers,
  ModalResponsePayload,
  PushOptions,
} from './types.ts'

export function generateId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `modal-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`
}

/**
 * Run every callback, then throw what the first failing one threw. They are the
 * app's: a bug in one must not leave a closed modal on screen.
 */
function runAll(callbacks: ((() => void) | undefined)[]): void {
  const errors: unknown[] = []
  for (const callback of callbacks) {
    try {
      callback?.()
    } catch (error) {
      errors.push(error)
    }
  }
  if (errors.length > 0) {
    throw errors[0]
  }
}

export class ModalStack {
  #entries: ModalEntry[] = []
  #subscribers: Set<() => void> = new Set()
  #handlers: Map<string, () => ModalHandlers> = new Map()
  /** Modals asked to close that wait for their page to change. */
  #leaving: Map<string, { inFlight: boolean; onClose?: () => void }> = new Map()

  subscribe = (callback: () => void): (() => void) => {
    this.#subscribers.add(callback)
    return () => this.#subscribers.delete(callback)
  }

  getSnapshot = (): ModalEntry[] => this.#entries

  #notify(): void {
    this.#subscribers.forEach((callback) => callback())
  }

  #reindex(): void {
    const last = this.#entries.length - 1
    const transitions: Array<{ emitter: EventEmitter; focused: boolean }> = []
    this.#entries = this.#entries.map((entry, index) => {
      const onTopOfStack = index === last
      if (entry.onTopOfStack !== onTopOfStack) {
        transitions.push({ emitter: entry.emitter, focused: onTopOfStack })
      }
      return { ...entry, index, onTopOfStack }
    })
    // A modal loses focus when another stacks on top (`blur`) and regains it
    // when the one above closes (`focus`). Fired after the array is rebuilt.
    for (const { emitter, focused } of transitions) {
      emitter.emit(focused ? 'focus' : 'blur')
    }
  }

  push(payload: ModalResponsePayload, options: PushOptions = {}): ModalEntry {
    const entry: ModalEntry = {
      id: payload.key ?? generateId(),
      name: options.name,
      component: payload.component,
      props: { ...payload.props },
      url: options.url,
      baseUrl: payload.baseUrl,
      redirectUrl: payload.redirectUrl,
      config: options.config ?? {},
      local: options.local ?? false,
      isOpen: true,
      index: this.#entries.length,
      onTopOfStack: true,
      emitter: new EventEmitter(),
      onClose: options.onClose,
      onAfterLeave: options.onAfterLeave,
      leave: options.leave,
    }

    this.#entries = [...this.#entries, entry]
    this.#reindex()
    this.#notify()
    return this.get(entry.id)!
  }

  /**
   * Bind the callbacks of the <Modal> showing an entry; returns the unbind.
   *
   * Only a mounted <Modal> can finish a leave transition or show a local modal's
   * content. When it goes and none takes its place, such an entry has nothing
   * left to remove it, so it goes too.
   */
  attach(id: string, handlers: () => ModalHandlers): () => void {
    this.#handlers.set(id, handlers)
    return () => {
      if (this.#handlers.get(id) !== handlers) {
        return
      }
      this.#handlers.delete(id)
      queueMicrotask(() => {
        const entry = this.#rawGet(id)
        if (entry && !this.#handlers.has(id) && (entry.local || !entry.isOpen)) {
          this.remove(id)
        }
      })
    }
  }

  /**
   * Every way of closing a modal comes through here. Asks `onBeforeClose` first,
   * unless forced, and returns false when it refused.
   *
   * A deep-linked modal is not marked as closing: it asks for the visit and stays,
   * with what was typed in it, until the page changes (see `reset`).
   */
  requestClose(id: string, options?: CloseOptions): boolean {
    if (!this.#canClose(id)) {
      return true
    }
    const handlers = this.#handlers.get(id)?.()
    // `=== true`: close() is often given straight to onClick, which passes an event.
    if (options?.force !== true) {
      if (handlers?.onBeforeClose?.() === false) {
        return false
      }
      // It may have closed the modal itself.
      if (!this.#canClose(id)) {
        return true
      }
    }

    const { leave } = this.#rawGet(id)!
    if (!leave) {
      this.close(id)
      return true
    }
    // The page that comes may unmount the <Modal> first, so keep its onClose.
    const leaving = { inFlight: false, onClose: handlers?.onClose }
    this.#leaving.set(id, leaving)
    leave({
      onStart: () => (leaving.inFlight = true),
      onFinish: () => (leaving.inFlight = false),
    })
    return true
  }

  /**
   * The page a deep-linked modal closes to came, at the address it was already on:
   * nothing was left, so close it like any other.
   */
  finishLeaving(): void {
    for (const id of [...this.#leaving.keys()]) this.close(id)
  }

  #canClose(id: string): boolean {
    return this.#rawGet(id)?.isOpen === true && !this.#leaving.get(id)?.inFlight
  }

  /**
   * Mark a modal as closing (isOpen=false) and fire onClose, the <Modal>'s before
   * the opener's. Removal happens later via remove() (after the leave transition
   * in the UI layer).
   */
  close(id: string): void {
    const entry = this.#rawGet(id)
    if (!entry || !entry.isOpen) {
      return
    }
    const { onClose } = this.#handlers.get(id)?.() ?? this.#leaving.get(id) ?? {}
    this.#leaving.delete(id)
    this.#replace(id, { isOpen: false })
    runAll([onClose, entry.onClose, () => this.#notify()])
  }

  remove(id: string): void {
    const entry = this.#rawGet(id)
    if (!entry) {
      return
    }
    this.#entries = this.#entries.filter((item) => item.id !== id)
    this.#reindex()
    runAll([entry.onAfterLeave, () => this.#notify()])
  }

  /**
   * Clear the whole stack (on a real navigation). Fires `onAfterLeave` for
   * teardown. `onClose` only fires for a modal that had been asked to close and
   * was waiting for this navigation: the others were left, not closed.
   */
  reset(): void {
    const entries = this.#entries
    const leaving = this.#leaving
    this.#entries = []
    this.#leaving = new Map()
    runAll([
      ...entries.flatMap((entry) => {
        const asked = leaving.get(entry.id)
        return [asked?.onClose, asked && entry.onClose, entry.onAfterLeave]
      }),
      () => this.#notify(),
    ])
  }

  updateProps(id: string, props: Record<string, unknown>): void {
    const entry = this.#rawGet(id)
    if (!entry) {
      return
    }
    this.#replace(id, { props: { ...entry.props, ...props } })
    this.#notify()
  }

  get(id: string): ModalEntry | undefined {
    return this.#rawGet(id)
  }

  get top(): ModalEntry | undefined {
    return this.#entries[this.#entries.length - 1]
  }

  get length(): number {
    return this.#entries.length
  }

  #rawGet(id: string): ModalEntry | undefined {
    return this.#entries.find((entry) => entry.id === id)
  }

  /**
   * Replace one entry with a shallow-merged copy (new reference) and a fresh
   * array, preserving the per-entry emitter.
   */
  #replace(id: string, patch: Partial<ModalEntry>): void {
    this.#entries = this.#entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry))
  }
}
