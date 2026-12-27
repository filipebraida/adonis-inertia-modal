---
title: Stacking and events
description: Open a modal from another one, send an event to what opened it, and update the modal below.
---

# Stacking and events

A modal can open another. The new one goes on top, and closing it returns to the
one below. This page covers how they talk to each other.

## Open one from another

Use a [`<ModalLink>`](./links.md) inside the modal. There is nothing to set up.
Esc and a click outside close only the one on top.

## Send an event to the opener

`emit` sends an event from the modal to the link that opened it. The link listens
with a prop of your choice:

<!-- react -->

**React**

```tsx
// inertia/components/role_field.tsx
import { useState } from 'react'
import { ModalLink } from 'adonis-inertia-modal/react'

export function RoleField() {
  const [role, setRole] = useState('')

  return (
    <>
      <output>{role}</output>
      <ModalLink href="/roles/pick" onPicked={(name: string) => setRole(name)}>
        Choose a role
      </ModalLink>
    </>
  )
}
```

```tsx
// inertia/pages/roles/pick.tsx
import { Modal } from 'adonis-inertia-modal/react'

export default function PickRole({ roles }: { roles: string[] }) {
  return (
    <Modal aria-label="Choose a role">
      {({ emit, close }) =>
        roles.map((role) => (
          <button
            key={role}
            onClick={() => {
              emit('picked', role)
              close()
            }}
          >
            {role}
          </button>
        ))
      }
    </Modal>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/role_field.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import { ModalLink } from 'adonis-inertia-modal/vue'

const role = ref('')
</script>

<template>
  <output>{{ role }}</output>
  <ModalLink href="/roles/pick" @picked="(name: string) => (role = name)">Choose a role</ModalLink>
</template>
```

```vue
<!-- inertia/pages/roles/pick.vue -->
<script setup lang="ts">
import { Modal, useModal } from 'adonis-inertia-modal/vue'

defineProps<{ roles: string[] }>()
const modal = useModal()

function pick(role: string) {
  modal.value?.emit('picked', role)
  modal.value?.close()
}
</script>

<template>
  <Modal aria-label="Choose a role">
    <button v-for="role in roles" :key="role" @click="pick(role)">{{ role }}</button>
  </Modal>
</template>
```

<!-- /framework -->

The event `picked` reaches `onPicked` in React and `@picked` in Vue. Every
listener on a `<ModalLink>` that is not one of
[its own](../reference/components.md#modallink) works this way, so `onFocus` there
is not the focus of the link.

Two rules for the name:

- Write it in camelCase in `emit`: `emit('rolePicked')` reaches `onRolePicked` and
  `@role-picked`.
- `start`, `success`, `error`, `close`, `afterLeave`, `prefetching` and `prefetched` belong
  to the link, so an event with one of these names does not arrive.

It works from a page too: the opener does not have to be a modal.

## Update the modal below

After saving in the modal on top, the page behind has fresh data, but the modal
below keeps the props it opened with. Ask it to reload:

<!-- react -->

**React**

```tsx
// inertia/components/save_role.tsx
import { useForm } from '@inertiajs/react'
import { useModal } from 'adonis-inertia-modal/react'

export function SaveRole() {
  const modal = useModal()!
  const form = useForm({ name: 'Editor' })

  function saved() {
    modal.getParentModal()?.reload({ only: ['roles'] })
    modal.close()
  }

  return <button onClick={() => form.post('/roles', { onSuccess: saved })}>Save</button>
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/save_role.vue -->
<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import { useModal } from 'adonis-inertia-modal/vue'

const modal = useModal()
const form = useForm({ name: 'Editor' })

function saved() {
  modal.value?.getParentModal()?.reload({ only: ['roles'] })
  modal.value?.close()
}
</script>

<template>
  <button @click="form.post('/roles', { onSuccess: saved })">Save</button>
</template>
```

<!-- /framework -->

A modal below that was opened at its own address is part of the page, so the answer to
the form already updates it.

`getParentModal()` is the modal directly below and `getChildModal()` the one
directly above. Both are `null` when there is none.

## Know when it is covered

A modal receives `blur` when another opens on top of it, and `focus` when it is on
top again. Listen with `on`, which returns the function that stops listening:

<!-- react -->

**React**

```tsx
// inertia/components/pause_video.tsx
import { useEffect } from 'react'
import { useModal } from 'adonis-inertia-modal/react'

export function PauseVideo({ onPause }: { onPause: () => void }) {
  const modal = useModal()

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => modal?.on('blur', onPause), [modal?.id])

  return null
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/pause_video.vue -->
<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { useModal } from 'adonis-inertia-modal/vue'

const emit = defineEmits<{ pause: [] }>()
const stop = useModal().value?.on('blur', () => emit('pause'))
onBeforeUnmount(() => stop?.())
</script>

<template><span hidden /></template>
```

<!-- /framework -->
