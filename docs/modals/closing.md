---
title: Closing
description: The ways a modal closes, how to keep it open or ask before discarding a form, and what runs when it closes.
---

# Closing

A modal closes with its button, Esc, a click outside, or your own code. This page
covers how to change that, and how to ask before losing a form.

## Close from your code

`<Modal>` gives `close` to its content. A component further inside takes it from
`useModal()`.

<!-- react -->

**React**

```tsx
// inertia/components/cancel_button.tsx
import { useModal } from 'adonis-inertia-modal/react'

export function CancelButton() {
  const modal = useModal()

  return <button onClick={() => modal?.close()}>Cancel</button>
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/cancel_button.vue -->
<script setup lang="ts">
import { useModal } from 'adonis-inertia-modal/vue'

const modal = useModal()
</script>

<template>
  <button @click="modal?.close()">Cancel</button>
</template>
```

<!-- /framework -->

To close every open modal, use
[`closeAll()`](./from-code.md#close-every-modal).

## Choose the ways out

Set these on `<Modal>`, on the link's `config`, or
[for the whole app](../reference/configuration.md):

| Option                       | Effect                                                            |
| ---------------------------- | ----------------------------------------------------------------- |
| `closeOnClickOutside: false` | A click outside does nothing                                      |
| `closeExplicitly: true`      | Esc and a click outside do nothing. The button and `close()` work |
| `closeButton: false`         | No × button. Give the person another way out                      |

Esc first closes what is open inside the modal, such as a select or a popover.

## Keep it open

`onBeforeClose` is asked every time, whatever way the modal is being closed.
Return `false` to keep it open.

<!-- react -->

**React**

```tsx
<Modal onBeforeClose={() => !form.processing}>…</Modal>
```

<!-- vue -->

**Vue**

```vue
<template>
  <Modal @before-close="() => !form.processing">…</Modal>
</template>
```

<!-- /framework -->

The answer is immediate: a promise does not work. An error thrown in it keeps the
modal open.

`close({ force: true })` closes without asking.

## Ask before discarding a form

Refuse the first time, ask in your own interface, and close with `force` when
the person agrees:

<!-- react -->

**React**

```tsx
// inertia/pages/users/edit.tsx
import { useState } from 'react'
import { useForm } from '@inertiajs/react'
import { Modal, useModal } from 'adonis-inertia-modal/react'

export default function EditUser({ user }: { user: { id: number; name: string } }) {
  const { close } = useModal()!
  const form = useForm({ name: user.name })
  const [asking, setAsking] = useState(false)

  return (
    <Modal
      aria-label="Edit user"
      onBeforeClose={() => {
        if (!form.isDirty) return true
        setAsking(true)
        return false
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          form.put(`/users/${user.id}`, { onSuccess: () => close({ force: true }) })
        }}
      >
        <input
          aria-label="Name"
          value={form.data.name}
          onChange={(event) => form.setData('name', event.target.value)}
        />
        {form.errors.name && <p role="alert">{form.errors.name}</p>}
        <button disabled={form.processing}>Save</button>
      </form>
      {asking && (
        <div role="alertdialog" aria-label="Discard changes?">
          <p>Discard changes?</p>
          <button onClick={() => setAsking(false)}>Keep editing</button>
          <button onClick={() => close({ force: true })}>Discard</button>
        </div>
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
import { ref } from 'vue'
import { useForm } from '@inertiajs/vue3'
import { Modal, useModal } from 'adonis-inertia-modal/vue'

const props = defineProps<{ user: { id: number; name: string } }>()
const modal = useModal()
const form = useForm({ name: props.user.name })
const asking = ref(false)

function guard() {
  if (!form.isDirty) return true
  asking.value = true
  return false
}

const leave = () => modal.value?.close({ force: true })
const save = () => form.put(`/users/${props.user.id}`, { onSuccess: leave })
</script>

<template>
  <Modal aria-label="Edit user" @before-close="guard">
    <form @submit.prevent="save">
      <input v-model="form.name" aria-label="Name" />
      <p v-if="form.errors.name" role="alert">{{ form.errors.name }}</p>
      <button :disabled="form.processing">Save</button>
    </form>
    <div v-if="asking" role="alertdialog" aria-label="Discard changes?">
      <p>Discard changes?</p>
      <button @click="asking = false">Keep editing</button>
      <button @click="leave">Discard</button>
    </div>
  </Modal>
</template>
```

<!-- /framework -->

Close with `force` after saving too: right after a successful submit, the form
still counts as changed.

## What runs, in order

1. `onBeforeClose` of `<Modal>`, unless forced.
2. `onClose` of `<Modal>`, then that of the link or call that opened it.
3. The closing transition, during which the modal takes no click and no key, then
   `onAfterLeave` of the opener.

Each runs once. An error in `onClose` or `onAfterLeave` does not keep the modal on
the screen.

## A modal opened at its own address

It closes by visiting the page behind it. Until that page arrives, the modal stays
on the screen with what was typed. If the visit fails, it is still there to try
again. `onClose` runs when the page arrives, and there is no transition.

## When another page arrives

A visit to another page closes the modals over it. `onAfterLeave` runs.
`onClose` does not, unless a close had been asked for, and `onBeforeClose` is not
asked.
