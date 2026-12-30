/*
 * adonis-inertia-modal — React client
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from 'react'
import { http as inertiaHttp, router as inertiaRouter } from '@inertiajs/react'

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
import type { CloseOptions, LeaveHooks, ModalEntry } from '../core/types.ts'
import { ModalStackContext, type ModalStackContextValue } from './context.ts'
import type { PageInfo, PrefetchOptions, ReloadOptions, VisitOptions } from './types.ts'

export interface ModalStackProviderProps {
  children: ReactNode
  /** HTTP client used to fetch modals. Defaults to the one Inertia uses. */
  httpClient?: HttpClientLike
  /** Resolves a component name to a component. Defaults to Inertia's resolver. */
  resolveComponent?: (name: string) => Promise<ComponentType>
  /** Navigates the browser (used when closing a deep-linked modal). */
  navigate?: (url: string) => void
  /** Warms the cache `navigate` reads. Defaults to router.prefetch; override alongside navigate. */
  prefetchNavigate?: (url: string, options?: { cacheFor?: number }) => void
}

const EMPTY_PAGE: PageInfo = { component: '', url: '', props: {} }

export function ModalStackProvider({
  children,
  httpClient,
  resolveComponent,
  navigate,
  prefetchNavigate,
}: ModalStackProviderProps) {
  const stackRef = useRef<ModalStack | null>(null)
  if (!stackRef.current) {
    stackRef.current = new ModalStack()
  }
  const stackInstance = stackRef.current

  const historyRef = useRef<ModalHistory | null>(null)
  if (!historyRef.current) {
    historyRef.current = new ModalHistory()
  }
  const modalHistory = historyRef.current

  const stack = useSyncExternalStore(
    stackInstance.subscribe,
    stackInstance.getSnapshot,
    stackInstance.getSnapshot
  )

  const client = useMemo(() => httpClient ?? createInertiaClient(inertiaHttp), [httpClient])
  const resolve = useMemo<(name: string) => Promise<ComponentType>>(
    () => async (name) => {
      const resolved = await (resolveComponent
        ? resolveComponent(name)
        : inertiaRouter.resolveComponent(name))
      // Unwrap ES module namespaces (resolvers like resolvePageComponent
      // return `{ default: Component }`).
      return (resolved as { default?: ComponentType }).default ?? (resolved as ComponentType)
    },
    [resolveComponent]
  )
  const doNavigate = useMemo<(url: string) => void>(
    () => navigate ?? ((url) => inertiaRouter.visit(url)),
    [navigate]
  )

  // Counterpart of doNavigate: navigate mode hands the click to Inertia's router,
  // which reads Inertia's prefetch cache — not the PrefetchCache below, which only
  // visit() reads.
  const doPrefetchNavigate = useMemo<(url: string, options?: { cacheFor?: number }) => void>(
    () =>
      prefetchNavigate ??
      ((url, options) => inertiaRouter.prefetch(url, {}, { cacheFor: options?.cacheFor ?? 30000 })),
    [prefetchNavigate]
  )

  /** Closes a deep-linked modal; Inertia's visit tells whether it is still on its way. */
  const leaveRef = useRef<(url: string, hooks: LeaveHooks) => void>(() => {})
  leaveRef.current = (url, hooks) =>
    navigate ? navigate(url) : void inertiaRouter.visit(url, { ...hooks })

  const pagesRef = useRef<PageSync | null>(null)
  if (!pagesRef.current) {
    pagesRef.current = new PageSync(stackInstance, modalHistory, (url, hooks) =>
      leaveRef.current(url, hooks)
    )
  }
  const pages = pagesRef.current

  /**
   * The current Inertia page is fed in by <ModalRoot> (which lives inside the
   * Inertia app where usePage() works), so the provider can wrap <App> at the
   * root without needing the page context itself.
   */
  const [page, setPage] = useState<PageInfo>(EMPTY_PAGE)
  const pageRef = useRef(page)
  const syncPage = useCallback(
    (next: PageInfo) => {
      pageRef.current = next
      setPage(next)
      pages.sync(next)
    },
    [pages]
  )

  // Close the popped modal directly (Back already removed the browser entry).
  useEffect(() => {
    modalHistory.install((id) => void stackInstance.requestClose(id))
  }, [modalHistory, stackInstance])

  // A UI close of a history-tracked modal also rolls back its browser entry; the
  // modal's leave transition drives remove().
  const requestClose = useCallback(
    (id: string, options?: CloseOptions) => {
      try {
        return stackInstance.requestClose(id, options)
      } finally {
        // Also when a callback of the app threw: the modal closed all the same.
        if (!stackInstance.get(id)?.isOpen) modalHistory.release(id)
      }
    },
    [stackInstance, modalHistory]
  )
  const close = useCallback(
    (id: string, options?: CloseOptions) => void requestClose(id, options),
    [requestClose]
  )
  const closeAll = useCallback(() => {
    for (const entry of [...stackInstance.getSnapshot()].reverse()) {
      if (!requestClose(entry.id)) return
    }
  }, [stackInstance, requestClose])
  const remove = useCallback((id: string) => stackInstance.remove(id), [stackInstance])

  /**
   * Bounded prefetch cache keyed by href+method+data.
   */
  const cacheRef = useRef(new PrefetchCache())

  const prefetch = useCallback(
    async (href: string, options: PrefetchOptions = {}) => {
      if (href.startsWith('#')) {
        return
      }
      const key = PrefetchCache.key(href, options.method, options.data)
      if (cacheRef.current.has(key)) {
        return
      }
      const current = pageRef.current
      const payload = await requestModal(client, {
        href,
        method: options.method,
        data: options.data,
        headers: options.headers,
        currentComponent: current.component,
        version: current.version,
        redirectUrl: current.url,
      })
      cacheRef.current.set(key, payload, options.cacheFor)
    },
    [client]
  )

  const visit = useCallback(
    async (href: string, options: VisitOptions = {}): Promise<ModalEntry> => {
      /**
       * Local modal: `href` like `#confirm`. No server request; the content is
       * defined inline via <Modal name="confirm">.
       */
      if (href.startsWith('#')) {
        const entry = stackInstance.push(
          { component: '', props: options.props ?? {}, key: generateId() },
          {
            name: href.slice(1),
            local: true,
            config: options.config,
            onClose: options.onClose,
            onAfterLeave: options.onAfterLeave,
          }
        )
        if (options.listeners) {
          for (const [event, callback] of Object.entries(options.listeners)) {
            entry.emitter.on(event, callback)
          }
        }
        options.onSuccess?.()
        return entry
      }

      options.onStart?.()
      const { signal } = pages
      try {
        const current = pageRef.current
        // Serve from the prefetch cache when available (and unexpired).
        const key = PrefetchCache.key(href, options.method, options.data)
        const payload =
          cacheRef.current.get(key) ??
          (await requestModal(
            client,
            {
              href,
              method: options.method,
              data: options.data,
              headers: options.headers,
              currentComponent: current.component,
              version: current.version,
              redirectUrl: current.url,
              queryStringArrayFormat: options.queryStringArrayFormat,
            },
            signal
          ))

        // Open only what can be shown: its file may be missing, or slow to come.
        await waitUnlessAborted(resolve(payload.component), signal)

        const entry = stackInstance.push(payload, {
          url: href,
          config: options.config,
          onClose: options.onClose,
          onAfterLeave: options.onAfterLeave,
        })

        if (options.listeners) {
          for (const [event, callback] of Object.entries(options.listeners)) {
            entry.emitter.on(event, callback)
          }
        }

        if (options.history) {
          modalHistory.push(entry.id)
        }

        options.onSuccess?.()
        return entry
      } catch (error) {
        // The page it was being opened from is gone: cancelled, not failed.
        if (signal.aborted) {
          throw error
        }
        // Redirect / version mismatch: navigate instead of treating it as an error.
        if (error instanceof ModalLocationError) {
          if (error.hard && typeof window !== 'undefined') {
            window.location.href = error.location
          } else if (navigate) {
            navigate(error.location)
          } else {
            inertiaRouter.visit(error.location, { onBeforeUpdate: error.restorePage })
          }
          throw error
        }
        // Default behavior: log so a failed open (404, non-modal response) isn't
        // silent. Pass onError to override (e.g. a toast).
        if (options.onError) {
          options.onError(error)
        } else {
          console.error(
            '[adonis-inertia-modal] Failed to open modal (pass onError to handle):',
            error
          )
        }
        throw error
      }
    },
    [client, resolve, stackInstance, modalHistory, pages, navigate]
  )

  const reload = useCallback(
    async (id: string, options: ReloadOptions = {}): Promise<void> => {
      const entry = stackInstance.get(id)
      if (!entry?.url) {
        return
      }
      options.onStart?.()
      try {
        const current = pageRef.current
        // Map requested modal prop names to `modal.props.*` so the server only
        // computes those (needed for deferred/optional props). Without `only`,
        // refetch the whole modal.
        const only = options.only
          ? ['modal', ...options.only.map((key) => `modal.props.${key}`)]
          : ['modal']

        const payload = await requestModal(client, {
          href: entry.url,
          data: options.data,
          headers: options.headers,
          currentComponent: current.component,
          version: current.version,
          only,
        })

        let props = payload.props
        if (options.except) {
          const except = new Set(options.except)
          props = Object.fromEntries(Object.entries(props).filter(([key]) => !except.has(key)))
        }

        stackInstance.updateProps(id, props)
        options.onSuccess?.()
      } catch (error) {
        options.onError?.(error)
        throw error
      } finally {
        options.onFinish?.()
      }
    },
    [client, stackInstance]
  )

  const value: ModalStackContextValue = {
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
    navigate: doNavigate,
    prefetchNavigate: doPrefetchNavigate,
    syncPage,
    instance: stackInstance,
  }

  return <ModalStackContext.Provider value={value}>{children}</ModalStackContext.Provider>
}
