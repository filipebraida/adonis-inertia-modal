/*
 * adonis-inertia-modal — React client
 */

import { createContext, useContext, type ComponentType } from 'react'

import type { ModalStack } from '../core/stack.ts'
import type { CloseOptions, ModalEntry } from '../core/types.ts'
import type { PageInfo, PrefetchOptions, ReloadOptions, VisitOptions } from './types.ts'

export interface ModalStackContextValue {
  stack: ModalEntry[]
  page: PageInfo
  resolve: (name: string) => Promise<ComponentType>
  visit: (href: string, options?: VisitOptions) => Promise<ModalEntry>
  /** Programmatic alias of visit() for opening a modal from code. */
  visitModal: (href: string, options?: VisitOptions) => Promise<ModalEntry>
  /**
   * Ask a modal to close: `onBeforeClose` may refuse, unless forced. A deep-linked
   * one closes by navigating, once the page changes. Removal is deferred.
   */
  close: (id: string, options?: CloseOptions) => void
  /** Close every open modal, top-most first, stopping at the first one that refuses. */
  closeAll: () => void
  /** Remove a closed modal from the stack (fires onAfterLeave). Called by the UI after its leave transition. */
  remove: (id: string) => void
  reload: (id: string, options?: ReloadOptions) => Promise<void>
  /** Pre-fetch a modal into the cache so the next open is instant. */
  prefetch: (href: string, options?: PrefetchOptions) => Promise<void>
  /** Navigate the browser (full Inertia visit) — used by `navigate` mode. */
  navigate: (url: string) => void
  /** Warm the cache `navigate` reads, so a prefetched `navigate` link opens without a request. */
  prefetchNavigate: (url: string, options?: { cacheFor?: number }) => void
  /** Feed the current Inertia page into the provider (called by ModalRoot). */
  syncPage: (page: PageInfo) => void
  /** @internal The stack behind this context, for <Modal> to bind its callbacks to. */
  instance?: ModalStack
}

export const ModalStackContext = createContext<ModalStackContextValue | null>(null)

export function useModalStack(): ModalStackContextValue {
  const context = useContext(ModalStackContext)
  if (!context) {
    throw new Error(
      'adonis-inertia-modal: useModalStack() must be used within <ModalStackProvider>.'
    )
  }
  return context
}

/**
 * The index of the modal currently being rendered (set by ModalRenderer), so
 * useModal() can locate its entry in the stack.
 */
export const ModalIndexContext = createContext<number>(-1)

export function useModalIndex(): number {
  return useContext(ModalIndexContext)
}
