---
title: Testing
description: Test the server's answer, a page that renders in a modal, and the whole flow in a real browser.
---

# Testing

Three kinds of test cover a modal: the server's answer, the component, and the
flow in a browser. This page has an example of each.

## The server's answer

With the [API client](https://docs.adonisjs.com/guides/testing/api-tests) and the
plugin `@adonisjs/inertia/plugins/api_client`, ask for the modal's address. The
answer is the page behind, with the modal in its `modal` prop:

```ts
// tests/functional/users/edit.spec.ts
import { test } from '@japa/runner'

test('the edit modal has the user', async ({ client }) => {
  const response = await client.get('/users/1/edit').withInertia()

  response.assertInertiaComponent('users/index')
  response.assertInertiaPropsContains({
    modal: { component: 'users/edit', props: { user: { id: 1 } } },
  })
})
```

## A component

Give the client an `httpClient` that answers without a server. The modal is fetched
with Inertia's client, so replacing `fetch` does not work.

<!-- react -->

**React**

```tsx
// tests/edit_user.test.tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { Modal, ModalLink, ModalRoot, ModalStackProvider } from 'adonis-inertia-modal/react'
import { expect, test } from 'vitest'

const page = { component: 'users/index', url: '/users', props: {} }

function EditUser({ name }: { name?: string }) {
  return <Modal aria-label="Edit user">{name}</Modal>
}

const modal = { component: 'users/edit', props: { name: 'Lena' }, key: 'one', baseUrl: '/users' }
const httpClient = { request: async () => ({ status: 200, data: { props: { modal } } }) }

test('the link opens the modal, and Esc closes it', async () => {
  render(
    <ModalStackProvider httpClient={httpClient} resolveComponent={async () => EditUser}>
      <ModalLink href="/users/1/edit">Edit</ModalLink>
      <ModalRoot usePageHook={() => page} />
    </ModalStackProvider>
  )

  fireEvent.click(screen.getByText('Edit'))
  expect(await screen.findByText('Lena')).toBeTruthy()

  fireEvent(screen.getByLabelText('Edit user'), new Event('cancel', { cancelable: true }))
  expect(screen.queryByText('Lena')).toBeNull()
})
```

<!-- vue -->

**Vue**

```ts
// tests/edit_user.test.ts
import { flushPromises, mount } from '@vue/test-utils'
import { Modal, modal as plugin, ModalLink, ModalRoot } from 'adonis-inertia-modal/vue'
import { expect, test } from 'vitest'
import { h } from 'vue'

const page = { component: 'users/index', url: '/users', props: {} }
const EditUser = (props: { name?: string }) =>
  h(Modal, { 'aria-label': 'Edit user' }, () => props.name)
EditUser.props = ['name']

const modal = { component: 'users/edit', props: { name: 'Lena' }, key: 'one', baseUrl: '/users' }
const httpClient = { request: async () => ({ status: 200, data: { props: { modal } } }) }

test('the link opens the modal, and Esc closes it', async () => {
  const wrapper = mount(
    () => [
      h(ModalLink, { href: '/users/1/edit' }, () => 'Edit'),
      h(ModalRoot, { usePageHook: () => page }),
    ],
    { global: { plugins: [[plugin, { httpClient, resolveComponent: async () => EditUser }]] } }
  )

  await wrapper.get('a').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Lena')

  wrapper.get('dialog').element.dispatchEvent(new Event('cancel', { cancelable: true }))
  await flushPromises()
  expect(wrapper.find('dialog').exists()).toBe(false)
})
```

<!-- /framework -->

- **Esc** is the `cancel` event of the `<dialog>`. A `keydown` does nothing in a
  simulated page.
- `usePageHook` stands for Inertia's `usePage()`. Return the same object each time.
- `resolveComponent` returns the page that the modal shows.
- `putConfig` lasts between tests. Call `resetConfig()` after a test that uses it.
- Submitting a form needs Inertia running, which this is not. Replace `router` in the test,
  or test the form in a browser.
- A modal opened at its own address closes by a visit. Give the client a `navigate`
  to see it.

The package's own tests, in [`tests/client`](https://github.com/filipebraida/adonis-inertia-modal/tree/main/tests/client), have more cases.

## The whole flow

Focus, Esc and what is on top of what need a real browser. The modal is a dialog
with a name, as a person finds it:

```ts
// tests/browser/users/edit.spec.ts
import { expect, test } from '@playwright/test'

test('saves a new name', async ({ page }) => {
  await page.goto('/users')
  await page.getByRole('link', { name: 'Edit' }).first().click()

  const modal = page.getByRole('dialog', { name: 'Edit' })
  await modal.getByLabel('Name').fill('Lena Braun')
  await modal.getByRole('button', { name: 'Save' }).click()

  await expect(modal).toBeHidden()
  await expect(page.getByText('Lena Braun')).toBeVisible()
})
```
