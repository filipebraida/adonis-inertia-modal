---
title: Forms
description: Submit a form from a modal with useForm, show its errors, decide when the modal closes, and know what a redirect does.
---

# Forms

A form in a modal is a normal Inertia form. This page shows how to close the
modal after saving and what each answer of the server does to it. For a first
form step by step, see
[Getting started](../start/getting-started.md#save-from-the-modal).

<!-- react -->

**React**

```tsx
// inertia/pages/notes/create.tsx
import { useForm } from '@inertiajs/react'
import { Modal } from 'adonis-inertia-modal/react'

export default function CreateNote() {
  const form = useForm({ title: '' })

  return (
    <Modal aria-label="New note">
      {({ close }) => (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            form.post('/notes', { onSuccess: () => close() })
          }}
        >
          <input
            aria-label="Title"
            value={form.data.title}
            onChange={(event) => form.setData('title', event.target.value)}
          />
          {form.errors.title && <p role="alert">{form.errors.title}</p>}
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
<!-- inertia/pages/notes/create.vue -->
<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import { Modal } from 'adonis-inertia-modal/vue'

const form = useForm({ title: '' })
</script>

<template>
  <Modal v-slot="{ close }" aria-label="New note">
    <form @submit.prevent="form.post('/notes', { onSuccess: () => close() })">
      <input v-model="form.title" aria-label="Title" />
      <p v-if="form.errors.title" role="alert">{{ form.errors.title }}</p>
      <button :disabled="form.processing">Save</button>
    </form>
  </Modal>
</template>
```

<!-- /framework -->

## What the answer does to the modal

The controller answers as for any form, usually with `response.redirect().back()`.

| The server                                       | The modal                                                |
| ------------------------------------------------ | -------------------------------------------------------- |
| Refuses the form, with errors                    | Stays, with what was typed                               |
| Redirects back                                   | Stays until you close it. The page behind has fresh data |
| Redirects to another page                        | Closes                                                   |
| Redirects to the same page with other parameters | Closes                                                   |

So a form saved with `redirect().back()` needs the `close()` of the examples. To keep
the modal open for another entry, call `form.reset()` instead.

### When the page behind has a query string

`redirect().back()` drops the query string, as in `/users?page=2`, unless
`forwardQueryString` is on in the app. The modal takes this in two ways:

- **A refused form** keeps it open. The same is true when the query comes back
  written another way, such as `roles[]=a` as `roles[0]=a`.
- **An accepted form** finds a page with other parameters, so the modal closes by
  itself, without `onClose`. To keep it open, turn
  `forwardQueryString` on. A list in the query, such as `roles[]=a`, closes it even then,
  because it comes back written another way.

## Read the errors elsewhere

`form.errors` belongs to that form. `useModal()` also has `errors`, the ones
Inertia shares with the page, for a component that does not receive the form.

<!-- react -->

**React**

```tsx
// inertia/components/error_count.tsx
import { useModal } from 'adonis-inertia-modal/react'

export function ErrorCount() {
  const count = Object.keys(useModal()?.errors ?? {}).length

  return count > 0 ? <p>{count} to fix</p> : null
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/error_count.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useModal } from 'adonis-inertia-modal/vue'

const modal = useModal()
const count = computed(() => Object.keys(modal.value?.errors ?? {}).length)
</script>

<template>
  <p v-if="count > 0">{{ count }} to fix</p>
</template>
```

<!-- /framework -->

## Related

- [Ask before discarding a form](./closing.md#ask-before-discarding-a-form)
- [Update the modal below](./stacking.md#update-the-modal-below) after saving in
  one on top
