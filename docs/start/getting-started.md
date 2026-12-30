---
title: Getting started
description: From the install to a form that opens in a modal, shows its errors and saves, in React or Vue.
---

# Getting started

This page takes you from the install to a form that opens in a modal, shows
its validation errors and saves. Follow the sections in order.

You need an AdonisJS 7 app with Inertia already set up, and a page to open the
modal from. The examples use a list of users, whose route is named
`users.index`.

If you already use the package, the [changelog](../changelog.md) says what each
version changed.

## Requirements

- `@adonisjs/core` ^7
- `@adonisjs/inertia` ^5, which asks for an Inertia client of 3.4 or newer, and
  for React 19.2.3 or Vue 3.5.17 at least
- React 19 with `@inertiajs/react` ^3, **or** Vue 3 with `@inertiajs/vue3` ^3

## Install

```sh
node ace add adonis-inertia-modal
```

`add` installs the package with your package manager and runs its `configure`
hook, which registers the provider and prints the steps of the next section.

To do it yourself instead:

```sh
npm i adonis-inertia-modal
node ace configure adonis-inertia-modal
```

## Set up the client

Import the styles and register the package where your app starts.

<!-- react -->

**React**

```tsx
// inertia/app.tsx
import 'adonis-inertia-modal/styles.css'
import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react'
import { ModalRoot, ModalStackProvider } from 'adonis-inertia-modal/react'
import { createRoot } from 'react-dom/client'

createInertiaApp({
  resolve: (name) =>
    resolvePageComponent(
      `./pages/${name}.tsx`,
      import.meta.glob<ResolvedComponent>('./pages/**/*.tsx')
    ),
  setup({ el, App, props }) {
    createRoot(el).render(
      <ModalStackProvider>
        <App {...props}>
          {({ renderPage }) => (
            <>
              {renderPage()}
              <ModalRoot />
            </>
          )}
        </App>
      </ModalStackProvider>
    )
  },
})
```

`renderPage` needs `@inertiajs/react` 3.12 or newer. It draws the page with its layouts,
and `<ModalRoot />` draws the modals beside it, on every page. Do not render another one
in a layout: each modal would open twice. The modals are outside your layouts, so a
context they use has to be provided around `<App>`.

With an SSR entry, write the same tree there, or React reports a hydration mismatch, and
replace `createRoot(el).render(…)` here with `hydrateRoot(el, …)`: `createRoot` discards the
server's HTML.

**Before 3.12**, keep `<App {...props} />` and render `<ModalRoot />` in the layouts, once
on every page, including the login and error pages:

```tsx
// inertia/layouts/app_layout.tsx
import { ModalRoot } from 'adonis-inertia-modal/react'
import type { ReactNode } from 'react'

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <ModalRoot />
    </>
  )
}
```

<!-- vue -->

**Vue**

```ts
// inertia/app.ts
import 'adonis-inertia-modal/styles.css'
import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import { createInertiaApp } from '@inertiajs/vue3'
import { modal, ModalRoot } from 'adonis-inertia-modal/vue'
import { createApp, h, type DefineComponent } from 'vue'

const resolve = (name: string) =>
  resolvePageComponent(`./pages/${name}.vue`, import.meta.glob<DefineComponent>('./pages/**/*.vue'))

createInertiaApp({
  resolve,
  setup({ el, App, props, plugin }) {
    createApp({ render: () => [h(App, props), h(ModalRoot)] })
      .use(plugin)
      // The same resolver, so that a modal finds its page as Inertia does.
      .use(modal, { resolveComponent: resolve })
      .mount(el)
  },
})
```

`<ModalRoot />` draws the modals beside the page, on every page. Keep it after `App`, which
sets the page it reads. Do not render another one in a layout: each modal would open twice.
The modals are outside your layouts, so what they `inject` has to come from around both:
from `.provide()` on the app, or from a component that wraps them. With the `TuyauProvider`
of the AdonisJS starter kit, `render` returns
`h(TuyauProvider, { client }, { default: () => [h(App, props), h(ModalRoot)] })`.

With an SSR entry, write the same tree there, or Vue reports a hydration mismatch, and use
`createSSRApp` here: `createApp` discards the server's HTML.

**If your modals need what a layout provides**, leave `h(ModalRoot)` out and render
`<ModalRoot />` in the layouts, once on every page, including the login and error pages:

```vue
<!-- inertia/layouts/app_layout.vue -->
<script setup lang="ts">
import { ModalRoot } from 'adonis-inertia-modal/vue'
</script>

<template>
  <slot />
  <ModalRoot />
</template>
```

<!-- /framework -->

On a page without `<ModalRoot />`, the package does not see that the person left: a modal
open before the login page can come back after it.

## Return a modal

`inertia.modal()` takes the page to show, its props and the page behind it.
Return it as you would return `inertia.render()`:

```ts
// app/controllers/users_controller.ts
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'

export default class UsersController {
  async edit({ inertia, params }: HttpContext) {
    const user = await User.findOrFail(params.id)

    return inertia.modal('users/edit', { user }, { route: 'users.index' })
  }
}
```

```ts
// start/routes.ts
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.get('/users', [controllers.Users, 'index']).as('users.index')
router.get('/users/:id/edit', [controllers.Users, 'edit']).as('users.edit')
```

The third argument is required. It names the page behind the modal, by route
or by address, and is where the modal goes when it closes:

```ts
inertia.modal('users/edit', { user }, { route: 'users.index' })
inertia.modal('users/edit', { user }, { route: 'users.show', params: { id: user.id } })
inertia.modal('users/edit', { user }, { url: '/users' })
```

The same route opens in two ways:

- **From a link in the app**, over the page the person is on. The browser keeps
  the address of that page, so a reload shows it without the modal.
- **At its own address**, typed or shared, as `/users/1/edit`. The server draws
  the page behind it, with the modal on top, and a reload keeps both.

[How it works](./how-it-works.md) explains the difference.

## Write the modal's page

The page wraps itself in `<Modal>`, which draws the dialog and gives you
`close`. Everything else is a page like the others.

<!-- react -->

**React**

```tsx
// inertia/pages/users/edit.tsx
import { Modal } from 'adonis-inertia-modal/react'

export default function EditUser({ user }: { user: { id: number; name: string } }) {
  return (
    <Modal aria-labelledby="edit-title">
      {({ close }) => (
        <>
          <h1 id="edit-title">{user.name}</h1>
          <button onClick={() => close()}>Close</button>
        </>
      )}
    </Modal>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/pages/users/edit.vue -->
<script setup lang="ts">
import { Modal } from 'adonis-inertia-modal/vue'

defineProps<{ user: { id: number; name: string } }>()
</script>

<template>
  <Modal v-slot="{ close }" aria-labelledby="edit-title">
    <h1 id="edit-title">{{ user.name }}</h1>
    <button @click="close()">Close</button>
  </Modal>
</template>
```

<!-- /framework -->

It is the browser's own `<dialog>`: the focus stays inside, Esc and a click
outside close it, and the focus returns to what opened it.

## Open it with `<ModalLink>`

Use `<ModalLink>` where you would use Inertia's `<Link>`. The page keeps what
was typed in it and where it was scrolled.

<!-- react -->

**React**

```tsx
// inertia/pages/users/index.tsx
import { ModalLink } from 'adonis-inertia-modal/react'

export default function Users({ users }: { users: { id: number; name: string }[] }) {
  return (
    <ul>
      {users.map((user) => (
        <li key={user.id}>
          {user.name} <ModalLink href={`/users/${user.id}/edit`}>Edit</ModalLink>
        </li>
      ))}
    </ul>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/pages/users/index.vue -->
<script setup lang="ts">
import { ModalLink } from 'adonis-inertia-modal/vue'

defineProps<{ users: { id: number; name: string }[] }>()
</script>

<template>
  <ul>
    <li v-for="user in users" :key="user.id">
      {{ user.name }} <ModalLink :href="`/users/${user.id}/edit`">Edit</ModalLink>
    </li>
  </ul>
</template>
```

<!-- /framework -->

Add `slideover` to the link and the same page opens from the side of the
screen.

## Save from the modal

Use Inertia's `useForm`, as in any page, and close the modal when the server
accepts the form.

<!-- react -->

**React**

```tsx
// inertia/pages/users/edit.tsx
import { useForm } from '@inertiajs/react'
import { Modal } from 'adonis-inertia-modal/react'

export default function EditUser({ user }: { user: { id: number; name: string } }) {
  const form = useForm({ name: user.name })

  return (
    <Modal aria-labelledby="edit-title">
      {({ close }) => (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            form.put(`/users/${user.id}`, { onSuccess: () => close() })
          }}
        >
          <h1 id="edit-title">Edit {user.name}</h1>
          <label>
            Name
            <input
              value={form.data.name}
              onChange={(event) => form.setData('name', event.target.value)}
            />
          </label>
          {form.errors.name && <p role="alert">{form.errors.name}</p>}
          <button disabled={form.processing}>Save</button>
        </form>
      )}
    </Modal>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/pages/users/edit.vue -->
<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import { Modal } from 'adonis-inertia-modal/vue'

const props = defineProps<{ user: { id: number; name: string } }>()
const form = useForm({ name: props.user.name })
</script>

<template>
  <Modal v-slot="{ close }" aria-labelledby="edit-title">
    <form @submit.prevent="form.put(`/users/${user.id}`, { onSuccess: () => close() })">
      <h1 id="edit-title">Edit {{ user.name }}</h1>
      <label>
        Name
        <input v-model="form.name" />
      </label>
      <p v-if="form.errors.name" role="alert">{{ form.errors.name }}</p>
      <button :disabled="form.processing">Save</button>
    </form>
  </Modal>
</template>
```

<!-- /framework -->

Add the route that saves, and what it accepts:

```ts
// start/routes.ts
router.put('/users/:id', [controllers.Users, 'update']).as('users.update')
```

```ts
// app/validators/user.ts
import vine from '@vinejs/vine'

export const updateUserValidator = vine.create({
  name: vine.string().trim().maxLength(100),
})
```

The method knows nothing about the modal. It redirects back, as for any form:

```ts
// app/controllers/users_controller.ts
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import { updateUserValidator } from '#validators/user'

export default class UsersController {
  // …edit, as above

  async update({ request, params, response }: HttpContext) {
    const user = await User.findOrFail(params.id)
    await user.merge(await request.validateUsing(updateUserValidator)).save()

    return response.redirect().back()
  }
}
```

When validation fails, the modal stays open with what was typed and the errors
of each field. A redirect to another page closes it.

## Where to go next

- [Closing](../modals/closing.md): ask before discarding a form
- [Errors](../modals/errors.md): tell the person when a modal cannot open
- [Open from code](../modals/from-code.md): open without a link, or without the server
- [Styling](../look/styling.md): sizes, colours and a dark theme
- [Popovers and selects](../look/popovers.md): read it before using a select from a
  component library in a modal
- [Testing](../operate/testing.md): the server's answer, a component and the whole flow
