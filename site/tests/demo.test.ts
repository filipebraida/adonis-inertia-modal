import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createDemo } from '../demo/client.ts'

const open = async (demo: ReturnType<typeof createDemo>, url: string) =>
  (await demo.httpClient.request({ url } as any)) as { status: number; data: any }

test('the edit address answers with the modal, as inertia.modal() does', async () => {
  const demo = createDemo()
  const first = await open(demo, '/users/1/edit')
  assert.equal(first.status, 200)
  assert.equal(first.data.component, demo.page.component)
  const { key, ...modal } = first.data.props.modal
  assert.deepEqual(modal, {
    component: 'users/edit',
    props: { user: { id: 1, name: 'Lena Fischer', role: 'Designer' } },
    baseUrl: '/users',
    redirectUrl: '/users',
  })
  const second = await open(demo, '/users/1/edit')
  assert.notEqual(second.data.props.modal.key, key)
})

test('an unknown address answers 404', async () => {
  const demo = createDemo()
  for (const url of ['/users/9/edit', '/users/1', '/'])
    assert.equal((await open(demo, url)).status, 404, url)
})

test('a name is saved on the page, and only there', async () => {
  const demo = createDemo()
  const { user } = (await open(demo, '/users/2/edit')).data.props.modal.props
  assert.equal(demo.save(2, '  Marco Rossi '), true)
  assert.deepEqual(
    demo.page.props.users.map((it) => it.name),
    ['Lena Fischer', 'Marco Rossi', 'Aiko Tanaka']
  )
  assert.notEqual(user.name, 'Marco Rossi')
  assert.deepEqual(demo.page.props.errors, {})
})

test('an empty name is refused, and the error is gone the next time', async () => {
  const demo = createDemo()
  assert.equal(demo.save(1, '   '), false)
  assert.deepEqual(demo.page.props.errors, { name: 'Enter a name.' })
  assert.equal(demo.page.props.users[0].name, 'Lena Fischer')
  await open(demo, '/users/1/edit')
  assert.deepEqual(demo.page.props.errors, {})
})
