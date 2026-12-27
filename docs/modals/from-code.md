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
`#name` is opened:

<!-- react -->

**React**

```tsx
// inertia/components/delete_button.tsx
import { router } from '@inertiajs/react'
import { Modal, useModalStack } from 'adonis-inertia-modal/react'

export function DeleteButton({ user }: { user: { id: number; name: string } }) {
  const { visitModal } = useModalStack()

  return (
    <>
      <button onClick={() => visitModal('#confirm', { props: { name: user.name } })}>Delete</button>

      <Modal name="confirm" aria-label="Delete user?" maxWidth="sm">
        {({ props, close }) => (
          <>
            <p>Delete {String(props.name)}?</p>
            <button onClick={() => close()}>Keep</button>
            <button
              onClick={() => router.delete(`/users/${user.id}`, { onSuccess: () => close() })}
            >
              Delete
            </button>
          </>
        )}
      </Modal>
    </>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/delete_button.vue -->
<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { Modal, useModalStack } from 'adonis-inertia-modal/vue'

const props = defineProps<{ user: { id: number; name: string } }>()
const { visitModal } = useModalStack()

const remove = (close: () => void) =>
  router.delete(`/users/${props.user.id}`, { onSuccess: () => close() })
</script>

<template>
  <button @click="visitModal('#confirm', { props: { name: user.name } })">Delete</button>

  <Modal v-slot="modal" name="confirm" aria-label="Delete user?" max-width="sm">
    <p>Delete {{ modal.props.name }}?</p>
    <button @click="modal.close()">Keep</button>
    <button @click="remove(modal.close)">Delete</button>
  </Modal>
</template>
```

<!-- /framework -->

- `<ModalLink href="#confirm">` opens it too, without props.
- Take `props` and `close` from `<Modal>` itself. `useModal()` does not see a local
  modal: it answers for the one around it, or with nothing.
- Each `name` is for one `<Modal>` on the page. In a list, put the modal outside
  the rows and pass the row in `props`.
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
