---
title: Open from code
description: Open a modal without a link, use a modal that needs no server, and close every open modal at once.
---

# Open from code

Not every modal starts from a link. This page covers opening one from your code,
and modals whose content is already in the page.

## Open a route

`useModalStack()` works in any component under the setup of
[Getting started](../start/getting-started.md#set-up-the-client).

<!-- react -->

**React**

```tsx
// inertia/components/shortcut_button.tsx
import { useModalStack } from 'adonis-inertia-modal/react'

export function ShortcutButton() {
  const { visitModal } = useModalStack()

  function open() {
    visitModal('/users/create', { config: { slideover: true } }).catch(() => {})
  }

  return <button onClick={open}>New user</button>
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/shortcut_button.vue -->
<script setup lang="ts">
import { useModalStack } from 'adonis-inertia-modal/vue'

const { visitModal } = useModalStack()

function open() {
  visitModal('/users/create', { config: { slideover: true } }).catch(() => {})
}
</script>

<template>
  <button @click="open">New user</button>
</template>
```

<!-- /framework -->

The options are those of the link, with two differences: `slideover` goes inside
`config`, and events of the modal go in `listeners`. They are all in
[Components and hooks](../reference/components.md#visitmodal).

The promise rejects when the modal does not open, even with `onError`, and also
when the person was sent to another page. Without a `catch`, the browser reports
an unhandled error.

## A modal without the server

For a question or a short text, give `<Modal>` a `name`. It draws nothing until
`#name` is opened. Use each name once on a page: in a list, put the modal outside
the rows, and send it the row in `props`.

<!-- react -->

**React**

```tsx
// inertia/components/user_list.tsx
import { router } from '@inertiajs/react'
import { Modal, useModalStack } from 'adonis-inertia-modal/react'

export function UserList({ users }: { users: { id: number; name: string }[] }) {
  const { visitModal } = useModalStack()

  return (
    <>
      <ul>
        {users.map((user) => (
          <li key={user.id}>
            {user.name}
            <button onClick={() => visitModal('#confirm', { props: { user } })}>Delete</button>
          </li>
        ))}
      </ul>

      <Modal name="confirm" aria-label="Delete user?" maxWidth="sm">
        {({ props, close }) => {
          const user = props.user as { id: number; name: string }

          return (
            <>
              <p>Delete {user.name}?</p>
              <button onClick={() => close()}>Keep</button>
              <button
                onClick={() => router.delete(`/users/${user.id}`, { onSuccess: () => close() })}
              >
                Delete
              </button>
            </>
          )
        }}
      </Modal>
    </>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/user_list.vue -->
<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { Modal, useModalStack } from 'adonis-inertia-modal/vue'

type User = { id: number; name: string }

defineProps<{ users: User[] }>()
const { visitModal } = useModalStack()

const remove = (user: User, close: () => void) =>
  router.delete(`/users/${user.id}`, { onSuccess: () => close() })
</script>

<template>
  <ul>
    <li v-for="user in users" :key="user.id">
      {{ user.name }}
      <button @click="visitModal('#confirm', { props: { user } })">Delete</button>
    </li>
  </ul>

  <Modal v-slot="{ props, close }" name="confirm" aria-label="Delete user?" max-width="sm">
    <p>Delete {{ (props.user as User).name }}?</p>
    <button @click="close()">Keep</button>
    <button @click="remove(props.user as User, close)">Delete</button>
  </Modal>
</template>
```

<!-- /framework -->

- `<ModalLink href="#confirm">` opens it too, without props.
- Take `props` and `close` from `<Modal>` itself. `useModal()` does not see a local
  modal: it answers for the one around it, or with nothing.
- It has no address, so it cannot be shared or reloaded.

## Close every modal

<!-- react -->

**React**

```tsx
// inertia/components/done_button.tsx
import { useModalStack } from 'adonis-inertia-modal/react'

export function DoneButton() {
  const { closeAll } = useModalStack()

  return <button onClick={() => closeAll()}>Done</button>
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/done_button.vue -->
<script setup lang="ts">
import { useModalStack } from 'adonis-inertia-modal/vue'

const { closeAll } = useModalStack()
</script>

<template>
  <button @click="closeAll()">Done</button>
</template>
```

<!-- /framework -->

It starts from the top and stops at the first modal that
[refuses to close](./closing.md#keep-it-open).
