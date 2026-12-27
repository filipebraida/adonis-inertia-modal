/*
 * adonis-inertia-modal — Vue client
 */

import { inject, type Component, type InjectionKey, type ShallowRef } from 'vue'

import type { ModalStack } from '../core/stack.ts'
import type { CloseOptions, ModalEntry } from '../core/types.ts'
import type { PageInfo, PrefetchOptions, ReloadOptions, VisitOptions } from './types.ts'

export interface ModalContext {
  /** Reactive snapshot of the modal stack. */
  stack: ShallowRef<ModalEntry[]>
  /** Reactive current Inertia page (fed by ModalRoot). */
  page: ShallowRef<PageInfo>
  resolve: (name: string) => Promise<Component>
  visit: (href: string, options?: VisitOptions) => Promise<ModalEntry>
  visitModal: (href: string, options?: VisitOptions) => Promise<ModalEntry>
  /**
   * Ask a modal to close: `onBeforeClose` may refuse, unless forced. A deep-linked
   * one closes by navigating, once the page changes. Removal is deferred.
   */
  close: (id: string, options?: CloseOptions) => void
  /** Close every open modal, top-most first, stopping at the first one that refuses. */
  closeAll: () => void
  /** Remove a closed modal (fires onAfterLeave). Called by the UI after its leave transition. */
  remove: (id: string) => void
  reload: (id: string, options?: ReloadOptions) => Promise<void>
  prefetch: (href: string, options?: PrefetchOptions) => Promise<void>
  /** Feed the current Inertia page into the context (called by ModalRoot). */
  syncPage: (page: PageInfo) => void
  navigate: (url: string) => void
  /** Warm the cache `navigate` reads, so a prefetched `navigate` link opens without a request. */
  prefetchNavigate: (url: string, options?: { cacheFor?: number }) => void
  /** @internal The stack behind this context, for <Modal> to bind its callbacks to. */
  instance?: ModalStack
}

export const modalStackKey: InjectionKey<ModalContext> = Symbol('adonis-inertia-modal/stack')

export function useModalStack(): ModalContext {
  const context = inject(modalStackKey)
  if (!context) {
    throw new Error(
      'adonis-inertia-modal: install the modal plugin — app.use(modal, { resolveComponent })'
    )
  }
  return context
}

export const modalIndexKey: InjectionKey<number> = Symbol('adonis-inertia-modal/index')

export function useModalIndex(): number {
  return inject(modalIndexKey, -1)
}

/**
 * The entry a ModalRenderer renders. Unlike its index, which moves when a modal
 * under it closes, the id stays.
 */
export const modalEntryIdKey: InjectionKey<string> = Symbol('adonis-inertia-modal/entry')
