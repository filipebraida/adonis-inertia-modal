import { test } from '@japa/runner'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import {
  defineComponent,
  h,
  nextTick,
  reactive,
  type Component as VueComponent,
  type VNode,
} from 'vue'

import { createModalContext, modal as modalPlugin } from '../../src/client/vue/plugin.ts'
import { ModalRoot } from '../../src/client/vue/modal_root.ts'
import { ModalLink } from '../../src/client/vue/modal_link.ts'
import { Modal } from '../../src/client/vue/modal.ts'
import { Deferred } from '../../src/client/vue/deferred.ts'
import { HeadlessModal } from '../../src/client/vue/headless_modal.ts'
import { useModalStack } from '../../src/client/vue/context.ts'
import { useModalContainer } from '../../src/client/vue/modal_container_context.ts'
import useModal, { type UseModalReturn } from '../../src/client/vue/use_modal.ts'
import { putConfig, resetConfig } from '../../src/client/core/config.ts'
import type { HttpClientLike } from '../../src/client/core/open.ts'
import type { PageInfo } from '../../src/client/vue/types.ts'

/** Esc as the browser hands it to the top-most <dialog>: happy-dom does not derive it from the key. */
function pressEsc() {
  const dialogs = document.querySelectorAll('dialog')
  dialogs[dialogs.length - 1].dispatchEvent(new Event('cancel', { cancelable: true }))
}

/** A page component that renders as a modal and exposes a close button. */
const ShowUser = defineComponent({
  props: { name: { type: String, required: false } },
  setup(props) {
    return () =>
      h(Modal, null, {
        default: ({ close }: { close: () => void }) =>
          h('div', [
            h('span', `User: ${props.name}`),
            h('button', { type: 'button', onClick: close }, 'close-modal'),
          ]),
      })
  },
})

/** A modal page exposing reloadable props and validation errors via useModal(). */
const UserForm = defineComponent({
  setup() {
    const modal = useModal()
    return () =>
      h(Modal, null, {
        default: () =>
          h('div', [
            h('span', `count: ${String(modal.value?.props.count ?? 0)}`),
            modal.value?.errors.email ? h('span', `error: ${modal.value.errors.email}`) : null,
            h('button', { type: 'button', onClick: () => modal.value?.reload() }, 'reload'),
          ]),
      })
  },
})

function clientReturning(modalPayload: unknown): HttpClientLike {
  return { request: () => Promise.resolve({ data: { props: { modal: modalPayload } } }) }
}

const wrappers: VueWrapper[] = []

function mountApp(options: {
  page?: PageInfo
  client?: HttpClientLike
  navigate?: (url: string) => void
  prefetchNavigate?: (url: string, options?: { cacheFor?: number }) => void
  ui?: () => VNode
  component?: VueComponent
  resolve?: (name: string) => Promise<VueComponent>
}): { wrapper: VueWrapper; page: PageInfo } {
  const client =
    options.client ?? clientReturning({ component: 'users/show', props: {}, key: 'k1' })
  const Component = options.component ?? ShowUser
  const resolve = options.resolve ?? (async () => Component)
  const page = reactive<PageInfo>(
    options.page ?? { component: 'users/index', url: '/users', version: '1', props: {} }
  )

  const Root = defineComponent({
    setup() {
      return () =>
        h('div', [options.ui ? options.ui() : null, h(ModalRoot, { usePageHook: () => page })])
    },
  })

  const wrapper = mount(Root, {
    attachTo: document.body,
    global: {
      plugins: [
        [
          modalPlugin,
          {
            httpClient: client,
            resolveComponent: resolve,
            navigate: options.navigate,
            prefetchNavigate: options.prefetchNavigate,
          },
        ],
      ],
    },
  })
  wrappers.push(wrapper)
  return { wrapper, page }
}

async function tick(times = 6) {
  for (let i = 0; i < times; i++) {
    await flushPromises()
    await nextTick()
  }
}

function clickText(wrapper: VueWrapper, text: string) {
  const el = wrapper.findAll('a, button').find((w) => w.text().trim() === text)
  if (!el) throw new Error(`no clickable element with text "${text}"`)
  return el.trigger('click')
}

test.group('vue | ModalLink + ModalRoot', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('opens a modal when the link is clicked', async ({ assert }) => {
    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: { name: 'Jane' }, key: 'k1' }),
      ui: () => h(ModalLink, { href: '/users/1' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()

    assert.include(wrapper.text(), 'User: Jane')
  })

  test('resolves a component exported as an ES module ({ default })', async ({ assert }) => {
    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: { name: 'Mod' }, key: 'k1' }),
      resolve: async () => ({ default: ShowUser }) as never,
      ui: () => h(ModalLink, { href: '/users/1' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()

    assert.include(wrapper.text(), 'User: Mod')
  })

  test('opens the native <dialog> after mount (open=true)', async ({ assert }) => {
    // Regression: the initial open must run after the dialog ref is attached
    // (onMounted), not from an immediate watcher that fires pre-mount and is
    // skipped — which left the dialog rendered but never shown (open=false).
    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: { name: 'Jane' }, key: 'k1' }),
      ui: () => h(ModalLink, { href: '/users/1' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()

    const dialog = document.querySelector('dialog.im-dialog') as HTMLDialogElement | null
    assert.isNotNull(dialog)
    assert.isTrue(dialog!.open)
  })

  test('useModal().close() removes the modal from the stack', async ({ assert }) => {
    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: { name: 'Jane' }, key: 'k1' }),
      ui: () => h(ModalLink, { href: '/users/1' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()
    assert.include(wrapper.text(), 'User: Jane')

    await clickText(wrapper, 'close-modal')
    await tick()
    assert.notInclude(wrapper.text(), 'User: Jane')
  })

  test('closes on Escape', async ({ assert }) => {
    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: { name: 'Jane' }, key: 'k1' }),
      ui: () => h(ModalLink, { href: '/users/1' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()

    pressEsc()
    await tick()
    assert.notInclude(wrapper.text(), 'User: Jane')
  })
})

test.group('vue | deep-link (page props modal)', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('renders a modal present in the page props and navigates on close', async ({ assert }) => {
    const visited: string[] = []
    const { wrapper, page } = mountApp({
      page: {
        component: 'users/index',
        url: '/users/1',
        version: '1',
        props: {
          modal: {
            component: 'users/show',
            props: { name: 'Deep' },
            key: 'deep1',
            redirectUrl: '/users',
          },
        },
      },
      navigate: (url) => void visited.push(url),
    })

    await tick()
    assert.include(wrapper.text(), 'User: Deep')

    await clickText(wrapper, 'close-modal')
    await tick()
    assert.deepEqual(visited, ['/users'])
    // The visit may still fail: the modal goes when the page does.
    assert.include(wrapper.text(), 'User: Deep')

    Object.assign(page, { url: '/users', props: {} })
    await tick()
    assert.notInclude(wrapper.text(), 'User: Deep')
  })

  test('a re-rendered deep-link modal updates in place (no duplicate)', async ({ assert }) => {
    const { wrapper, page } = mountApp({
      page: {
        component: 'users/index',
        url: '/m/new',
        version: '1',
        props: {
          modal: { component: 'users/show', props: { name: 'A' }, key: 'k1', baseUrl: '/m' },
        },
      },
    })

    await tick()
    assert.include(wrapper.text(), 'User: A')

    // Validation redirect-back: same component + baseUrl, NEW key + errors.
    page.props = {
      modal: { component: 'users/show', props: { name: 'A' }, key: 'k2', baseUrl: '/m' },
      errors: { name: 'Required' },
    }
    await tick()

    assert.equal(document.querySelectorAll('.im-dialog').length, 1)
  })

  test('navigating to a page without a modal closes the open modal', async ({ assert }) => {
    const { page } = mountApp({
      page: {
        component: 'modal_demo',
        url: '/m/new',
        version: '1',
        props: {
          modal: { component: 'users/show', props: { name: 'A' }, key: 'k1', baseUrl: '/m' },
        },
      },
    })

    await tick()
    assert.equal(document.querySelectorAll('.im-dialog').length, 1)

    // Navigate to a page without a modal (e.g. a successful submit redirect).
    page.component = 'modal_demo'
    page.url = '/m'
    page.props = {}
    await tick()

    assert.equal(document.querySelectorAll('.im-dialog').length, 0)
  })

  test('an instant visit that carries the modal forward does not re-open it', async ({
    assert,
  }) => {
    const { page } = mountApp({
      page: {
        component: 'users/index',
        url: '/m/new',
        version: '1',
        props: {
          modal: { component: 'users/show', props: { name: 'A' }, key: 'k1', baseUrl: '/m' },
        },
      },
    })

    await tick()
    assert.equal(document.querySelectorAll('.im-dialog').length, 1)

    /**
     * Inertia v3 instant visit: the destination page is rendered with the shared
     * props of the page we came from, so the SAME modal payload (same key) rides
     * along to a different URL. It must not be adopted as a new modal.
     */
    page.url = '/other'
    page.props = {
      modal: { component: 'users/show', props: { name: 'A' }, key: 'k1', baseUrl: '/m' },
    }
    await tick()

    assert.equal(document.querySelectorAll('.im-dialog').length, 0)
  })

  test('a genuine modal on a new URL is still adopted after a navigation', async ({ assert }) => {
    const { wrapper, page } = mountApp({
      page: {
        component: 'users/index',
        url: '/m/new',
        version: '1',
        props: {
          modal: { component: 'users/show', props: { name: 'A' }, key: 'k1', baseUrl: '/m' },
        },
      },
    })

    await tick()
    assert.include(wrapper.text(), 'User: A')

    // Different URL AND a server-minted key: a real second deep link.
    page.url = '/m/other'
    page.props = {
      modal: { component: 'users/show', props: { name: 'B' }, key: 'k2', baseUrl: '/m' },
    }
    await tick()

    assert.include(wrapper.text(), 'User: B')
  })
})

test.group('vue | forms & reload', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('exposes validation errors via useModal().errors', async ({ assert }) => {
    const { wrapper } = mountApp({
      component: UserForm,
      page: {
        component: 'users/index',
        url: '/users',
        version: '1',
        props: {
          modal: { component: 'users/form', props: {}, key: 'k1' },
          errors: { email: 'Required' },
        },
      },
    })

    await tick()
    assert.include(wrapper.text(), 'error: Required')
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

    const { wrapper } = mountApp({
      component: UserForm,
      client,
      ui: () => h(ModalLink, { href: '/users/1/form' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()
    assert.include(wrapper.text(), 'count: 1')

    await clickText(wrapper, 'reload')
    await tick()
    assert.include(wrapper.text(), 'count: 2')
  })
})

test.group('vue | nested, slideover & event bus', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('opens a modal from within a modal (stacked)', async ({ assert }) => {
    const ModalA = defineComponent({
      setup() {
        return () =>
          h(Modal, null, {
            default: () => h(ModalLink, { href: '/b' }, { default: () => 'open-b' }),
          })
      },
    })
    const ModalB = defineComponent({
      setup() {
        return () => h(Modal, null, { default: () => h('span', 'Modal B') })
      },
    })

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

    const { wrapper } = mountApp({
      client,
      resolve: async (name) => (name === 'mod/b' ? ModalB : ModalA),
      ui: () => h(ModalLink, { href: '/a' }, { default: () => 'open-a' }),
    })

    await clickText(wrapper, 'open-a')
    await tick()
    await clickText(wrapper, 'open-b')
    await tick()

    assert.include(wrapper.text(), 'Modal B')
    assert.include(wrapper.text(), 'open-b') // parent modal still mounted
  })

  test('opens as a slideover when slideover is set', async ({ assert }) => {
    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: { name: 'S' }, key: 'k1' }),
      ui: () => h(ModalLink, { href: '/users/1', slideover: true }, { default: () => 'open' }),
    })

    await clickText(wrapper, 'open')
    await tick()

    assert.isNotNull(document.querySelector('.im-slideover'))
  })

  test('emits events from a modal to a ModalLink listener (event bus)', async ({ assert }) => {
    let received: unknown = null
    const Emitter = defineComponent({
      setup() {
        const modal = useModal()
        return () =>
          h(Modal, null, {
            default: () =>
              h(
                'button',
                { type: 'button', onClick: () => modal.value?.emit('saved', 'hi') },
                'do-save'
              ),
          })
      },
    })

    const { wrapper } = mountApp({
      component: Emitter,
      client: clientReturning({ component: 'm', props: {}, key: 'k1' }),
      ui: () =>
        h(
          ModalLink,
          { href: '/m', onSaved: (value: unknown) => (received = value) },
          { default: () => 'open' }
        ),
    })

    await clickText(wrapper, 'open')
    await tick()
    await clickText(wrapper, 'do-save')
    await tick()

    assert.equal(received, 'hi')
  })
})

test.group('vue | local modals', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('opens a local modal with props, without a server request', async ({ assert }) => {
    let requested = false
    const client: HttpClientLike = {
      request: () => {
        requested = true
        return Promise.resolve({ data: { props: {} } })
      },
    }

    const LocalPage = defineComponent({
      setup() {
        const { visitModal } = useModalStack()
        return () =>
          h('div', [
            h(
              'button',
              {
                type: 'button',
                onClick: () => visitModal('#confirm', { props: { message: 'Sure?' } }),
              },
              'open-local'
            ),
            h(
              Modal,
              { name: 'confirm' },
              {
                default: ({
                  props,
                  close,
                }: {
                  props: Record<string, unknown>
                  close: () => void
                }) =>
                  h('div', [
                    h('span', `msg: ${String(props.message)}`),
                    h('button', { type: 'button', onClick: close }, 'x'),
                  ]),
              }
            ),
          ])
      },
    })

    const { wrapper } = mountApp({ client, component: LocalPage, ui: () => h(LocalPage) })

    await clickText(wrapper, 'open-local')
    await tick()
    assert.include(wrapper.text(), 'msg: Sure?')
    assert.isFalse(requested)

    await clickText(wrapper, 'x')
    await tick()
    assert.notInclude(wrapper.text(), 'msg: Sure?')

    // The same <Modal> serves the next openings.
    for (const opening of ['second', 'third']) {
      await clickText(wrapper, 'open-local')
      await tick()
      await wrapper.find('.im-close-button').trigger('click')
      await tick()
      assert.notInclude(wrapper.text(), 'msg: Sure?', opening)
    }
  })

  test('a page that only defines a local modal can still be scrolled', async ({ assert }) => {
    const { wrapper } = mountApp({
      ui: () =>
        h('div', [
          h(ModalLink, { href: '#confirm' }, { default: () => 'open' }),
          h(Modal, { name: 'confirm' }, { default: () => 'Sure?' }),
        ]),
    })
    await tick()
    assert.equal(document.body.style.overflow, '')

    await clickText(wrapper, 'open')
    await tick()
    assert.equal(document.body.style.overflow, 'hidden')

    pressEsc()
    await tick()
    assert.equal(document.body.style.overflow, '')
  })
})

test.group('vue | deferred props', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('<Deferred> shows fallback, then loads the prop via a sparse reload', async ({ assert }) => {
    const WithDeferred = defineComponent({
      setup() {
        const modal = useModal()
        return () =>
          h(Modal, null, {
            default: () =>
              h(
                Deferred,
                { data: 'stats' },
                {
                  default: () =>
                    h('span', `visits: ${String((modal.value?.props.stats as any)?.visits)}`),
                  fallback: () => h('span', 'loading-stats'),
                }
              ),
          })
      },
    })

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

    const { wrapper } = mountApp({
      component: WithDeferred,
      client,
      ui: () => h(ModalLink, { href: '/m' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick(10)

    assert.include(wrapper.text(), 'visits: 5')
  })
})

test.group('vue | headless', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('<HeadlessModal> renders custom UI with the modal instance and closes', async ({
    assert,
  }) => {
    // A real modal page declares the props it receives, so the server prop
    // `name` is consumed here and not passed through to <HeadlessModal>.
    const Custom = defineComponent({
      props: { name: { type: String, required: false } },
      setup() {
        return () =>
          h(HeadlessModal, null, {
            default: (modal: { props: Record<string, unknown>; close: () => void }) =>
              h('div', [
                h('span', `custom: ${String(modal.props.name)}`),
                h('button', { type: 'button', onClick: modal.close }, 'x'),
              ]),
          })
      },
    })

    const { wrapper } = mountApp({
      component: Custom,
      client: clientReturning({ component: 'm', props: { name: 'Grace' }, key: 'k1' }),
      ui: () => h(ModalLink, { href: '/m' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()
    assert.include(wrapper.text(), 'custom: Grace')

    await clickText(wrapper, 'x')
    await tick()
    assert.notInclude(wrapper.text(), 'custom: Grace')
  })
})

test.group('vue | prefetch & close behaviors', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('closing fires close then afterLeave and removes the modal', async ({ assert }) => {
    const events: string[] = []
    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: { name: 'L' }, key: 'k1' }),
      ui: () =>
        h(
          ModalLink,
          {
            href: '/m',
            onClose: () => events.push('close'),
            onAfterLeave: () => events.push('afterLeave'),
          },
          { default: () => 'open' }
        ),
    })

    await clickText(wrapper, 'open')
    await tick()
    assert.include(wrapper.text(), 'User: L')

    await clickText(wrapper, 'close-modal')
    await tick()

    assert.notInclude(wrapper.text(), 'User: L')
    assert.deepEqual(events, ['close', 'afterLeave'])
  })

  test('global putConfig hides the close button for that modal type', async ({ assert }) => {
    putConfig('modal.closeButton', false)
    try {
      const { wrapper } = mountApp({
        client: clientReturning({ component: 'users/show', props: { name: 'X' }, key: 'k1' }),
        ui: () => h(ModalLink, { href: '/m' }, { default: () => 'Open' }),
      })
      await clickText(wrapper, 'Open')
      await tick()
      assert.include(wrapper.text(), 'User: X')
      assert.isNull(document.querySelector('.im-close-button'))
    } finally {
      resetConfig()
    }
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

    const { wrapper } = mountApp({
      client,
      ui: () => h(ModalLink, { href: '/m', prefetch: 'mount' }, { default: () => 'Open' }),
    })

    await tick()
    assert.equal(calls, 1)

    await clickText(wrapper, 'Open')
    await tick()
    assert.include(wrapper.text(), 'User: Pre')
    assert.equal(calls, 1) // open reused the prefetched response
  })

  test('clicking the backdrop closes the modal by default', async ({ assert }) => {
    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: { name: 'B' }, key: 'k1' }),
      ui: () => h(ModalLink, { href: '/m' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()
    assert.include(wrapper.text(), 'User: B')

    await wrapper.find('.im-dialog').trigger('click')
    await tick()
    assert.notInclude(wrapper.text(), 'User: B')
  })

  test('closeExplicitly blocks Esc and backdrop, but the close button still closes', async ({
    assert,
  }) => {
    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: { name: 'B' }, key: 'k1' }),
      ui: () =>
        h(ModalLink, { href: '/m', config: { closeExplicitly: true } }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()
    assert.include(wrapper.text(), 'User: B')

    pressEsc()
    await wrapper.find('.im-dialog').trigger('click')
    await tick()
    assert.include(wrapper.text(), 'User: B') // still open

    await clickText(wrapper, 'close-modal')
    await tick()
    assert.notInclude(wrapper.text(), 'User: B')
  })
})

test.group('vue | presentation & helpers', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('applies the maxWidth token and panelClasses from ModalLink config', async ({ assert }) => {
    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: { name: 'P' }, key: 'k1' }),
      ui: () =>
        h(
          ModalLink,
          { href: '/m', config: { maxWidth: 'lg', panelClasses: 'custom-panel' } },
          { default: () => 'Open' }
        ),
    })

    await clickText(wrapper, 'Open')
    await tick()
    const panel = document.querySelector('.im-panel')!
    assert.isTrue(panel.classList.contains('im-max-w-lg'))
    assert.isTrue(panel.classList.contains('custom-panel'))
  })

  test('the <Modal> page can declare its own presentation', async ({ assert }) => {
    const SlideoverPage = defineComponent({
      setup() {
        return () =>
          h(Modal, { slideover: true, maxWidth: 'lg' }, { default: () => h('span', 'Body') })
      },
    })
    const { wrapper } = mountApp({
      component: SlideoverPage,
      client: clientReturning({ component: 'm', props: {}, key: 'k1' }),
      ui: () => h(ModalLink, { href: '/m' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()
    assert.isNotNull(document.querySelector('.im-slideover'))
    assert.isNotNull(document.querySelector('.im-panel.im-max-w-lg'))
  })

  test("the opener's config overrides the <Modal> presentation props", async ({ assert }) => {
    const SlideoverPage = defineComponent({
      setup() {
        return () => h(Modal, { slideover: true }, { default: () => h('span', 'Body') })
      },
    })
    const { wrapper } = mountApp({
      component: SlideoverPage,
      client: clientReturning({ component: 'm', props: {}, key: 'k1' }),
      ui: () =>
        h(ModalLink, { href: '/m', config: { slideover: false } }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()
    assert.isNull(document.querySelector('.im-slideover'))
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

    const { wrapper } = mountApp({
      client,
      navigate: (url) => (navigatedTo = url),
      ui: () => h(ModalLink, { href: '/notes/new', navigate: true }, { default: () => 'New' }),
    })

    await clickText(wrapper, 'New')
    await tick()

    assert.equal(navigatedTo, '/notes/new')
    assert.isFalse(requested)
    assert.isNull(document.querySelector('dialog.im-dialog'))
  })

  test('navigate mode turned on by putConfig after mount is honoured', async ({ assert }) => {
    let navigatedTo: string | null = null
    const client: HttpClientLike = {
      request: () =>
        Promise.resolve({
          data: { props: { modal: { component: 'users/show', props: {}, key: 'k1' } } },
        }),
    }

    // `prefetch: 'mount'` makes the link read the mode while still off, which is
    // what a cached read would freeze. The global default arrives afterwards and
    // cannot re-render the link, so the click has to read it fresh.
    const { wrapper } = mountApp({
      client,
      navigate: (url) => (navigatedTo = url),
      ui: () => h(ModalLink, { href: '/notes/new', prefetch: 'mount' }, { default: () => 'New' }),
    })

    await tick()

    putConfig('navigate', true)
    try {
      await clickText(wrapper, 'New')
      await tick()

      assert.equal(navigatedTo, '/notes/new')
      assert.isNull(document.querySelector('dialog.im-dialog')) // navigated, no modal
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

    mountApp({
      client,
      navigate: () => {},
      prefetchNavigate: (url, options) => warmed.push({ url, cacheFor: options?.cacheFor }),
      ui: () =>
        h(
          ModalLink,
          { href: '/notes/new', navigate: true, prefetch: 'mount', cacheFor: 1234 },
          { default: () => 'New' }
        ),
    })

    await tick()

    assert.lengthOf(warmed, 1)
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

    const { wrapper } = mountApp({
      client,
      prefetchNavigate: (url) => warmed.push(url),
      ui: () => h(ModalLink, { href: '/users/1', prefetch: 'mount' }, { default: () => 'Open' }),
    })

    await tick()

    assert.equal(calls, 1)
    assert.isEmpty(warmed)

    await clickText(wrapper, 'Open')
    await tick()

    assert.equal(calls, 1) // open reused the prefetched response
  })

  test('getParentModal / getChildModal navigate the stack', async ({ assert }) => {
    const ModalA = defineComponent({
      setup() {
        const m = useModal()
        return () =>
          h(Modal, null, {
            default: () =>
              h('div', [
                h(ModalLink, { href: '/b' }, { default: () => 'open-b' }),
                h('span', `A-child:${m.value?.getChildModal() ? 'yes' : 'no'}`),
              ]),
          })
      },
    })
    const ModalB = defineComponent({
      setup() {
        const m = useModal()
        return () =>
          h(Modal, null, {
            default: () =>
              h('span', `B-parent:${String(m.value?.getParentModal()?.props.tag ?? 'none')}`),
          })
      },
    })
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

    const { wrapper } = mountApp({
      client,
      resolve: async (name) => (name === 'mod/b' ? ModalB : ModalA),
      ui: () => h(ModalLink, { href: '/a' }, { default: () => 'open-a' }),
    })

    await clickText(wrapper, 'open-a')
    await tick()
    await clickText(wrapper, 'open-b')
    await tick()

    assert.include(wrapper.text(), 'B-parent:A')
    assert.include(wrapper.text(), 'A-child:yes')
  })

  test('closeAll() closes every open modal in the stack', async ({ assert }) => {
    const ModalA = defineComponent({
      setup() {
        const { closeAll } = useModalStack()
        return () =>
          h(Modal, null, {
            default: () =>
              h('div', [
                h('span', 'Modal A'),
                h(ModalLink, { href: '/b' }, { default: () => 'open-b' }),
                h('button', { type: 'button', onClick: closeAll }, 'close-all'),
              ]),
          })
      },
    })
    const ModalB = defineComponent({
      setup() {
        return () => h(Modal, null, { default: () => h('span', 'Modal B') })
      },
    })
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

    const { wrapper } = mountApp({
      client,
      resolve: async (name) => (name === 'mod/b' ? ModalB : ModalA),
      ui: () => h(ModalLink, { href: '/a' }, { default: () => 'open-a' }),
    })

    await clickText(wrapper, 'open-a')
    await tick()
    await clickText(wrapper, 'open-b')
    await tick()
    assert.include(wrapper.text(), 'Modal B')

    await clickText(wrapper, 'close-all')
    await tick()
    assert.notInclude(wrapper.text(), 'Modal A')
    assert.notInclude(wrapper.text(), 'Modal B')
  })
})

test.group('vue | error handling', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  const nonModalClient: HttpClientLike = { request: () => Promise.resolve({ data: { props: {} } }) }

  test('a failed open logs to the console by default', async ({ assert }) => {
    const original = console.error
    const logs: string[] = []
    console.error = (...args: unknown[]) => logs.push(String(args[0]))
    try {
      const { wrapper } = mountApp({
        client: nonModalClient,
        ui: () => h(ModalLink, { href: '/x' }, { default: () => 'Open' }),
      })
      await clickText(wrapper, 'Open')
      await tick()
      assert.isTrue(logs.some((l) => l.includes('Failed to open modal')))
    } finally {
      console.error = original
    }
  })

  test('@error overrides the default console log', async ({ assert }) => {
    const original = console.error
    const logs: string[] = []
    console.error = (...args: unknown[]) => logs.push(String(args[0]))
    let errored = false
    try {
      const { wrapper } = mountApp({
        client: nonModalClient,
        ui: () =>
          h(ModalLink, { href: '/x', onError: () => (errored = true) }, { default: () => 'Open' }),
      })
      await clickText(wrapper, 'Open')
      await tick()
      assert.isTrue(errored)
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
      const { wrapper } = mountApp({
        client: redirectClient,
        navigate: (url) => (navigatedTo = url),
        ui: () => h(ModalLink, { href: '/x' }, { default: () => 'Open' }),
      })
      await clickText(wrapper, 'Open')
      await tick()
      assert.equal(navigatedTo, '/login')
      assert.isFalse(logs.some((l) => l.includes('Failed to open modal')))
    } finally {
      console.error = original
    }
  })
})

test.group('vue | portal container', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('useModalContainer() resolves to the panel of the enclosing <Modal>', async ({ assert }) => {
    const ContainerProbe = defineComponent({
      setup() {
        const container = useModalContainer()
        return () =>
          h(
            'span',
            { 'data-testid': 'probe' },
            container.value ? (container.value.className ?? '') : 'null'
          )
      },
    })
    const Page = defineComponent({
      setup() {
        return () => h(Modal, null, { default: () => h(ContainerProbe) })
      },
    })

    const { wrapper } = mountApp({
      client: clientReturning({ component: 'users/show', props: {}, key: 'k1' }),
      component: Page,
      ui: () => h(ModalLink, { href: '/users/1' }, { default: () => 'Open' }),
    })

    await clickText(wrapper, 'Open')
    await tick()

    const probe = document.querySelector('[data-testid="probe"]')
    assert.match(probe?.textContent ?? '', /(^|\s)im-panel(\s|$)/)
    // The panel is a descendant of the <dialog>, so a popover portaled here
    // inherits the top-layer.
    assert.isNotNull(probe?.closest('dialog'))
  })

  test('useModalContainer() stays null when used outside a <Modal>', ({ assert }) => {
    let seen: HTMLElement | null | undefined
    const Probe = defineComponent({
      setup() {
        seen = useModalContainer().value
        return () => null
      },
    })
    const wrapper = mount(Probe)
    wrappers.push(wrapper)
    assert.isNull(seen ?? null)
  })

  test('stacked modals: inner useModalContainer() resolves to the inner <dialog>', async ({
    assert,
  }) => {
    const InnerProbe = defineComponent({
      setup() {
        const container = useModalContainer()
        return () =>
          h(
            'span',
            { 'data-testid': 'inner-probe' },
            container.value?.closest('dialog')?.getAttribute('data-modal-index') ?? 'null'
          )
      },
    })
    const Inner = defineComponent({
      setup() {
        return () => h(Modal, null, { default: () => h(InnerProbe) })
      },
    })
    const Outer = defineComponent({
      setup() {
        return () =>
          h(Modal, null, {
            default: () => h(ModalLink, { href: '/inner' }, { default: () => 'open-inner' }),
          })
      },
    })

    const client: HttpClientLike = {
      request: ({ url }) =>
        Promise.resolve({
          data: {
            props: {
              modal: url.includes('/inner')
                ? { component: 'inner', props: {}, key: 'ki' }
                : { component: 'outer', props: {}, key: 'ko' },
            },
          },
        }),
    }

    const { wrapper } = mountApp({
      client,
      resolve: async (name) => (name === 'inner' ? Inner : Outer),
      ui: () => h(ModalLink, { href: '/outer' }, { default: () => 'open-outer' }),
    })

    await clickText(wrapper, 'open-outer')
    await tick()
    await clickText(wrapper, 'open-inner')
    await tick()

    assert.equal(document.querySelector('[data-testid="inner-probe"]')?.textContent, '1')
  })
})

test.group('vue | closing contract', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
    resetConfig()
  })

  /** Opens a link modal whose page is `<Modal v-bind="props">`; `log` records its callbacks. */
  async function openWith(
    props: Record<string, unknown> | ((log: string[]) => Record<string, unknown>),
    link: Record<string, unknown> = {}
  ) {
    const log: string[] = []
    const given = typeof props === 'function' ? props(log) : props
    const Page = defineComponent({
      setup: () => () =>
        h(
          Modal,
          { onClose: () => void log.push('onClose'), ...given },
          {
            default: ({ close }: UseModalReturn) => [
              h('span', 'body'),
              h('input', { type: 'file', id: 'file' }),
              h('button', { type: 'button', onClick: close }, 'close-prop'),
              h('button', { type: 'button', onClick: () => close({ force: true }) }, 'force'),
            ],
          }
        ),
    })
    const { wrapper } = mountApp({
      component: Page,
      ui: () =>
        h(
          ModalLink,
          {
            href: '/m',
            onClose: () => void log.push('opener onClose'),
            onAfterLeave: () => void log.push('onAfterLeave'),
            ...link,
          },
          { default: () => 'open' }
        ),
    })
    await clickText(wrapper, 'open')
    await tick()
    const isOpen = () => wrapper.text().includes('body')
    return { log, wrapper, isOpen, dialog: document.querySelector('dialog')! }
  }

  test('every way out asks onBeforeClose once, and force does not', async ({ assert }) => {
    const { log, wrapper, dialog, isOpen } = await openWith((entries) => ({
      onBeforeClose: () => {
        entries.push('onBeforeClose')
        return false
      },
    }))
    const ways: Record<string, () => unknown> = {
      button: () => wrapper.find('.im-close-button').trigger('click'),
      prop: () => clickText(wrapper, 'close-prop'),
      esc: pressEsc,
      backdrop: () => dialog.click(),
    }
    for (const [name, leave] of Object.entries(ways)) {
      log.length = 0
      await leave()
      await tick()
      assert.deepEqual(log, ['onBeforeClose'], name)
      assert.isTrue(isOpen(), name)
    }

    log.length = 0
    await clickText(wrapper, 'force')
    await tick()
    assert.isFalse(isOpen())
    assert.deepEqual(log, ['onClose', 'opener onClose', 'onAfterLeave'])
  })

  test('@before-close keeps the return value of a template handler', async ({ assert }) => {
    let allow = false
    const template = (handler: string) =>
      defineComponent({
        components: { Modal },
        setup: () => ({ guard: () => allow }),
        template: `<Modal @before-close="${handler}">body</Modal>`,
      })
    for (const handler of ['guard', 'guard()', '() => guard()']) {
      allow = false
      const { wrapper } = mountApp({
        component: template(handler),
        ui: () => h(ModalLink, { href: '/m' }, { default: () => 'open' }),
      })
      await clickText(wrapper, 'open')
      await tick()
      pressEsc()
      await tick()
      assert.include(wrapper.text(), 'body', handler)
      allow = true
      pressEsc()
      await tick()
      assert.notInclude(wrapper.text(), 'body', handler)
    }
  })

  test('@close runs when the page closes it by itself', async ({ assert }) => {
    const { log, wrapper, isOpen } = await openWith({})
    await clickText(wrapper, 'close-prop')
    await tick()
    assert.isFalse(isOpen())
    assert.deepEqual(log, ['onClose', 'opener onClose', 'onAfterLeave'])
  })

  test('the browser closing the <dialog> by itself is asked too', async ({ assert }) => {
    let allow = false
    const { dialog, isOpen } = await openWith({ onBeforeClose: () => allow })
    dialog.close()
    await tick()
    assert.isTrue(dialog.open)

    allow = true
    dialog.close()
    await tick()
    assert.isFalse(isOpen())
  })

  test('closeExplicitly on the page holds against Esc and the browser', async ({ assert }) => {
    const { dialog, isOpen } = await openWith({ closeExplicitly: true })
    pressEsc()
    await tick()
    assert.isTrue(isOpen())
    dialog.close()
    await tick()
    assert.isTrue(dialog.open)
    assert.isTrue(isOpen())
  })

  test('a cancel from inside (a file picker) is not for the modal', async ({ assert }) => {
    const { isOpen } = await openWith({})
    document
      .querySelector('#file')!
      .dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }))
    await tick()
    assert.isTrue(isOpen())
  })

  /** Opens one modal per name, in order; `refuses` names the one that does not close. */
  async function openStack(names: string[], refuses?: string) {
    let stack!: ReturnType<typeof useModalStack>
    const { wrapper } = mountApp({
      client: {
        request: async ({ url }) => ({
          data: { props: { modal: { component: url.slice(1), props: {}, key: url } } },
        }),
      },
      resolve: async (name) =>
        defineComponent({
          setup: () => () =>
            h(Modal, { onBeforeClose: () => name !== refuses }, { default: () => `page ${name}` }),
        }),
      ui: () =>
        h(
          defineComponent({
            setup() {
              stack = useModalStack()
              return () => null
            },
          })
        ),
    })
    for (const name of names) {
      await stack.visit(`/${name}`)
      await tick()
    }
    return { stack, wrapper }
  }

  test('closeAll() stops at the first refusal, keeping what is under it', async ({ assert }) => {
    const { stack, wrapper } = await openStack(['bottom', 'middle', 'top'], 'middle')
    stack.closeAll()
    await tick()
    assert.notInclude(wrapper.text(), 'page top')
    assert.include(wrapper.text(), 'page middle')
    assert.include(wrapper.text(), 'page bottom')
  })

  test('an onClose that throws still closes the modal and takes its history entry back', async ({
    assert,
    cleanup,
  }) => {
    const { go } = window.history
    const travelled: unknown[] = []
    window.history.go = (delta) => void travelled.push(delta)
    cleanup(() => void (window.history.go = go))
    const modals = createModalContext({
      resolveComponent: async () => ({}),
      httpClient: {
        request: async () => ({
          data: { props: { modal: { component: 'page', props: {}, key: 'k1' } } },
        }),
      },
    })
    const onClose = () => {
      throw new Error('from the app')
    }
    await modals.visit('/page', { history: true, onClose })

    assert.throws(() => modals.close('k1'), 'from the app')
    assert.isFalse(modals.stack.value[0].isOpen)
    await tick()
    assert.deepEqual(travelled, [-1])
  })

  test('closing a modal under another one keeps the one on top', async ({ assert }) => {
    const { stack, wrapper } = await openStack(['under', 'over'])
    stack.close('/under')
    await tick()
    assert.notInclude(wrapper.text(), 'page under')
    assert.include(wrapper.text(), 'page over')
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
    assert.isNotNull(dialog.querySelector('button[aria-label="Fechar"]'))
  })

  test('putConfig sets the defaults of closing, position and label', async ({ assert }) => {
    putConfig({ slideover: { closeLabel: 'Fechar', closeOnClickOutside: false } })
    putConfig('slideover.position', 'left')
    const { dialog, isOpen } = await openWith({ slideover: true })
    assert.isTrue(dialog.classList.contains('im-position-left'))
    assert.isNotNull(dialog.querySelector('button[aria-label="Fechar"]'))
    dialog.click()
    await tick()
    assert.isTrue(isOpen())

    putConfig('slideover.closeExplicitly', true)
    wrappers.splice(0).forEach((w) => w.unmount())
    const reopened = await openWith({ slideover: true })
    pressEsc()
    await tick()
    assert.isTrue(reopened.isOpen())
  })

  test('the opener and the page win over putConfig', async ({ assert }) => {
    putConfig('modal.closeExplicitly', true)
    const { isOpen } = await openWith({}, { config: { closeExplicitly: false } })
    pressEsc()
    await tick()
    assert.isFalse(isOpen())
  })

  test('the close button comes after the content', async ({ assert }) => {
    const { dialog } = await openWith({})
    const focusable = [...dialog.querySelectorAll('input, button')]
    assert.isTrue(focusable.at(-1)!.classList.contains('im-close-button'))
  })
})

test.group('vue | opening and the page', (group) => {
  group.each.teardown(() => {
    wrappers.splice(0).forEach((w) => w.unmount())
  })

  test('an opening still on its way when the page is left does not show', async ({ assert }) => {
    let answer!: (response: { data: unknown }) => void
    const errors: unknown[] = []
    const { wrapper, page } = mountApp({
      client: { request: () => new Promise((resolve) => (answer = resolve)) },
      ui: () =>
        h(
          ModalLink,
          { href: '/m', onError: (error: unknown) => void errors.push(error) },
          { default: ({ loading }: { loading: boolean }) => (loading ? 'loading' : 'open') }
        ),
    })
    await clickText(wrapper, 'open')
    await tick()
    assert.include(wrapper.text(), 'loading')

    page.url = '/other'
    await tick()
    answer({ data: { props: { modal: { component: 'm', props: { name: 'Late' }, key: 'k' } } } })
    await tick()

    assert.include(wrapper.text(), 'open')
    assert.notInclude(wrapper.text(), 'User: Late')
    assert.deepEqual(errors, [])
  })

  test('a refused form that comes back spelled another way keeps the modal', async ({ assert }) => {
    const { wrapper, page } = mountApp({
      page: { component: 'users/index', url: '/users?roles[]=a', version: '1', props: {} },
      client: clientReturning({ component: 'm', props: { name: 'Jane' }, key: 'k' }),
      ui: () => h(ModalLink, { href: '/m' }, { default: () => 'open' }),
    })
    await clickText(wrapper, 'open')
    await tick()

    Object.assign(page, { url: '/users?roles%5B0%5D=a', props: { errors: { name: 'short' } } })
    await tick()
    assert.include(wrapper.text(), 'User: Jane')

    Object.assign(page, { url: '/users?roles%5B0%5D=b', props: {} })
    await tick()
    assert.notInclude(wrapper.text(), 'User: Jane')
  })
})

test.group('vue | a component that does not load', (group) => {
  let logged: unknown[][]
  let stack: ReturnType<typeof useModalStack>
  group.each.setup(() => {
    const original = console.error
    logged = []
    console.error = (...args: unknown[]) => void logged.push(args)
    return () => {
      console.error = original
      wrappers.splice(0).forEach((w) => w.unmount())
    }
  })

  const Probe = defineComponent(() => {
    stack = useModalStack()
    return () => null
  })
  const lost = new Error('Failed to fetch dynamically imported module')
  const answer = { component: 'm', props: { name: 'Jane' }, key: 'k' }
  const usersPage = { component: 'users/index', url: '/users', version: '1', props: {} }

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
      const { wrapper } = mountApp({
        client: clientReturning(answer),
        resolve,
        ui: () =>
          h('div', [
            h(Probe),
            h(
              ModalLink,
              {
                href: '/m',
                history: true,
                onSuccess: () => void events.push('success'),
                onError: () => void events.push('error'),
                onAfterLeave: () => void events.push('left'),
              },
              { default: () => 'open' }
            ),
          ]),
      })
      await clickText(wrapper, 'open')
      await tick()

      assert.deepEqual(events, ['error'])
      assert.lengthOf(stack.stack.value, 0)
      assert.equal(window.history.length, entries)
      assert.lengthOf(logged, 0)
    })

    test(`with the page, when the resolver ${way}, the page is left usable`, async ({ assert }) => {
      const { wrapper } = mountApp({
        page: { ...usersPage, props: { modal: { ...answer, redirectUrl: '/users' } } },
        client: clientReturning({ ...answer, component: 'other', key: 'k2' }),
        resolve: (name) => (name === 'm' ? resolve() : Promise.resolve(ShowUser)),
        ui: () => h('div', [h(Probe), h(ModalLink, { href: '/other' }, { default: () => 'open' })]),
      })
      await tick()

      assert.lengthOf(stack.stack.value, 0)
      assert.lengthOf(logged, 1)
      assert.include(String(logged[0][0]), 'Failed to open modal')

      await clickText(wrapper, 'open')
      await tick()
      assert.include(wrapper.text(), 'User: Jane')
    })
  }

  test('visitModal() rejects, and logs when there is no handler', async ({ assert }) => {
    mountApp({
      client: clientReturning(answer),
      resolve: ways['is rejected'],
      ui: () => h(Probe),
    })
    await assert.rejects(() => stack.visitModal('/m'), lost.message)

    assert.lengthOf(stack.stack.value, 0)
    assert.lengthOf(logged, 1)
    assert.equal(logged[0][1], lost)
  })

  test('the link is loading until the component is there', async ({ assert }) => {
    let load!: (component: VueComponent) => void
    const component = new Promise<VueComponent>((resolve) => (load = resolve))
    const events: string[] = []
    const { wrapper } = mountApp({
      client: clientReturning(answer),
      resolve: () => component,
      ui: () =>
        h(
          ModalLink,
          { href: '/m', onSuccess: () => void events.push('success') },
          { default: ({ loading }: { loading: boolean }) => (loading ? 'loading' : 'open') }
        ),
    })
    await clickText(wrapper, 'open')
    await tick()
    assert.include(wrapper.text(), 'loading')
    assert.deepEqual(events, [])

    load(ShowUser)
    await tick()
    assert.include(wrapper.text(), 'User: Jane')
    assert.include(wrapper.text(), 'open')
    assert.deepEqual(events, ['success'])
  })

  test('leaving the page frees the link, though the component never comes', async ({ assert }) => {
    const events: string[] = []
    const fails: ((error: Error) => void)[] = []
    const { wrapper, page } = mountApp({
      client: clientReturning(answer),
      resolve: () => new Promise((_, fail) => fails.push(fail)),
      ui: () =>
        h(
          ModalLink,
          {
            href: '/m',
            onSuccess: () => void events.push('success'),
            onError: () => void events.push('error'),
          },
          { default: ({ loading }: { loading: boolean }) => (loading ? 'loading' : 'open') }
        ),
    })
    await clickText(wrapper, 'open')
    await tick()
    assert.include(wrapper.text(), 'loading')

    page.url = '/other'
    await tick()
    assert.include(wrapper.text(), 'open')
    // Too late for anyone: it must not become an unhandled rejection either.
    fails[0](lost)
    await tick()
    assert.deepEqual(events, [])
    assert.lengthOf(logged, 0)

    await clickText(wrapper, 'open')
    await tick()
    assert.include(wrapper.text(), 'loading')
    assert.lengthOf(fails, 2)
  })

  for (const outcome of ['loads', 'fails']) {
    for (const opener of ['a link', 'the page']) {
      test(`from ${opener}, left before the component ${outcome}, it is cancelled`, async ({
        assert,
      }) => {
        const events: string[] = []
        const settlers: (() => void)[] = []
        const { wrapper, page } = mountApp({
          page: { ...usersPage, props: opener === 'the page' ? { modal: answer } : {} },
          client: clientReturning(answer),
          resolve: () =>
            new Promise((done, fail) =>
              settlers.push(() => (outcome === 'loads' ? done(ShowUser) : fail(lost)))
            ),
          ui: () =>
            h('div', [
              h(Probe),
              h(
                ModalLink,
                {
                  href: '/m',
                  onSuccess: () => void events.push('success'),
                  onError: () => void events.push('error'),
                },
                { default: () => 'open' }
              ),
            ]),
        })
        if (opener === 'a link') await clickText(wrapper, 'open')
        await tick()
        assert.isNotEmpty(settlers)

        Object.assign(page, { url: '/other', props: {} })
        await tick()
        settlers.forEach((it) => it())
        await tick()

        assert.lengthOf(stack.stack.value, 0)
        assert.notInclude(wrapper.text(), 'User: Jane')
        assert.deepEqual(events, [])
        assert.lengthOf(logged, 0)
      })
    }
  }
})
