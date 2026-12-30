import { test } from '@japa/runner'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { ModalStackProvider } from '../../src/client/react/modal_stack_provider.tsx'
import { ModalRoot } from '../../src/client/react/modal_root.tsx'
import { ModalLink, type ModalLinkProps } from '../../src/client/react/modal_link.tsx'
import { Modal, type ModalProps } from '../../src/client/react/modal.tsx'
import { Deferred } from '../../src/client/react/deferred.tsx'
import { HeadlessModal } from '../../src/client/react/headless_modal.tsx'
import { useModalStack } from '../../src/client/react/context.ts'
import { useModalContainer } from '../../src/client/react/modal_container_context.ts'
import useModal from '../../src/client/react/use_modal.ts'
import { putConfig, resetConfig } from '../../src/client/core/config.ts'
import type { HttpClientLike } from '../../src/client/core/open.ts'
import type { PageInfo } from '../../src/client/react/types.ts'

/** Esc as the browser hands it to the top-most <dialog>: happy-dom does not derive it from the key. */
function pressEsc() {
  const dialogs = document.querySelectorAll('dialog')
  fireEvent(dialogs[dialogs.length - 1], new Event('cancel', { cancelable: true }))
}

/** A page component that renders as a modal and exposes a close button. */
function ShowUser(props: { name?: string }) {
  return (
    <Modal>
      {({ close }) => (
        <div>
          <span>User: {props.name}</span>
          <button type="button" onClick={close}>
            close-modal
          </button>
        </div>
      )}
    </Modal>
  )
}

/** A modal page exposing reloadable props and validation errors via useModal(). */
function UserForm() {
  const modal = useModal()!
  return (
    <Modal>
      <div>
        <span>count: {String(modal.props.count ?? 0)}</span>
        {modal.errors.email ? <span>error: {modal.errors.email}</span> : null}
        <button type="button" onClick={() => modal.reload()}>
          reload
        </button>
      </div>
    </Modal>
  )
}

function clientReturning(modal: unknown): HttpClientLike {
  return { request: () => Promise.resolve({ data: { props: { modal } } }) }
}

const basePage: PageInfo = { component: 'users/index', url: '/users', version: '1', props: {} }

function renderApp(options: {
  page?: PageInfo
  client?: HttpClientLike
  navigate?: (url: string) => void
  prefetchNavigate?: (url: string, options?: { cacheFor?: number }) => void
  ui?: React.ReactNode
  component?: React.ComponentType<any>
  resolve?: (name: string) => Promise<React.ComponentType<any>>
}) {
  const client =
    options.client ?? clientReturning({ component: 'users/show', props: {}, key: 'k1' })
  const Component = options.component ?? ShowUser
  const resolve = options.resolve ?? (async () => Component)
  return render(
    <ModalStackProvider
      httpClient={client}
      resolveComponent={resolve as never}
      navigate={options.navigate}
      prefetchNavigate={options.prefetchNavigate}
    >
      {options.ui}
      <ModalRoot usePageHook={() => options.page ?? basePage} />
    </ModalStackProvider>
  )
}

test.group('react | ModalLink + ModalRoot', (group) => {
  group.each.teardown(() => cleanup())

  test('opens a modal when the link is clicked', async ({ assert }) => {
    renderApp({
      client: clientReturning({ component: 'users/show', props: { name: 'Jane' }, key: 'k1' }),
      ui: <ModalLink href="/users/1">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))

    assert.isNotNull(await screen.findByText('User: Jane'))
  })

  test('resolves a component exported as an ES module ({ default })', async ({ assert }) => {
    renderApp({
      client: clientReturning({ component: 'users/show', props: { name: 'Mod' }, key: 'k1' }),
      resolve: async () => ({ default: ShowUser }) as never,
      ui: <ModalLink href="/users/1">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))

    assert.isNotNull(await screen.findByText('User: Mod'))
  })

  test('useModal().close() removes the modal from the stack', async ({ assert }) => {
    renderApp({
      client: clientReturning({ component: 'users/show', props: { name: 'Jane' }, key: 'k1' }),
      ui: <ModalLink href="/users/1">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))
    await screen.findByText('User: Jane')

    fireEvent.click(screen.getByText('close-modal'))
    await waitFor(() => assert.isNull(screen.queryByText('User: Jane')))
  })

  test('closes on Escape', async ({ assert }) => {
    renderApp({
      client: clientReturning({ component: 'users/show', props: { name: 'Jane' }, key: 'k1' }),
      ui: <ModalLink href="/users/1">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))
    await screen.findByText('User: Jane')

    pressEsc()
    await waitFor(() => assert.isNull(screen.queryByText('User: Jane')))
  })
})

test.group('react | deep-link (page props modal)', (group) => {
  group.each.teardown(() => cleanup())

  test('renders a modal present in the page props and navigates on close', async ({ assert }) => {
    const visited: string[] = []
    const app = (page: PageInfo) => (
      <ModalStackProvider
        httpClient={clientReturning(null)}
        resolveComponent={async () => ShowUser as never}
        navigate={(url) => void visited.push(url)}
      >
        <ModalRoot usePageHook={() => page} />
      </ModalStackProvider>
    )
    const modal = {
      component: 'users/show',
      props: { name: 'Deep' },
      key: 'deep1',
      redirectUrl: '/users',
    }
    const { rerender } = render(app({ ...basePage, url: '/users/1', props: { modal } }))
    await screen.findByText('User: Deep')

    fireEvent.click(screen.getByText('close-modal'))
    assert.deepEqual(visited, ['/users'])
    // The visit may still fail: the modal goes when the page does.
    assert.isNotNull(screen.queryByText('User: Deep'))

    rerender(app(basePage))
    await waitFor(() => assert.isNull(screen.queryByText('User: Deep')))
  })

  test('a re-rendered deep-link modal updates in place (no duplicate)', async ({ assert }) => {
    function Harness({ getPage }: { getPage: () => PageInfo }) {
      return (
        <ModalStackProvider
          httpClient={clientReturning({ component: 'users/show', props: {}, key: 'x' })}
          resolveComponent={async () => ShowUser as never}
        >
          <ModalRoot usePageHook={getPage} />
        </ModalStackProvider>
      )
    }

    let page: PageInfo = {
      component: 'users/index',
      url: '/m/new',
      props: { modal: { component: 'users/show', props: { name: 'A' }, key: 'k1', baseUrl: '/m' } },
    }
    const { rerender } = render(<Harness getPage={() => page} />)
    await screen.findByText('User: A')

    // Validation redirect-back: same component + baseUrl, NEW key + errors.
    page = {
      component: 'users/index',
      url: '/m/new',
      props: {
        modal: { component: 'users/show', props: { name: 'A' }, key: 'k2', baseUrl: '/m' },
        errors: { name: 'Required' },
      },
    }
    rerender(<Harness getPage={() => page} />)

    await waitFor(() =>
      assert.equal((document.querySelectorAll('.im-dialog') as ArrayLike<unknown>).length, 1)
    )
  })

  test('navigating to a page without a modal closes the open modal', async ({ assert }) => {
    function Harness({ getPage }: { getPage: () => PageInfo }) {
      return (
        <ModalStackProvider
          httpClient={clientReturning({ component: 'users/show', props: {}, key: 'x' })}
          resolveComponent={async () => ShowUser as never}
        >
          <ModalRoot usePageHook={getPage} />
        </ModalStackProvider>
      )
    }

    let page: PageInfo = {
      component: 'modal_demo',
      url: '/m/new',
      props: { modal: { component: 'users/show', props: { name: 'A' }, key: 'k1', baseUrl: '/m' } },
    }
    const { rerender } = render(<Harness getPage={() => page} />)
    await screen.findByText('User: A')

    // Navigate to a page without a modal (e.g. a successful submit redirect).
    page = { component: 'modal_demo', url: '/m', props: {} }
    rerender(<Harness getPage={() => page} />)

    await waitFor(() =>
      assert.equal((document.querySelectorAll('.im-dialog') as ArrayLike<unknown>).length, 0)
    )
  })

  test('an instant visit that carries the modal forward does not re-open it', async ({
    assert,
  }) => {
    function Harness({ getPage }: { getPage: () => PageInfo }) {
      return (
        <ModalStackProvider
          httpClient={clientReturning({ component: 'users/show', props: {}, key: 'x' })}
          resolveComponent={async () => ShowUser as never}
        >
          <ModalRoot usePageHook={getPage} />
        </ModalStackProvider>
      )
    }

    let page: PageInfo = {
      component: 'users/index',
      url: '/m/new',
      props: { modal: { component: 'users/show', props: { name: 'A' }, key: 'k1', baseUrl: '/m' } },
    }
    const { rerender } = render(<Harness getPage={() => page} />)
    await screen.findByText('User: A')

    /**
     * Inertia v3 instant visit: the destination page is rendered with the shared
     * props of the page we came from, so the SAME modal payload (same key) rides
     * along to a different URL. It must not be adopted as a new modal.
     */
    page = {
      component: 'users/index',
      url: '/other',
      props: { modal: { component: 'users/show', props: { name: 'A' }, key: 'k1', baseUrl: '/m' } },
    }
    rerender(<Harness getPage={() => page} />)

    await waitFor(() =>
      assert.equal((document.querySelectorAll('.im-dialog') as ArrayLike<unknown>).length, 0)
    )
  })

  test('a genuine modal on a new URL is still adopted after a navigation', async ({ assert }) => {
    function Harness({ getPage }: { getPage: () => PageInfo }) {
      return (
        <ModalStackProvider
          httpClient={clientReturning({ component: 'users/show', props: {}, key: 'x' })}
          resolveComponent={async () => ShowUser as never}
        >
          <ModalRoot usePageHook={getPage} />
        </ModalStackProvider>
      )
    }

    let page: PageInfo = {
      component: 'users/index',
      url: '/m/new',
      props: { modal: { component: 'users/show', props: { name: 'A' }, key: 'k1', baseUrl: '/m' } },
    }
    const { rerender } = render(<Harness getPage={() => page} />)
    await screen.findByText('User: A')

    // Different URL AND a server-minted key: a real second deep link.
    page = {
      component: 'users/index',
      url: '/m/other',
      props: { modal: { component: 'users/show', props: { name: 'B' }, key: 'k2', baseUrl: '/m' } },
    }
    rerender(<Harness getPage={() => page} />)

    assert.isNotNull(await screen.findByText('User: B'))
  })
})

test.group('react | forms & reload', (group) => {
  group.each.teardown(() => cleanup())

  test('exposes validation errors via useModal().errors', async ({ assert }) => {
    renderApp({
      component: UserForm,
      page: {
        ...basePage,
        props: {
          modal: { component: 'users/form', props: {}, key: 'k1' },
          errors: { email: 'Required' },
        },
      },
    })

    assert.isNotNull(await screen.findByText('error: Required'))
  })

  test('useModal().reload() re-fetches and updates the modal props', async ({ assert }) => {
    let calls = 0
    const client: HttpClientLike = {
      request: () => {
        calls += 1
        return Promise.resolve({
          data: {
            props: { modal: { component: 'users/form', props: { count: calls }, key: 'k1' } },
          },
        })
      },
    }

    renderApp({
      component: UserForm,
      client,
      ui: <ModalLink href="/users/1/form">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))
    assert.isNotNull(await screen.findByText('count: 1'))

    fireEvent.click(screen.getByText('reload'))
    assert.isNotNull(await screen.findByText('count: 2'))
  })
})

test.group('react | nested, slideover & event bus', (group) => {
  group.each.teardown(() => cleanup())

  test('opens a modal from within a modal (stacked)', async ({ assert }) => {
    function ModalA() {
      return (
        <Modal>
          <ModalLink href="/b">open-b</ModalLink>
        </Modal>
      )
    }
    function ModalB() {
      return (
        <Modal>
          <span>Modal B</span>
        </Modal>
      )
    }

    const client: HttpClientLike = {
      request: ({ url }) =>
        Promise.resolve({
          data: {
            props: {
              modal: url.includes('/b')
                ? { component: 'mod/b', props: {}, key: 'kb' }
                : { component: 'mod/a', props: {}, key: 'ka' },
            },
          },
        }),
    }

    renderApp({
      client,
      resolve: async (name) => (name === 'mod/b' ? ModalB : ModalA),
      ui: <ModalLink href="/a">open-a</ModalLink>,
    })

    fireEvent.click(screen.getByText('open-a'))
    fireEvent.click(await screen.findByText('open-b'))

    assert.isNotNull(await screen.findByText('Modal B'))
    assert.isNotNull(screen.queryByText('open-b')) // parent modal still mounted
  })

  test('opens as a slideover when slideover is set', async ({ assert }) => {
    const { container } = renderApp({
      client: clientReturning({ component: 'users/show', props: { name: 'S' }, key: 'k1' }),
      ui: (
        <ModalLink href="/users/1" slideover>
          open
        </ModalLink>
      ),
    })

    fireEvent.click(screen.getByText('open'))
    await screen.findByText('User: S')
    assert.isNotNull(
      (container as { querySelector(s: string): unknown }).querySelector('.im-slideover')
    )
  })

  test('emits events from a modal to a ModalLink listener (event bus)', async ({ assert }) => {
    let received: unknown = null
    function Emitter() {
      const modal = useModal()!
      return (
        <Modal>
          <button type="button" onClick={() => modal.emit('saved', 'hi')}>
            do-save
          </button>
        </Modal>
      )
    }

    renderApp({
      component: Emitter,
      client: clientReturning({ component: 'm', props: {}, key: 'k1' }),
      ui: (
        <ModalLink href="/m" onSaved={(value: unknown) => (received = value)}>
          open
        </ModalLink>
      ),
    })

    fireEvent.click(screen.getByText('open'))
    fireEvent.click(await screen.findByText('do-save'))

    assert.equal(received, 'hi')
  })

  test('ModalLink uses the latest event-bus listener after a re-render', async ({ assert }) => {
    const received: string[] = []
    function Emitter() {
      const modal = useModal()!
      return (
        <Modal>
          <button type="button" onClick={() => modal.emit('saved')}>
            do-save
          </button>
        </Modal>
      )
    }
    function Harness({ handler }: { handler: () => void }) {
      return (
        <ModalStackProvider
          httpClient={clientReturning({ component: 'm', props: {}, key: 'k1' })}
          resolveComponent={async () => Emitter as never}
        >
          <ModalLink href="/m" onSaved={handler}>
            open
          </ModalLink>
          <ModalRoot usePageHook={() => basePage} />
        </ModalStackProvider>
      )
    }

    const { rerender } = render(<Harness handler={() => received.push('first')} />)
    // Swap the listener before opening the modal.
    rerender(<Harness handler={() => received.push('second')} />)

    fireEvent.click(screen.getByText('open'))
    fireEvent.click(await screen.findByText('do-save'))

    assert.deepEqual(received, ['second'])
  })
})

test.group('react | local modals', (group) => {
  group.each.teardown(() => cleanup())

  test('opens a local modal with props, without a server request', async ({ assert }) => {
    let requested = false
    const client: HttpClientLike = {
      request: () => {
        requested = true
        return Promise.resolve({ data: { props: {} } })
      },
    }

    function LocalPage() {
      const { visitModal } = useModalStack()
      return (
        <div>
          <button
            type="button"
            onClick={() => visitModal('#confirm', { props: { message: 'Sure?' } })}
          >
            open-local
          </button>
          <Modal name="confirm">
            {({ props, close }) => (
              <div>
                <span>msg: {String(props.message)}</span>
                <button type="button" onClick={close}>
                  x
                </button>
              </div>
            )}
          </Modal>
        </div>
      )
    }

    renderApp({ client, ui: <LocalPage /> })

    fireEvent.click(screen.getByText('open-local'))
    assert.isNotNull(await screen.findByText('msg: Sure?'))
    assert.isFalse(requested)

    fireEvent.click(screen.getByText('x'))
    await waitFor(() => assert.isNull(screen.queryByText('msg: Sure?')))
  })
})

test.group('react | deferred props', (group) => {
  group.each.teardown(() => cleanup())

  test('<Deferred> shows fallback, then loads the prop via a sparse reload', async ({ assert }) => {
    function Stats() {
      const modal = useModal()!
      return <span>visits: {String((modal.props.stats as any)?.visits)}</span>
    }
    function WithDeferred() {
      return (
        <Modal>
          <Deferred data="stats" fallback={<span>loading-stats</span>}>
            <Stats />
          </Deferred>
        </Modal>
      )
    }

    // The open returns the modal without `stats` (deferred); the reload that
    // targets modal.props.stats returns it.
    const client: HttpClientLike = {
      request: ({ headers }) => {
        const partial = headers['X-Inertia-Partial-Data'] ?? ''
        const modal = partial.includes('modal.props.stats')
          ? { component: 'm', props: { stats: { visits: 5 } }, key: 'k1' }
          : {
              component: 'm',
              props: { user: { id: 1 } },
              key: 'k1',
              deferred: { default: ['stats'] },
            }
        return Promise.resolve({ data: { props: { modal } } })
      },
    }

    renderApp({
      component: WithDeferred,
      client,
      ui: <ModalLink href="/m">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))
    // The deferred prop is absent on open, then loaded via the sparse reload.
    assert.isNotNull(await screen.findByText('visits: 5'))
  })
})

test.group('react | headless', (group) => {
  group.each.teardown(() => cleanup())

  test('<HeadlessModal> renders custom UI with the modal instance and closes', async ({
    assert,
  }) => {
    function Custom() {
      return (
        <HeadlessModal>
          {(modal) => (
            <div data-custom>
              <span>custom: {String(modal.props.name)}</span>
              <button type="button" onClick={modal.close}>
                x
              </button>
            </div>
          )}
        </HeadlessModal>
      )
    }

    renderApp({
      component: Custom,
      client: clientReturning({ component: 'm', props: { name: 'Grace' }, key: 'k1' }),
      ui: <ModalLink href="/m">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))
    assert.isNotNull(await screen.findByText('custom: Grace'))

    fireEvent.click(screen.getByText('x'))
    await waitFor(() => assert.isNull(screen.queryByText('custom: Grace')))
  })
})

test.group('react | prefetch', (group) => {
  group.each.teardown(() => cleanup())

  test('emits onPrefetching then onPrefetched around a prefetch', async ({ assert }) => {
    const events: string[] = []
    renderApp({
      client: clientReturning({ component: 'm', props: {}, key: 'k1' }),
      ui: (
        <ModalLink
          href="/m"
          prefetch="mount"
          onPrefetching={() => events.push('start')}
          onPrefetched={() => events.push('done')}
        >
          Open
        </ModalLink>
      ),
    })

    await waitFor(() => assert.deepEqual(events, ['start', 'done']))
  })

  test('prefetch on mount serves the open from cache (single request)', async ({ assert }) => {
    let calls = 0
    const client: HttpClientLike = {
      request: () => {
        calls += 1
        return Promise.resolve({
          data: { props: { modal: { component: 'm', props: { name: 'Pre' }, key: 'k1' } } },
        })
      },
    }

    renderApp({
      client,
      ui: (
        <ModalLink href="/m" prefetch="mount">
          Open
        </ModalLink>
      ),
    })

    // Wait for the mount prefetch to populate the cache.
    await waitFor(() => assert.equal(calls, 1))

    fireEvent.click(screen.getByText('Open'))
    assert.isNotNull(await screen.findByText('User: Pre'))
    assert.equal(calls, 1) // open reused the prefetched response
  })
})

test.group('react | close behaviors', (group) => {
  group.each.teardown(() => cleanup())

  test('closing fires onClose then onAfterLeave and removes the modal', async ({ assert }) => {
    const events: string[] = []
    renderApp({
      client: clientReturning({ component: 'users/show', props: { name: 'L' }, key: 'k1' }),
      ui: (
        <ModalLink
          href="/m"
          onClose={() => events.push('close')}
          onAfterLeave={() => events.push('afterLeave')}
        >
          open
        </ModalLink>
      ),
    })

    fireEvent.click(screen.getByText('open'))
    await screen.findByText('User: L')

    fireEvent.click(screen.getByText('close-modal'))
    await waitFor(() => assert.isNull(screen.queryByText('User: L')))

    // Deferred removal: onClose on close(), onAfterLeave once the entry is removed.
    assert.deepEqual(events, ['close', 'afterLeave'])
  })

  test('closeButton={false} hides the close button', async ({ assert }) => {
    function NoButton() {
      return <Modal closeButton={false}>body</Modal>
    }
    const { container } = renderApp({
      component: NoButton,
      client: clientReturning({ component: 'm', props: {}, key: 'k1' }),
      ui: <ModalLink href="/m">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))
    await screen.findByText('body')
    assert.isNull(container.querySelector('.im-close-button'))
  })

  test('global putConfig hides the close button for that modal type', async ({ assert }) => {
    putConfig('modal.closeButton', false)
    try {
      const { container } = renderApp({
        client: clientReturning({ component: 'users/show', props: { name: 'X' }, key: 'k1' }),
        ui: <ModalLink href="/m">Open</ModalLink>,
      })
      fireEvent.click(screen.getByText('Open'))
      await screen.findByText('User: X')
      assert.isNull(container.querySelector('.im-close-button'))
    } finally {
      resetConfig()
    }
  })

  test('clicking the backdrop closes the modal by default', async ({ assert }) => {
    const { container } = renderApp({
      client: clientReturning({ component: 'users/show', props: { name: 'B' }, key: 'k1' }),
      ui: <ModalLink href="/m">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))
    await screen.findByText('User: B')

    fireEvent.click(container.querySelector('.im-dialog')!)
    await waitFor(() => assert.isNull(screen.queryByText('User: B')))
  })

  test('closeExplicitly blocks Esc and backdrop, but the close button still closes', async ({
    assert,
  }) => {
    const { container } = renderApp({
      client: clientReturning({ component: 'users/show', props: { name: 'B' }, key: 'k1' }),
      ui: (
        <ModalLink href="/m" config={{ closeExplicitly: true }}>
          Open
        </ModalLink>
      ),
    })

    fireEvent.click(screen.getByText('Open'))
    await screen.findByText('User: B')

    pressEsc()
    fireEvent.click(container.querySelector('.im-dialog')!)
    assert.isNotNull(screen.queryByText('User: B')) // still open

    fireEvent.click(screen.getByText('close-modal'))
    await waitFor(() => assert.isNull(screen.queryByText('User: B')))
  })

  test('Esc closes only the top modal in a stack', async ({ assert }) => {
    function ModalA() {
      return (
        <Modal>
          <ModalLink href="/b">open-b</ModalLink>
        </Modal>
      )
    }
    function ModalB() {
      return (
        <Modal>
          <span>Modal B</span>
        </Modal>
      )
    }
    const client: HttpClientLike = {
      request: ({ url }) =>
        Promise.resolve({
          data: {
            props: {
              modal: url.includes('/b')
                ? { component: 'mod/b', props: {}, key: 'kb' }
                : { component: 'mod/a', props: {}, key: 'ka' },
            },
          },
        }),
    }

    renderApp({
      client,
      resolve: async (name) => (name === 'mod/b' ? ModalB : ModalA),
      ui: <ModalLink href="/a">open-a</ModalLink>,
    })

    fireEvent.click(screen.getByText('open-a'))
    fireEvent.click(await screen.findByText('open-b'))
    await screen.findByText('Modal B')

    pressEsc()
    await waitFor(() => assert.isNull(screen.queryByText('Modal B'))) // top closed
    assert.isNotNull(screen.queryByText('open-b')) // parent still open

    pressEsc()
    await waitFor(() => assert.isNull(screen.queryByText('open-b'))) // parent closed
  })
})

test.group('react | presentation & helpers', (group) => {
  group.each.teardown(() => cleanup())

  test('applies the maxWidth token and panelClasses from ModalLink config', async ({ assert }) => {
    const { container } = renderApp({
      client: clientReturning({ component: 'users/show', props: { name: 'P' }, key: 'k1' }),
      ui: (
        <ModalLink href="/m" config={{ maxWidth: 'lg', panelClasses: 'custom-panel' }}>
          Open
        </ModalLink>
      ),
    })

    fireEvent.click(screen.getByText('Open'))
    await screen.findByText('User: P')
    const panel = container.querySelector('.im-panel')!
    assert.isTrue(panel.classList.contains('im-max-w-lg'))
    assert.isTrue(panel.classList.contains('custom-panel'))
  })

  test('the <Modal> page can declare its own presentation', async ({ assert }) => {
    function SlideoverPage() {
      return (
        <Modal slideover maxWidth="lg">
          <span>Body</span>
        </Modal>
      )
    }
    const { container } = renderApp({
      component: SlideoverPage,
      client: clientReturning({ component: 'm', props: {}, key: 'k1' }),
      ui: <ModalLink href="/m">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))
    await screen.findByText('Body')
    assert.isNotNull(container.querySelector('.im-slideover'))
    assert.isNotNull(container.querySelector('.im-panel.im-max-w-lg'))
  })

  test("the opener's config overrides the <Modal> presentation props", async ({ assert }) => {
    function SlideoverPage() {
      return (
        <Modal slideover>
          <span>Body</span>
        </Modal>
      )
    }
    const { container } = renderApp({
      component: SlideoverPage,
      client: clientReturning({ component: 'm', props: {}, key: 'k1' }),
      ui: (
        <ModalLink href="/m" config={{ slideover: false }}>
          Open
        </ModalLink>
      ),
    })

    fireEvent.click(screen.getByText('Open'))
    await screen.findByText('Body')
    assert.isNull(container.querySelector('.im-slideover'))
  })

  test('navigate mode opens the route as a full page instead of a modal', async ({ assert }) => {
    let navigatedTo: string | null = null
    let requested = false
    const client: HttpClientLike = {
      request: () => {
        requested = true
        return Promise.resolve({ data: { props: {} } })
      },
    }

    renderApp({
      client,
      navigate: (url) => (navigatedTo = url),
      ui: (
        <ModalLink href="/notes/new" navigate>
          New
        </ModalLink>
      ),
    })

    fireEvent.click(screen.getByText('New'))

    assert.equal(navigatedTo, '/notes/new')
    assert.isFalse(requested) // no modal request issued
    assert.isNull(document.querySelector('dialog.im-dialog'))
  })

  test('navigate mode turned on by putConfig after mount is honoured', async ({ assert }) => {
    let navigatedTo: string | null = null
    let requested = false
    const client: HttpClientLike = {
      request: () => {
        requested = true
        return Promise.resolve({ data: { props: {} } })
      },
    }

    // The link mounts with navigate off — the global default arrives afterwards,
    // and `putConfig` cannot re-render it, so the click has to read it fresh.
    renderApp({
      client,
      navigate: (url) => (navigatedTo = url),
      ui: <ModalLink href="/notes/new">New</ModalLink>,
    })

    putConfig('navigate', true)
    try {
      fireEvent.click(screen.getByText('New'))

      assert.equal(navigatedTo, '/notes/new')
      assert.isFalse(requested)
    } finally {
      resetConfig()
    }
  })

  test('prefetching a navigate link warms the navigate cache, not the modal cache', async ({
    assert,
  }) => {
    const warmed: Array<{ url: string; cacheFor?: number }> = []
    let requested = false
    const client: HttpClientLike = {
      request: () => {
        requested = true
        return Promise.resolve({ data: { props: {} } })
      },
    }

    renderApp({
      client,
      navigate: () => {},
      prefetchNavigate: (url, options) => warmed.push({ url, cacheFor: options?.cacheFor }),
      ui: (
        <ModalLink href="/notes/new" navigate prefetch="mount" cacheFor={1234}>
          New
        </ModalLink>
      ),
    })

    await waitFor(() => assert.lengthOf(warmed, 1))
    assert.deepEqual(warmed[0], { url: '/notes/new', cacheFor: 1234 })

    // The modal cache is never read by a navigating click, so filling it would
    // spend a request the click then discards and pays for again.
    assert.isFalse(requested)
  })

  test('prefetching a non-navigate link still fills the modal cache', async ({ assert }) => {
    const warmed: string[] = []
    let calls = 0
    const client: HttpClientLike = {
      request: () => {
        calls += 1
        return Promise.resolve({
          data: { props: { modal: { component: 'users/show', props: {}, key: 'k1' } } },
        })
      },
    }

    renderApp({
      client,
      prefetchNavigate: (url) => warmed.push(url),
      ui: (
        <ModalLink href="/users/1" prefetch="mount">
          Open
        </ModalLink>
      ),
    })

    await waitFor(() => assert.equal(calls, 1))
    assert.isEmpty(warmed)

    fireEvent.click(screen.getByText('Open'))

    assert.isNotNull(await screen.findByText(/User:/))
    assert.equal(calls, 1) // open reused the prefetched response
  })

  test('getParentModal / getChildModal navigate the stack', async ({ assert }) => {
    function ModalA() {
      const m = useModal()!
      return (
        <Modal>
          <ModalLink href="/b">open-b</ModalLink>
          <span>A-child:{m.getChildModal() ? 'yes' : 'no'}</span>
        </Modal>
      )
    }
    function ModalB() {
      const m = useModal()!
      return (
        <Modal>
          <span>B-parent:{String(m.getParentModal()?.props.tag ?? 'none')}</span>
        </Modal>
      )
    }
    const client: HttpClientLike = {
      request: ({ url }) =>
        Promise.resolve({
          data: {
            props: {
              modal: url.includes('/b')
                ? { component: 'mod/b', props: {}, key: 'kb' }
                : { component: 'mod/a', props: { tag: 'A' }, key: 'ka' },
            },
          },
        }),
    }

    renderApp({
      client,
      resolve: async (name) => (name === 'mod/b' ? ModalB : ModalA),
      ui: <ModalLink href="/a">open-a</ModalLink>,
    })

    fireEvent.click(screen.getByText('open-a'))
    fireEvent.click(await screen.findByText('open-b'))

    assert.isNotNull(await screen.findByText('B-parent:A')) // child sees parent's props
    assert.isNotNull(await screen.findByText('A-child:yes')) // parent sees the child
  })

  test('closeAll() closes every open modal in the stack', async ({ assert }) => {
    function ModalA() {
      const { closeAll } = useModalStack()
      return (
        <Modal>
          <span>Modal A</span>
          <ModalLink href="/b">open-b</ModalLink>
          <button type="button" onClick={closeAll}>
            close-all
          </button>
        </Modal>
      )
    }
    function ModalB() {
      return (
        <Modal>
          <span>Modal B</span>
        </Modal>
      )
    }
    const client: HttpClientLike = {
      request: ({ url }) =>
        Promise.resolve({
          data: {
            props: {
              modal: url.includes('/b')
                ? { component: 'mod/b', props: {}, key: 'kb' }
                : { component: 'mod/a', props: {}, key: 'ka' },
            },
          },
        }),
    }

    renderApp({
      client,
      resolve: async (name) => (name === 'mod/b' ? ModalB : ModalA),
      ui: <ModalLink href="/a">open-a</ModalLink>,
    })

    fireEvent.click(screen.getByText('open-a'))
    fireEvent.click(await screen.findByText('open-b'))
    await screen.findByText('Modal B')

    fireEvent.click(screen.getByText('close-all'))
    await waitFor(() => {
      assert.isNull(screen.queryByText('Modal A'))
      assert.isNull(screen.queryByText('Modal B'))
    })
  })
})

test.group('react | error handling', (group) => {
  group.each.teardown(() => cleanup())

  // A response without props.modal (e.g. a 404 from findOrFail, an auth redirect).
  const nonModalClient: HttpClientLike = { request: () => Promise.resolve({ data: { props: {} } }) }

  test('a failed open logs to the console by default', async ({ assert }) => {
    const original = console.error
    const logs: string[] = []
    console.error = (...args: unknown[]) => logs.push(String(args[0]))
    try {
      renderApp({ client: nonModalClient, ui: <ModalLink href="/x">Open</ModalLink> })
      fireEvent.click(screen.getByText('Open'))
      await waitFor(() => assert.isTrue(logs.some((l) => l.includes('Failed to open modal'))))
    } finally {
      console.error = original
    }
  })

  test('onError overrides the default console log', async ({ assert }) => {
    const original = console.error
    const logs: string[] = []
    console.error = (...args: unknown[]) => logs.push(String(args[0]))
    let errored = false
    try {
      renderApp({
        client: nonModalClient,
        ui: (
          <ModalLink href="/x" onError={() => (errored = true)}>
            Open
          </ModalLink>
        ),
      })
      fireEvent.click(screen.getByText('Open'))
      await waitFor(() => assert.isTrue(errored))
      assert.isFalse(logs.some((l) => l.includes('Failed to open modal')))
    } finally {
      console.error = original
    }
  })

  test('a followed redirect (e.g. auth) navigates instead of logging', async ({ assert }) => {
    let navigatedTo: string | null = null
    const redirectClient: HttpClientLike = {
      request: () =>
        Promise.resolve({
          data: { component: 'login', version: '1', url: '/login', props: {} },
          redirected: true,
          url: '/login',
        }),
    }
    const original = console.error
    const logs: string[] = []
    console.error = (...args: unknown[]) => logs.push(String(args[0]))
    try {
      renderApp({
        client: redirectClient,
        navigate: (url) => (navigatedTo = url),
        ui: <ModalLink href="/x">Open</ModalLink>,
      })
      fireEvent.click(screen.getByText('Open'))
      await waitFor(() => assert.equal(navigatedTo, '/login'))
      assert.isFalse(logs.some((l) => l.includes('Failed to open modal')))
    } finally {
      console.error = original
    }
  })
})

test.group('react | portal container', (group) => {
  group.each.teardown(() => cleanup())

  test('useModalContainer() returns the panel of the enclosing <Modal>', async ({ assert }) => {
    function ContainerProbe() {
      const container = useModalContainer()
      return <span data-testid="probe">{container ? (container.className ?? '') : 'null'}</span>
    }
    function Page() {
      return (
        <Modal>
          <ContainerProbe />
        </Modal>
      )
    }

    renderApp({
      client: clientReturning({ component: 'users/show', props: {}, key: 'k1' }),
      component: Page,
      ui: <ModalLink href="/users/1">Open</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open'))
    await waitFor(() =>
      assert.match(screen.getByTestId('probe').textContent ?? '', /(^|\s)im-panel(\s|$)/)
    )
    // The panel is a descendant of the <dialog>, so a popover portaled here
    // inherits the top-layer.
    const probe = document.querySelector('[data-testid="probe"]')
    assert.isNotNull(probe?.closest('dialog'))
  })

  test('useModalContainer() returns null when used outside a <Modal>', ({ assert }) => {
    let seen: HTMLElement | null | undefined
    function Probe() {
      seen = useModalContainer()
      return null
    }
    render(<Probe />)
    assert.isNull(seen ?? null)
  })

  test('stacked modals: inner useModalContainer() resolves to the inner <dialog>', async ({
    assert,
  }) => {
    function InnerProbe() {
      const container = useModalContainer()
      const index = container?.closest('dialog')?.getAttribute('data-modal-index') ?? 'null'
      return <span data-testid="inner-probe">{index}</span>
    }
    function Inner() {
      return (
        <Modal>
          <InnerProbe />
        </Modal>
      )
    }
    function Outer() {
      return (
        <Modal>
          <ModalLink href="/users/2">Open inner</ModalLink>
        </Modal>
      )
    }

    // First open returns the outer, subsequent opens return the inner.
    let calls = 0
    const client: HttpClientLike = {
      request: () =>
        Promise.resolve({
          data: {
            props: {
              modal: {
                component: calls++ === 0 ? 'outer' : 'inner',
                props: {},
                key: `k${calls}`,
              },
            },
          },
        }),
    }

    renderApp({
      client,
      resolve: async (name) => (name === 'inner' ? Inner : Outer) as never,
      ui: <ModalLink href="/users/1">Open outer</ModalLink>,
    })

    fireEvent.click(screen.getByText('Open outer'))
    await screen.findByText('Open inner')

    fireEvent.click(screen.getByText('Open inner'))
    // The inner modal has index=1 in the stack; the outer index=0.
    await waitFor(() => assert.equal(screen.getByTestId('inner-probe').textContent, '1'))
  })
})

test.group('react | closing contract', (group) => {
  group.each.teardown(() => {
    cleanup()
    resetConfig()
  })

  /** Opens a link modal whose page is `<Modal {...props}>`; `log` records its callbacks. */
  async function openWith(
    props: Partial<ModalProps> | ((log: string[]) => Partial<ModalProps>),
    link: Partial<ModalLinkProps> = {}
  ) {
    const log: string[] = []
    const given = typeof props === 'function' ? props(log) : props
    function Page() {
      return (
        <Modal onClose={() => log.push('onClose')} {...given}>
          {({ close }) => (
            <>
              <span>body</span>
              <input type="file" aria-label="file" />
              <button type="button" onClick={close}>
                close-prop
              </button>
              <button type="button" onClick={() => close({ force: true })}>
                force
              </button>
            </>
          )}
        </Modal>
      )
    }
    renderApp({
      component: Page,
      ui: (
        <ModalLink
          href="/m"
          onClose={() => log.push('opener onClose')}
          onAfterLeave={() => log.push('onAfterLeave')}
          {...link}
        >
          open
        </ModalLink>
      ),
    })
    fireEvent.click(screen.getByText('open'))
    await screen.findByText('body')
    return { log, dialog: document.querySelector('dialog')! }
  }
  const isOpen = () => screen.queryByText('body') !== null

  test('every way out asks onBeforeClose once, and force does not', async ({ assert }) => {
    const { log, dialog } = await openWith((entries) => ({
      onBeforeClose: () => {
        entries.push('onBeforeClose')
        return false
      },
    }))
    const ways: Record<string, () => void> = {
      button: () => fireEvent.click(document.querySelector('.im-close-button')!),
      prop: () => fireEvent.click(screen.getByText('close-prop')),
      esc: pressEsc,
      backdrop: () => fireEvent.click(dialog),
    }
    for (const [name, leave] of Object.entries(ways)) {
      log.length = 0
      leave()
      assert.deepEqual(log, ['onBeforeClose'], name)
      assert.isTrue(isOpen(), name)
    }

    log.length = 0
    fireEvent.click(screen.getByText('force'))
    await waitFor(() => assert.isFalse(isOpen()))
    assert.deepEqual(log, ['onClose', 'opener onClose', 'onAfterLeave'])
  })

  test('<Modal onClose> runs when the page closes it by itself', async ({ assert }) => {
    const { log } = await openWith({})
    fireEvent.click(screen.getByText('close-prop'))
    await waitFor(() => assert.isFalse(isOpen()))
    assert.deepEqual(log, ['onClose', 'opener onClose', 'onAfterLeave'])
  })

  test('the browser closing the <dialog> by itself is asked too', async ({ assert }) => {
    let allow = false
    const { dialog } = await openWith({ onBeforeClose: () => allow })
    dialog.close()
    assert.isTrue(dialog.open)

    allow = true
    dialog.close()
    await waitFor(() => assert.isFalse(isOpen()))
  })

  test('closeExplicitly holds even when the browser closes the <dialog>', async ({ assert }) => {
    const { dialog } = await openWith({ closeExplicitly: true })
    dialog.close()
    assert.isTrue(dialog.open)
    assert.isTrue(isOpen())
  })

  test('a cancel from inside (a file picker) is not for the modal', async ({ assert }) => {
    await openWith({})
    fireEvent(
      screen.getByLabelText('file'),
      new Event('cancel', { bubbles: true, cancelable: true })
    )
    assert.isTrue(isOpen())
  })

  test('closeAll() stops at the first refusal, keeping what is under it', async ({ assert }) => {
    let stack: ReturnType<typeof useModalStack>
    const page = (name: string, refuse = false) =>
      function Page() {
        stack = useModalStack()
        return <Modal onBeforeClose={() => !refuse}>{name}</Modal>
      }
    const pages = { bottom: page('bottom'), middle: page('middle', true), top: page('top') }
    renderApp({
      client: {
        request: async ({ url }) => ({
          data: { props: { modal: { component: url.slice(1), props: {}, key: url } } },
        }),
      },
      resolve: async (name) => pages[name as keyof typeof pages],
      ui: Object.keys(pages).map((name) => (
        <ModalLink key={name} href={`/${name}`}>
          {`open ${name}`}
        </ModalLink>
      )),
    })
    for (const name of Object.keys(pages)) {
      fireEvent.click(screen.getByText(`open ${name}`))
      await screen.findByText(name)
    }

    act(() => stack.closeAll())
    await waitFor(() => assert.isNull(screen.queryByText('top')))
    assert.isNotNull(screen.queryByText('middle'))
    assert.isNotNull(screen.queryByText('bottom'))
  })

  test('an onClose that throws still closes the modal and takes its history entry back', async ({
    assert,
    cleanup,
  }) => {
    const { go } = window.history
    const travelled: unknown[] = []
    window.history.go = (delta) => void travelled.push(delta)
    cleanup(() => void (window.history.go = go))
    let close: () => void
    function Page() {
      close = useModal()!.close
      return (
        <Modal
          onClose={() => {
            throw new Error('from the app')
          }}
        >
          content
        </Modal>
      )
    }
    renderApp({
      client: {
        request: async () => ({
          data: { props: { modal: { component: 'page', props: {}, key: 'k1' } } },
        }),
      },
      resolve: async () => Page,
      ui: (
        <ModalLink href="/page" history>
          open
        </ModalLink>
      ),
    })
    fireEvent.click(screen.getByText('open'))
    await screen.findByText('content')

    assert.throws(() => act(() => close()), 'from the app')
    await waitFor(() => assert.isNull(screen.queryByText('content')))
    assert.deepEqual(travelled, [-1])
  })

  test('closing a modal under another one keeps the one on top', async ({ assert }) => {
    let stack: ReturnType<typeof useModalStack>
    const page = (name: string) =>
      function Page() {
        stack = useModalStack()
        return <Modal>{name}</Modal>
      }
    const pages = { under: page('under'), over: page('over') }
    renderApp({
      client: {
        request: async ({ url }) => ({
          data: { props: { modal: { component: url.slice(1), props: {}, key: url } } },
        }),
      },
      resolve: async (name) => pages[name as keyof typeof pages],
      ui: Object.keys(pages).map((name) => (
        <ModalLink key={name} href={`/${name}`}>
          {`open ${name}`}
        </ModalLink>
      )),
    })
    for (const name of Object.keys(pages)) {
      fireEvent.click(screen.getByText(`open ${name}`))
      await screen.findByText(name)
    }

    act(() => stack.close('/under'))
    await waitFor(() => assert.isNull(screen.queryByText('under')))
    assert.isNotNull(screen.queryByText('over'))
    assert.isTrue(document.querySelector('dialog')!.open)
  })

  test('names the dialog and its close button', async ({ assert }) => {
    const { dialog } = await openWith({
      'closeLabel': 'Fechar',
      'aria-labelledby': 'title',
      'aria-describedby': 'text',
      'aria-label': 'Edit',
    })
    assert.equal(dialog.getAttribute('aria-labelledby'), 'title')
    assert.equal(dialog.getAttribute('aria-describedby'), 'text')
    assert.equal(dialog.getAttribute('aria-label'), 'Edit')
    assert.isNotNull(screen.queryByRole('button', { name: 'Fechar' }))
  })

  test('putConfig sets the defaults of closing, position and label', async ({ assert }) => {
    putConfig({ slideover: { closeLabel: 'Fechar', closeOnClickOutside: false } })
    putConfig('slideover.position', 'left')
    const { dialog } = await openWith({ slideover: true })
    assert.isTrue(dialog.classList.contains('im-position-left'))
    assert.isNotNull(screen.queryByRole('button', { name: 'Fechar' }))
    fireEvent.click(dialog)
    assert.isTrue(isOpen())

    putConfig('slideover.closeExplicitly', true)
    cleanup()
    await openWith({ slideover: true })
    pressEsc()
    assert.isTrue(isOpen())
  })

  test('the opener and the page win over putConfig', async ({ assert }) => {
    putConfig('modal.closeExplicitly', true)
    await openWith({}, { config: { closeExplicitly: false } })
    pressEsc()
    await waitFor(() => assert.isFalse(isOpen()))
  })

  test('the close button comes after the content', async ({ assert }) => {
    const { dialog } = await openWith({})
    const focusable = [...dialog.querySelectorAll('input, button')]
    assert.isTrue(focusable.at(-1)!.classList.contains('im-close-button'))
  })
})

test.group('react | opening and the page', (group) => {
  group.each.teardown(() => cleanup())

  test('an opening still on its way when the page is left does not show', async ({ assert }) => {
    let answer!: (response: { data: unknown }) => void
    const errors: unknown[] = []
    const client: HttpClientLike = { request: () => new Promise((resolve) => (answer = resolve)) }
    const app = (page: PageInfo) => (
      <ModalStackProvider httpClient={client} resolveComponent={async () => ShowUser as never}>
        <ModalLink href="/m" onError={(error) => errors.push(error)}>
          {({ loading }) => (loading ? 'loading' : 'open')}
        </ModalLink>
        <ModalRoot usePageHook={() => page} />
      </ModalStackProvider>
    )
    const { rerender } = render(app(basePage))
    fireEvent.click(screen.getByText('open'))
    await screen.findByText('loading')

    rerender(app({ ...basePage, url: '/other' }))
    answer({ data: { props: { modal: { component: 'm', props: { name: 'Late' }, key: 'k' } } } })

    await screen.findByText('open')
    assert.isNull(screen.queryByText('User: Late'))
    assert.deepEqual(errors, [])
  })

  test('a refused form that comes back spelled another way keeps the modal', async ({ assert }) => {
    const app = (url: string, errors?: object) => (
      <ModalStackProvider
        httpClient={clientReturning({ component: 'm', props: { name: 'Jane' }, key: 'k' })}
        resolveComponent={async () => ShowUser as never}
      >
        <ModalLink href="/m">open</ModalLink>
        <ModalRoot
          usePageHook={(
            (page) => () =>
              page
          )({ ...basePage, url, props: errors ? { errors } : {} })}
        />
      </ModalStackProvider>
    )
    const { rerender } = render(app('/users?roles[]=a'))
    fireEvent.click(screen.getByText('open'))
    await screen.findByText('User: Jane')

    rerender(app('/users?roles%5B0%5D=a', { name: 'too short' }))
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.isNotNull(screen.queryByText('User: Jane'))

    rerender(app('/users?roles%5B0%5D=b'))
    await waitFor(() => assert.isNull(screen.queryByText('User: Jane')))
  })
})

test.group('react | a component that does not load', (group) => {
  let logged: unknown[][]
  let stack: ReturnType<typeof useModalStack>
  group.each.setup(() => {
    const original = console.error
    logged = []
    console.error = (...args: unknown[]) => void logged.push(args)
    return () => {
      console.error = original
      cleanup()
    }
  })

  function Probe() {
    stack = useModalStack()
    return null
  }
  const lost = new Error('Failed to fetch dynamically imported module')
  const answer = { component: 'm', props: { name: 'Jane' }, key: 'k' }
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 10)))

  const ways: Record<string, () => any> = {
    'is rejected': () => Promise.reject(lost),
    'throws': () => {
      throw lost
    },
    'finds nothing': async () => undefined,
  }
  for (const [way, resolve] of Object.entries(ways)) {
    test(`from a link, when the resolver ${way}, it is a failed open`, async ({ assert }) => {
      const events: string[] = []
      const entries = window.history.length
      renderApp({
        client: clientReturning(answer),
        resolve,
        ui: (
          <>
            <Probe />
            <ModalLink
              href="/m"
              history
              onSuccess={() => events.push('success')}
              onError={() => events.push('error')}
              onAfterLeave={() => events.push('left')}
            >
              open
            </ModalLink>
          </>
        ),
      })
      fireEvent.click(screen.getByText('open'))
      await settle()

      assert.deepEqual(events, ['error'])
      assert.lengthOf(stack.stack, 0)
      assert.equal(window.history.length, entries)
      assert.lengthOf(logged, 0)
    })

    test(`with the page, when the resolver ${way}, the page is left usable`, async ({ assert }) => {
      renderApp({
        page: { ...basePage, props: { modal: { ...answer, redirectUrl: '/users' } } },
        client: clientReturning({ ...answer, component: 'other', key: 'k2' }),
        resolve: (name) => (name === 'm' ? resolve() : Promise.resolve(ShowUser)),
        ui: (
          <>
            <Probe />
            <ModalLink href="/other">open</ModalLink>
          </>
        ),
      })
      await settle()

      assert.lengthOf(stack.stack, 0)
      assert.lengthOf(logged, 1)
      assert.include(String(logged[0][0]), 'Failed to open modal')

      fireEvent.click(screen.getByText('open'))
      assert.isNotNull(await screen.findByText('User: Jane'))
    })
  }

  test('visitModal() rejects, and logs when there is no handler', async ({ assert }) => {
    renderApp({ client: clientReturning(answer), resolve: ways['is rejected'], ui: <Probe /> })
    await act(() => assert.rejects(() => stack.visitModal('/m'), lost.message))

    assert.lengthOf(stack.stack, 0)
    assert.lengthOf(logged, 1)
    assert.equal(logged[0][1], lost)
  })

  test('the link is loading until the component is there', async ({ assert }) => {
    let load!: (component: typeof ShowUser) => void
    const component = new Promise<typeof ShowUser>((resolve) => (load = resolve))
    const events: string[] = []
    renderApp({
      client: clientReturning(answer),
      resolve: () => component,
      ui: (
        <ModalLink href="/m" onSuccess={() => events.push('success')}>
          {({ loading }) => (loading ? 'loading' : 'open')}
        </ModalLink>
      ),
    })
    fireEvent.click(screen.getByText('open'))
    await settle()
    assert.isNotNull(screen.queryByText('loading'))
    assert.deepEqual(events, [])

    load(ShowUser)
    await screen.findByText('User: Jane')
    assert.isNotNull(screen.queryByText('open'))
    assert.deepEqual(events, ['success'])
  })

  test('leaving the page frees the link, though the component never comes', async ({ assert }) => {
    const events: string[] = []
    const fails: ((error: Error) => void)[] = []
    const resolve = () => new Promise((_, fail) => fails.push(fail))
    const client = clientReturning(answer)
    const app = (page: PageInfo) => (
      <ModalStackProvider httpClient={client} resolveComponent={resolve as never}>
        <ModalLink
          href="/m"
          onSuccess={() => events.push('success')}
          onError={() => events.push('error')}
        >
          {({ loading }) => (loading ? 'loading' : 'open')}
        </ModalLink>
        <ModalRoot usePageHook={() => page} />
      </ModalStackProvider>
    )
    const { rerender } = render(app(basePage))
    fireEvent.click(screen.getByText('open'))
    await settle()
    assert.isNotNull(screen.queryByText('loading'))

    rerender(app({ ...basePage, url: '/other' }))
    await settle()
    assert.isNotNull(screen.queryByText('open'))
    // Too late for anyone: it must not become an unhandled rejection either.
    fails[0](lost)
    await settle()
    assert.deepEqual(events, [])
    assert.lengthOf(logged, 0)

    fireEvent.click(screen.getByText('open'))
    await settle()
    assert.isNotNull(screen.queryByText('loading'))
    assert.lengthOf(fails, 2)
  })

  for (const outcome of ['loads', 'fails']) {
    for (const opener of ['a link', 'the page']) {
      test(`from ${opener}, left before the component ${outcome}, it is cancelled`, async ({
        assert,
      }) => {
        const events: string[] = []
        const settlers: (() => void)[] = []
        const resolve = () =>
          new Promise((done, fail) =>
            settlers.push(() => (outcome === 'loads' ? done(ShowUser) : fail(lost)))
          )
        const client = clientReturning(answer)
        const app = (page: PageInfo) => (
          <ModalStackProvider httpClient={client} resolveComponent={resolve as never}>
            <Probe />
            <ModalLink
              href="/m"
              onSuccess={() => events.push('success')}
              onError={() => events.push('error')}
            >
              open
            </ModalLink>
            <ModalRoot usePageHook={() => page} />
          </ModalStackProvider>
        )
        const props = opener === 'the page' ? { modal: answer } : {}
        const { rerender } = render(app({ ...basePage, props }))
        if (opener === 'a link') fireEvent.click(screen.getByText('open'))
        await settle()
        assert.isNotEmpty(settlers)

        rerender(app({ ...basePage, url: '/other' }))
        settlers.forEach((it) => it())
        await settle()

        assert.lengthOf(stack.stack, 0)
        assert.isNull(screen.queryByText('User: Jane'))
        assert.deepEqual(events, [])
        assert.lengthOf(logged, 0)
      })
    }
  }
})
