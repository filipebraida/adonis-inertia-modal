import { test } from '@japa/runner'

import { ModalHistory } from '../../src/client/core/history.ts'
import { createInertiaClient } from '../../src/client/core/inertia_client.ts'
import { ModalLocationError, requestModal, waitUnlessAborted } from '../../src/client/core/open.ts'
import { hasLeftPage, PageSync } from '../../src/client/core/page_modal.ts'
import { ModalStack } from '../../src/client/core/stack.ts'
import type { LeaveHooks, ModalHandlers, PushOptions } from '../../src/client/core/types.ts'

/** A stack holding one modal whose <Modal> is on screen, recording every callback. */
function openModal(handlers: ModalHandlers = {}, options: PushOptions = {}) {
  const stack = new ModalStack()
  const events: string[] = []
  stack.push(
    { component: 'users/edit', props: {}, key: 'k1' },
    {
      ...options,
      onClose: () => events.push('opener onClose'),
      onAfterLeave: () => events.push('onAfterLeave'),
    }
  )
  const detach = stack.attach('k1', () => ({
    onBeforeClose: () => {
      events.push('onBeforeClose')
      return handlers.onBeforeClose?.()
    },
    onClose: () => events.push('onClose'),
  }))
  return { stack, events, detach }
}

test.group('core | requestClose', () => {
  test('a refused close leaves the modal open and tells nobody it closed', ({ assert }) => {
    const { stack, events } = openModal({ onBeforeClose: () => false })

    assert.isFalse(stack.requestClose('k1'))
    assert.isTrue(stack.get('k1')!.isOpen)
    assert.deepEqual(events, ['onBeforeClose'])
  })

  test('an allowed close runs onBeforeClose, onClose and onAfterLeave in that order', ({
    assert,
  }) => {
    const { stack, events } = openModal()

    assert.isTrue(stack.requestClose('k1'))
    stack.remove('k1')

    assert.deepEqual(events, ['onBeforeClose', 'onClose', 'opener onClose', 'onAfterLeave'])
  })

  test('force does not ask', ({ assert }) => {
    const { stack, events } = openModal({ onBeforeClose: () => false })

    assert.isTrue(stack.requestClose('k1', { force: true }))
    assert.isFalse(stack.get('k1')!.isOpen)
    assert.deepEqual(events, ['onClose', 'opener onClose'])
  })

  test('a browser event handed to close() is not a forced close', ({ assert }) => {
    const { stack } = openModal({ onBeforeClose: () => false })

    assert.isFalse(stack.requestClose('k1', new Event('click') as never))
    assert.isFalse(stack.requestClose('k1', { force: 1 } as never))
    assert.isTrue(stack.get('k1')!.isOpen)
  })

  test('closing twice runs the callbacks once', ({ assert }) => {
    const { stack, events } = openModal()

    stack.requestClose('k1')
    stack.requestClose('k1')

    assert.deepEqual(events, ['onBeforeClose', 'onClose', 'opener onClose'])
  })

  test('a guard that closes by itself does not close twice', ({ assert }) => {
    const { stack, events } = openModal({
      onBeforeClose: () => void stack.requestClose('k1', { force: true }),
    })

    stack.requestClose('k1')

    assert.deepEqual(events, ['onBeforeClose', 'onClose', 'opener onClose'])
  })
})

test.group('core | a callback that throws', () => {
  const fail = () => {
    throw new Error('from the app')
  }

  test('in onBeforeClose is not a permission to close', ({ assert }) => {
    const { stack, events } = openModal({ onBeforeClose: fail })
    assert.throws(() => stack.requestClose('k1'), 'from the app')
    assert.isTrue(stack.get('k1')!.isOpen)
    assert.deepEqual(events, ['onBeforeClose'])
  })

  test('in onClose or onAfterLeave does not leave the modal on screen', ({ assert }) => {
    const stack = new ModalStack()
    const events: string[] = []
    let seen = stack.getSnapshot()
    stack.subscribe(() => (seen = stack.getSnapshot()))
    const onClose = () => void events.push('opener onClose')
    stack.push({ component: 'a', props: {}, key: 'k1' }, { onClose, onAfterLeave: fail })
    stack.attach('k1', () => ({ onClose: fail }))

    assert.throws(() => stack.requestClose('k1'), 'from the app')
    assert.isFalse(seen[0].isOpen)
    assert.deepEqual(events, ['opener onClose'])

    assert.throws(() => stack.remove('k1'), 'from the app')
    assert.lengthOf(seen, 0)
  })

  test('while the page is left does not stop the other modals', ({ assert }) => {
    const stack = new ModalStack()
    const events: string[] = []
    let seen = stack.getSnapshot()
    stack.subscribe(() => (seen = stack.getSnapshot()))
    stack.push({ component: 'a', props: {}, key: 'k1' }, { onAfterLeave: fail })
    stack.push(
      { component: 'b', props: {}, key: 'k2' },
      { onAfterLeave: () => events.push('k2 left') }
    )

    assert.throws(() => stack.reset(), 'from the app')
    assert.deepEqual(events, ['k2 left'])
    assert.lengthOf(seen, 0)
  })
})

test.group('core | leaving by navigation', () => {
  function openPageModal(handlers: ModalHandlers = {}) {
    const visits: LeaveHooks[] = []
    return { visits, ...openModal(handlers, { leave: (hooks) => void visits.push(hooks) }) }
  }

  test('stays open until the page changes, and only then says it closed', ({ assert }) => {
    const { stack, events, visits } = openPageModal()

    stack.requestClose('k1')
    assert.lengthOf(visits, 1)
    assert.isTrue(stack.get('k1')!.isOpen)
    assert.deepEqual(events, ['onBeforeClose'])

    stack.reset()
    assert.deepEqual(events, ['onBeforeClose', 'onClose', 'opener onClose', 'onAfterLeave'])
  })

  test('says it closed even when the page took the <Modal> away first', ({ assert }) => {
    const { stack, events, detach } = openPageModal()

    stack.requestClose('k1')
    detach()
    stack.reset()

    assert.deepEqual(events, ['onBeforeClose', 'onClose', 'opener onClose', 'onAfterLeave'])
  })

  test('closing again while the visit is on its way neither asks nor visits', ({ assert }) => {
    const { stack, events, visits } = openPageModal()

    stack.requestClose('k1')
    visits[0].onStart()
    stack.requestClose('k1')

    assert.lengthOf(visits, 1)
    assert.deepEqual(events, ['onBeforeClose'])
  })

  test('after a failed visit it can be closed again, and asks again', ({ assert }) => {
    const { stack, events, visits } = openPageModal()

    stack.requestClose('k1')
    visits[0].onStart()
    visits[0].onFinish()
    assert.isTrue(stack.get('k1')!.isOpen)
    stack.requestClose('k1')

    assert.lengthOf(visits, 2)
    assert.deepEqual(events, ['onBeforeClose', 'onBeforeClose'])
  })

  test('a page change nobody asked the modal for is not a close', ({ assert }) => {
    const { stack, events } = openPageModal()
    stack.reset()
    assert.deepEqual(events, ['onAfterLeave'])
  })
})

test.group('core | a <Modal> that left the screen', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve))

  test('a local modal goes with the page that defines it', async ({ assert }) => {
    const { stack, detach } = openModal({}, { local: true, name: 'confirm' })
    detach()
    await settle()
    assert.equal(stack.length, 0)
  })

  test('a modal that was closing is removed instead of staying in the stack', async ({
    assert,
  }) => {
    const { stack, events, detach } = openModal()
    stack.requestClose('k1')
    detach()
    await settle()
    assert.equal(stack.length, 0)
    assert.equal(events.at(-1), 'onAfterLeave')
  })

  test('an open one that is only remounted stays', async ({ assert }) => {
    const { stack, detach } = openModal({}, { local: true, name: 'confirm' })
    detach()
    stack.attach('k1', () => ({}))
    await settle()
    assert.isTrue(stack.get('k1')!.isOpen)
  })

  test('an open server modal stays: its page comes back with the layout', async ({ assert }) => {
    const { stack, detach } = openModal()
    detach()
    await settle()
    assert.isTrue(stack.get('k1')!.isOpen)
  })
})

test.group('core | ModalHistory rollback', (group) => {
  const original = window.history.go
  let travelled: number[] = []

  group.each.setup(() => {
    travelled = []
    window.history.go = (delta) => void travelled.push(delta ?? 0)
    window.history.replaceState(null, '', '/users')
    return () => {
      window.history.go = original
    }
  })

  function tracking(...ids: string[]) {
    const history = new ModalHistory()
    const asked: string[] = []
    history.install((id) => void asked.push(id))
    ids.forEach((id) => history.push(id))
    return { history, asked }
  }

  test('closing takes the entry back', async ({ assert }) => {
    const { history } = tracking('a')
    history.release('a')
    await Promise.resolve()
    assert.deepEqual(travelled, [-1])
  })

  test('closing several at once travels once', async ({ assert }) => {
    const { history, asked } = tracking('a', 'b', 'c')
    history.release('c')
    history.release('b')
    await Promise.resolve()
    assert.deepEqual(travelled, [-2])

    window.dispatchEvent(new Event('popstate'))
    assert.deepEqual(asked, [])
    assert.isTrue(history.tracks('a'))
  })

  test('does not go back over a page an accepted form brought in', async ({ assert }) => {
    const elsewhere = tracking('a').history
    window.history.pushState(null, '', '/users/2')
    elsewhere.release('a')

    const { history } = tracking('b')
    history.pageChanged({ left: false, refused: false }) // same address, new props
    history.release('b')

    await Promise.resolve()
    assert.deepEqual(travelled, [])
  })

  test('a refused form keeps the entry', async ({ assert }) => {
    const { history } = tracking('a')
    history.pageChanged({ left: false, refused: true })
    history.release('a')
    await Promise.resolve()
    assert.deepEqual(travelled, [-1])
  })

  test('Back closes the modal though Inertia, listening first, already restored the page', async ({
    assert,
    cleanup,
  }) => {
    const history = new ModalHistory()
    const restorePage = () => history.pageChanged({ left: false, refused: false })
    window.addEventListener('popstate', restorePage)
    cleanup(() => window.removeEventListener('popstate', restorePage))
    const asked: string[] = []
    history.install((id) => void asked.push(id))
    history.push('a')
    history.push('b')

    window.dispatchEvent(new PopStateEvent('popstate'))
    assert.deepEqual(asked, ['b'])
    assert.isTrue(history.tracks('a'))

    // What comes next is a page of its own, not the one Back brought:
    // Back closes the modal below all the same.
    window.removeEventListener('popstate', restorePage)
    await new Promise((resolve) => setTimeout(resolve))
    history.pageChanged({ left: false, refused: false })
    await new Promise((resolve) => setTimeout(resolve))
    window.dispatchEvent(new PopStateEvent('popstate'))
    assert.deepEqual(asked, ['b', 'a'])
    assert.isFalse(history.tracks('a'))
  })

  test('Back does not close a modal whose page was left', async ({ assert }) => {
    const { history, asked } = tracking('a')
    history.pageChanged({ left: true, refused: false })
    await new Promise((resolve) => setTimeout(resolve))
    window.dispatchEvent(new PopStateEvent('popstate'))
    assert.deepEqual(asked, [])
  })

  test('the page Back brings does not make the modal below lose its entry', async ({ assert }) => {
    const { history } = tracking('a', 'b')
    history.release('b')
    await Promise.resolve()
    window.dispatchEvent(new Event('popstate'))
    history.pageChanged({ left: false, refused: false })
    assert.isTrue(history.tracks('a'))
  })
})

test.group('core | hasLeftPage', () => {
  test('{0} → {1}')
    .with([
      // The same address, spelled another way.
      ['/users', '/users', false],
      ['/users?roles[]=a', '/users?roles%5B%5D=a', false],
      ["/users?q=(a)!*'", '/users?q=%28a%29%21%2A%27', false],
      ['/users?q=a+b', '/users?q=a%20b', false],
      ['/users', '/users#sec', false],
      ['http://localhost/users', '/users', false],
      // Another page.
      ['/users', '/other', true],
      ['/users?q=a', '/users?q=b', true],
      ['/users?q=a', '/users', true],
      ['/users?tag=a&tag=b', '/users?tag=b&tag=a', true],
      ['/users?tag=a&tag=a', '/users?tag=a', true],
      ['/users?page=2&q=x', '/users?q=x&page=2', true],
      ['/users?roles[]=a', '/users?roles[0]=a', true],
    ] as [string, string, boolean][])
    .run(({ assert }, [from, to, left]) => {
      assert.equal(hasLeftPage(from, to, false), left)
    })

  // What AdonisJS makes of a query when it redirects a refused form back.
  test('a refused form is back where it was sent from: {0} → {1}')
    .with([
      ['/users?roles[]=a&roles[]=b', '/users?roles%5B0%5D=a&roles%5B1%5D=b'],
      ['/users?tag=a&tag=b', '/users?tag[0]=a&tag[1]=b'],
      ['/users?ids=1,2', '/users?ids[0]=1&ids[1]=2'],
      ['/users?a=1&b=2&a=3', '/users?a[0]=1&a[1]=3&b=2'],
      ['/users?f[x]=1&q=2&f[y]=3', '/users?f[x]=1&f[y]=3&q=2'],
      ['/users?rows[][id]=1&rows[][id]=2', '/users?rows[0][id]=1&rows[1][id]=2'],
      ['/users?q=a+b', '/users?q=a%20b'],
      ['/users?q=x&page=2', '/users'], // `forwardQueryString: false`, its default
      ['/users?page=2#list', '/users?page=2'],
    ])
    .run(({ assert }, [from, to]) => {
      assert.isFalse(hasLeftPage(from, to, true))
    })

  test('errors on the page do not hide another context: {0} → {1}')
    .with([
      ['/users?page=1', '/users?page=5'],
      ['/users?q=Maria', '/users?q=João'],
      ['/users?roles[]=admin', '/users?roles[]=user'],
      ['/users?roles[]=a&roles[]=b', '/users?roles[0]=b&roles[1]=a'],
      ['/users?ids=1,2', '/users?ids[0]=1&ids[1]=3'],
      ['/users?roles[]=a&roles[]=a', '/users?roles[]=a'],
      ['/users?q=x&page=2', '/users?q=x'],
      ['/users', '/users?page=2'],
      ['/users?a=1', '/users?b=1'],
      ['/users', '/teams'],
    ])
    .run(({ assert }, [from, to]) => {
      assert.isTrue(hasLeftPage(from, to, true))
    })

  test('without errors, another spelling of an array is another page', ({ assert }) => {
    assert.isTrue(hasLeftPage('/users?roles[]=a', '/users?roles[0]=a', false))
    assert.isTrue(hasLeftPage('/users?q=x', '/users', false))
  })
})

test.group('core | PageSync', () => {
  const pageModal = { component: 'users/edit', props: {}, key: 'p1', baseUrl: '/users' }

  function syncing() {
    const stack = new ModalStack()
    const visited: string[] = []
    const pages = new PageSync(stack, new ModalHistory(), (url) => void visited.push(url))
    return { stack, pages, visited }
  }

  test('leaving the page cancels what was being opened from it', ({ assert }) => {
    const { pages } = syncing()
    pages.sync({ url: '/users', props: {} })
    const { signal } = pages

    pages.sync({ url: '/users', props: { errors: { name: 'x' } } })
    assert.isFalse(signal.aborted)

    pages.sync({ url: '/other', props: {} })
    assert.isTrue(signal.aborted)
    assert.isFalse(pages.signal.aborted)
  })

  test('another context cancels an opening in progress, errors on the page or not', ({
    assert,
  }) => {
    const { stack, pages } = syncing()
    const errors = { email: 'taken' } // shared by whatever form of the page
    pages.sync({ url: '/users?roles[]=a', props: {} })
    const { signal } = pages
    stack.push({ component: 'users/edit', props: {}, key: 'k1' })

    pages.sync({ url: '/users?roles[0]=a', props: { errors } })
    assert.isFalse(signal.aborted)
    assert.equal(stack.length, 1)

    pages.sync({ url: '/users?roles[0]=b', props: { errors } })
    assert.isTrue(signal.aborted)
    assert.equal(stack.length, 0)
  })

  test('an address rewritten in the browser is not another page', ({ assert }) => {
    const { stack, pages } = syncing()
    const props = { modal: pageModal }
    pages.sync({ url: '/users/1/edit', props })
    const { signal } = pages

    pages.sync({ url: '/users/1/edit?page=2', props })
    pages.sync({ url: '?page=3', props }) // as the app gave it to `router.replace()`
    pages.sync({ url: '/users/1/edit?page=3', props: { ...props, at: 1 } }) // a poll
    assert.isTrue(stack.get('p1')?.isOpen)
    assert.isFalse(signal.aborted)

    pages.sync({ url: '/users/1/edit?page=1', props: { ...props, at: 2 } }) // a visit
    assert.equal(stack.length, 0)
    assert.isTrue(signal.aborted)
  })

  test('the same props at another path are another page', ({ assert }) => {
    const { stack, pages } = syncing()
    const props = { modal: pageModal }
    pages.sync({ url: '/users/1/edit', props })
    pages.sync({ url: '/users', props })
    assert.equal(stack.length, 0)
  })

  test('a deep link leaves to its redirect url', ({ assert }) => {
    const { stack, pages, visited } = syncing()
    const modal = { ...pageModal, redirectUrl: '/users?page=2' }
    pages.sync({ url: '/users/1/edit', props: { modal } })

    stack.requestClose('p1')
    assert.deepEqual(visited, ['/users?page=2'])
  })

  // `router.visit('/users/1/edit')` from /users: the modal comes over the page it closes to.
  test('a modal over the very page it closes to closes when that page comes', ({ assert }) => {
    const { stack, pages, visited } = syncing()
    const modal = { ...pageModal, redirectUrl: '/users' }
    const log: string[] = []
    pages.sync({ url: '/users', props: { modal } })
    stack.attach('p1', () => ({ onClose: () => void log.push('closed') }))

    stack.requestClose('p1')
    pages.sync({ url: '/users', props: { modal, at: 1 } }) // a reload in between keeps it
    assert.isTrue(stack.get('p1')?.isOpen)

    pages.sync({ url: '/users', props: {} })
    assert.deepEqual(visited, ['/users'])
    assert.isFalse(stack.get('p1')?.isOpen)

    pages.sync({ url: '/other', props: {} })
    assert.deepEqual(log, ['closed'])
  })

  test('a full reload after a failed close brings the same modal, which stays', ({ assert }) => {
    const { stack, pages } = syncing()
    const modal = { ...pageModal, redirectUrl: '/users' }
    pages.sync({ url: '/users/1/edit', props: { modal } })
    stack.requestClose('p1') // say the visit failed

    pages.sync({ url: '/users/1/edit', props: { modal: { ...modal, key: 'p2' } } })
    assert.deepEqual(
      stack.getSnapshot().map(({ id, isOpen }) => [id, isOpen]),
      [['p1', true]]
    )
  })

  test('it says it closed even when the page took the <Modal> away first', ({ assert }) => {
    const { stack, pages } = syncing()
    const log: string[] = []
    pages.sync({ url: '/users', props: { modal: { ...pageModal, redirectUrl: '/users' } } })
    const detach = stack.attach('p1', () => ({ onClose: () => void log.push('closed') }))

    stack.requestClose('p1')
    detach()
    pages.sync({ url: '/users', props: {} })
    assert.deepEqual(log, ['closed'])
  })

  test('without a close asked for, or on a refused form, it stays over that page', ({ assert }) => {
    const { stack, pages } = syncing()
    pages.sync({ url: '/users', props: { modal: { ...pageModal, redirectUrl: '/users' } } })
    pages.sync({ url: '/users', props: { at: 1 } })
    assert.isTrue(stack.get('p1')?.isOpen)

    stack.requestClose('p1') // say the visit failed
    pages.sync({ url: '/users', props: { errors: { name: 'x' } } })
    assert.isTrue(stack.get('p1')?.isOpen)
  })

  test('the page of a modal with others on top updates it, and only it', ({ assert }) => {
    const { stack, pages } = syncing()
    const user = (name: string, key: string) => ({ ...pageModal, props: { name }, key })
    pages.sync({ url: '/users/1/edit', props: { modal: user('Ada', 'p1') } })
    stack.push({ ...user('Grace', 'k1') }, { url: '/users/2/edit' }) // the same page, another user
    stack.push({ component: 'roles/pick', props: {}, key: 'k2', baseUrl: '/users' })

    const errors = { name: 'x' }
    pages.sync({ url: '/users/1/edit', props: { modal: user('Ada L.', 'p2'), errors } })
    pages.sync({ url: '/users/1/edit', props: { modal: user('Ada B.', 'p3') } })
    stack.remove('k2')
    // The page behind may depend on what was saved.
    const moved = { ...user('Ada C.', 'p4'), baseUrl: '/teams/2' }
    pages.sync({ url: '/users/1/edit', props: { modal: moved } })

    assert.deepEqual(
      stack.getSnapshot().map(({ id, props }) => [id, props.name]),
      [
        ['p1', 'Ada C.'],
        ['k1', 'Grace'],
      ]
    )
  })

  test('a reload of the page does not bring back a modal already closed on it', ({ assert }) => {
    const { stack, pages } = syncing()
    pages.sync({ url: '/users/1/edit', props: { modal: pageModal } }) // no redirectUrl
    stack.requestClose('p1')
    stack.remove('p1')

    pages.sync({ url: '/users/1/edit', props: { modal: pageModal, at: 2 } })
    assert.equal(stack.length, 0)
  })
})

test.group('core | opening through the Inertia client', () => {
  type Sent = { url: string; method: string; data?: unknown; headers: Record<string, string> }
  const params = { href: '/users/1/edit', currentComponent: 'users/index' }
  const page = (url: string, props = {}) => JSON.stringify({ component: 'x', url, props })

  function inertia(answer: (sent: Sent) => unknown) {
    const sent: Sent[] = []
    const client = createInertiaClient({
      getClient: () => ({
        request: async (config: never) => {
          sent.push(config)
          return answer(config) as never
        },
      }),
    })
    return { client, sent }
  }
  const caught = (promise: Promise<unknown>) =>
    promise.then(
      () => assertNever(),
      (error) => error
    )
  const assertNever = () => {
    throw new Error('expected a rejection')
  }

  test('sends the body as is and puts the params in the address', async ({ assert }) => {
    const modal = { component: 'users/edit', props: {} }
    const { client, sent } = inertia(({ url }) => ({
      status: 200,
      headers: {},
      data: page(url, { modal }),
    }))

    await requestModal(client, { ...params, method: 'post', data: { a: 1 } })
    await requestModal(client, { ...params, href: '/users?q=1', data: { roles: ['a', 'b'] } })

    assert.deepInclude(sent[0], { url: '/users/1/edit', method: 'post', data: { a: 1 } })
    assert.equal(sent[1].url, '/users?q=1&roles%5B%5D=a&roles%5B%5D=b')
    assert.isUndefined(sent[1].data)
  })

  test('leaves the address alone without params, and can index arrays', async ({ assert }) => {
    const modal = { component: 'users/edit', props: {} }
    const { client, sent } = inertia(({ url }) => ({ status: 200, data: page(url, { modal }) }))

    await requestModal(client, { ...params, data: {} })
    await requestModal(client, {
      ...params,
      data: { roles: ['a'] },
      queryStringArrayFormat: 'indices',
    })

    assert.equal(sent[0].url, '/users/1/edit')
    assert.equal(sent[1].url, '/users/1/edit?roles%5B0%5D=a')
  })

  test('an answer that is not an Inertia page is not a modal', async ({ assert }) => {
    const { client } = inertia(() => ({ status: 200, data: '<html></html>', headers: {} }))
    const error = await caught(requestModal(client, params))
    assert.match(error.message, /did not contain a modal payload/)
  })

  test("a refused opening rejects with Inertia's own error, status included", async ({
    assert,
  }) => {
    const refused = Object.assign(new Error('Request failed with status 403'), {
      response: { status: 403, data: 'Forbidden', headers: {} },
    })
    const { client } = inertia(() => Promise.reject(refused))

    assert.strictEqual(await caught(requestModal(client, params)), refused)
  })

  test('an error status that does carry a modal shows it', async ({ assert }) => {
    const modal = { component: 'users/not_found', props: {} }
    const data = page('/users/1/edit', { modal })
    const { client } = inertia(() =>
      Promise.reject(Object.assign(new Error(), { response: { status: 404, data, headers: {} } }))
    )
    assert.deepEqual(await requestModal(client, params), modal)
  })

  test('a version mismatch asks for a full load', async ({ assert }) => {
    const headers = { 'x-inertia-location': '/users/1/edit' }
    const response = { status: 409, data: '', headers }
    const { client } = inertia(() => Promise.reject(Object.assign(new Error(), { response })))

    const error = await caught(requestModal(client, params))
    assert.instanceOf(error, ModalLocationError)
    assert.isTrue(error.hard)
  })

  test('a redirect is told by the address of the page that came', async ({ assert }) => {
    const answer = (url: string) => inertia(() => ({ status: 200, headers: {}, data: page(url) }))

    const login = await caught(requestModal(answer('/login').client, params))
    assert.deepInclude(login, { name: 'ModalLocationError', location: '/login', hard: false })

    const notAModal = await caught(requestModal(answer('/users/1/edit').client, params))
    assert.match(notAModal.message, /did not contain a modal payload/)
  })

  test('an answer that comes after the page was left is dropped', async ({ assert }) => {
    const controller = new AbortController()
    const modal = { component: 'users/edit', props: {} }
    const { client } = inertia(({ url }) => {
      controller.abort()
      return { status: 200, headers: {}, data: page(url, { modal }) }
    })
    const error = await caught(requestModal(client, params, controller.signal))
    assert.equal(error.name, 'AbortError')
  })

  test('waiting for a component leaves no listener on the page', async ({ assert }) => {
    const { signal } = new AbortController()
    const listeners = new Set<unknown>()
    signal.addEventListener = (_: string, listener: unknown) => void listeners.add(listener)
    signal.removeEventListener = (_: string, listener: unknown) => void listeners.delete(listener)

    const loaded = waitUnlessAborted(Promise.resolve(), signal)
    const failed = caught(waitUnlessAborted(Promise.reject(new Error('gone')), signal))
    assert.equal(listeners.size, 2)
    await loaded
    const error = await failed
    assert.equal(error.message, 'gone')
    assert.equal(listeners.size, 0)
  })
})
