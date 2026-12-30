/*
 * adonis-inertia-modal — Vue client
 */

import { shallowRef, type App, type Component } from 'vue'
import { http as inertiaHttp, router as inertiaRouter } from '@inertiajs/vue3'

import { ModalHistory } from '../core/history.ts'
import { createInertiaClient } from '../core/inertia_client.ts'
import {
  ModalLocationError,
  requestModal,
  waitUnlessAborted,
  type HttpClientLike,
} from '../core/open.ts'
import { PageSync } from '../core/page_modal.ts'
import { PrefetchCache } from '../core/prefetch_cache.ts'
import { generateId, ModalStack } from '../core/stack.ts'
import type { CloseOptions, ModalEntry } from '../core/types.ts'
import { modalStackKey, type ModalContext } from './context.ts'
import type { PageInfo, PrefetchOptions, ReloadOptions, VisitOptions } from './types.ts'

export interface ModalPluginOptions {
  /** HTTP client used to fetch modals. Defaults to the one Inertia uses. */
  httpClient?: HttpClientLike
  resolveComponent?: (name: string) => Promise<Component>
  navigate?: (url: string) => void
  /** Warms the cache `navigate` reads. Defaults to router.prefetch; override alongside navigate. */
  prefetchNavigate?: (url: string, options?: { cacheFor?: number }) => void
}

const EMPTY_PAGE: PageInfo = { component: '', url: '', props: {} }

export function createModalContext(options: ModalPluginOptions = {}): ModalContext {
  const instance = new ModalStack()
  const stack = shallowRef<ModalEntry[]>(instance.getSnapshot())
  instance.subscribe(() => {
    stack.value = instance.getSnapshot()
  })

  const page = shallowRef<PageInfo>(EMPTY_PAGE)

  const client = options.httpClient ?? createInertiaClient(inertiaHttp)
  const resolve = async (name: string) => {
    const resolved = await (options.resolveComponent
      ? options.resolveComponent(name)
      : inertiaRouter.resolveComponent(name))
    // Unwrap ES module namespaces (resolvers like resolvePageComponent
    // return `{ default: Component }`).
    return (resolved as { default?: Component }).default ?? (resolved as Component)
  }
  const navigate = options.navigate ?? ((url: string) => inertiaRouter.visit(url))
  // Counterpart of navigate: navigate mode hands the click to Inertia's router,
  // which reads Inertia's prefetch cache — not the PrefetchCache below, which only
  // visit() reads.
  const prefetchNavigate =
    options.prefetchNavigate ??
    ((url: string, prefetchOptions?: { cacheFor?: number }) =>
      inertiaRouter.prefetch(url, {}, { cacheFor: prefetchOptions?.cacheFor ?? 30000 }))

  const cache = new PrefetchCache()

  const modalHistory = new ModalHistory()
  // Close the popped modal directly (Back already removed the browser entry).
  modalHistory.install((id) => void instance.requestClose(id))

  // Closes a deep-linked modal; Inertia's visit tells whether it is still on its way.
  const pages = new PageSync(instance, modalHistory, (url, hooks) =>
    options.navigate ? options.navigate(url) : void inertiaRouter.visit(url, { ...hooks })
  )

  // A UI close of a history-tracked modal also rolls back its browser entry; the
  // modal's leave transition drives remove().
  const requestClose = (id: string, opts?: CloseOptions) => {
    try {
      return instance.requestClose(id, opts)
    } finally {
      // Also when a callback of the app threw: the modal closed all the same.
      if (!instance.get(id)?.isOpen) modalHistory.release(id)
    }
  }
  const close = (id: string, opts?: CloseOptions) => void requestClose(id, opts)
  const closeAll = () => {
    for (const entry of [...instance.getSnapshot()].reverse()) {
      if (!requestClose(entry.id)) return
    }
  }
  const remove = (id: string) => instance.remove(id)

  const prefetch = async (href: string, opts: PrefetchOptions = {}) => {
    if (href.startsWith('#')) return
    const key = PrefetchCache.key(href, opts.method, opts.data)
    if (cache.has(key)) return
    const current = page.value
    const payload = await requestModal(client, {
      href,
      method: opts.method,
      data: opts.data,
      headers: opts.headers,
      currentComponent: current.component,
      version: current.version,
      redirectUrl: current.url,
    })
    cache.set(key, payload, opts.cacheFor)
  }

  const visit = async (href: string, opts: VisitOptions = {}): Promise<ModalEntry> => {
    if (href.startsWith('#')) {
      const entry = instance.push(
        { component: '', props: opts.props ?? {}, key: generateId() },
        {
          name: href.slice(1),
          local: true,
          config: opts.config,
          onClose: opts.onClose,
          onAfterLeave: opts.onAfterLeave,
        }
      )
      if (opts.listeners) {
        for (const [event, cb] of Object.entries(opts.listeners)) entry.emitter.on(event, cb)
      }
      opts.onSuccess?.()
      return entry
    }

    opts.onStart?.()
    const { signal } = pages
    try {
      const current = page.value
      const key = PrefetchCache.key(href, opts.method, opts.data)
      const payload =
        cache.get(key) ??
        (await requestModal(
          client,
          {
            href,
            method: opts.method,
            data: opts.data,
            headers: opts.headers,
            currentComponent: current.component,
            version: current.version,
            redirectUrl: current.url,
            queryStringArrayFormat: opts.queryStringArrayFormat,
          },
          signal
        ))

      // Open only what can be shown: its file may be missing, or slow to come.
      await waitUnlessAborted(resolve(payload.component), signal)

      const entry = instance.push(payload, {
        url: href,
        config: opts.config,
        onClose: opts.onClose,
        onAfterLeave: opts.onAfterLeave,
      })
      if (opts.listeners) {
        for (const [event, cb] of Object.entries(opts.listeners)) entry.emitter.on(event, cb)
      }
      if (opts.history) {
        modalHistory.push(entry.id)
      }
      opts.onSuccess?.()
      return entry
    } catch (error) {
      // The page it was being opened from is gone: cancelled, not failed.
      if (signal.aborted) throw error
      // Redirect / version mismatch: navigate instead of treating it as an error.
      if (error instanceof ModalLocationError) {
        if (error.hard && typeof window !== 'undefined') {
          window.location.href = error.location
        } else if (options.navigate) {
          options.navigate(error.location)
        } else {
          inertiaRouter.visit(error.location, { onBeforeUpdate: error.restorePage })
        }
        throw error
      }
      // Default behavior: log so a failed open (404, non-modal response) isn't
      // silent. Pass onError to override (e.g. a toast).
      if (opts.onError) {
        opts.onError(error)
      } else {
        console.error(
          '[adonis-inertia-modal] Failed to open modal (pass onError to handle):',
          error
        )
      }
      throw error
    }
  }

  const reload = async (id: string, opts: ReloadOptions = {}): Promise<void> => {
    const entry = instance.get(id)
    if (!entry?.url) return
    opts.onStart?.()
    try {
      const current = page.value
      const only = opts.only ? ['modal', ...opts.only.map((k) => `modal.props.${k}`)] : ['modal']
      const payload = await requestModal(client, {
        href: entry.url,
        data: opts.data,
        headers: opts.headers,
        currentComponent: current.component,
        version: current.version,
        only,
      })
      let props = payload.props
      if (opts.except) {
        const except = new Set(opts.except)
        props = Object.fromEntries(Object.entries(props).filter(([key]) => !except.has(key)))
      }
      instance.updateProps(id, props)
      opts.onSuccess?.()
    } catch (error) {
      opts.onError?.(error)
      throw error
    } finally {
      opts.onFinish?.()
    }
  }

  /** Fed by ModalRoot whenever the Inertia page changes. */
  const syncPage = (next: PageInfo) => {
    page.value = next
    pages.sync(next)
  }

  return {
    stack,
    page,
    resolve,
    visit,
    visitModal: visit,
    close,
    closeAll,
    remove,
    reload,
    prefetch,
    syncPage,
    navigate,
    prefetchNavigate,
    instance,
  }
}

export const modal = {
  install(app: App, options: ModalPluginOptions = {}) {
    app.provide(modalStackKey, createModalContext(options))
  },
}
