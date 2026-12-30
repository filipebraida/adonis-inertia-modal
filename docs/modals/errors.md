---
title: Errors
description: What happens when a modal cannot open, how to tell the person, and which answers are not treated as errors.
---

# Errors

A link can fail to open its modal: the record is gone, the person may not see it,
the network is down. This page covers those failures. Errors of a form are in
[Forms](./forms.md).

## What each answer does

| The server answers with                             | What happens                                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `inertia.modal()`                                   | The modal opens                                                                                        |
| A status of 400 or above                            | It fails, with the status in `error.response.status`                                                   |
| `inertia.render()`, or anything else                | It fails, with an error that says there was no modal                                                   |
| A redirect to another Inertia page, such as a login | That page is visited. It is not a failure                                                              |
| A new version of the assets                         | The browser loads the modal's own address. It is not a failure, but what was typed in the page is lost |

It also fails when the modal's component does not load, as when its file is gone after
a deploy.

Without a handler, a failure is written to the console and the person sees
nothing. A modal opened at its own address has no link to tell: if its component does
not load, that goes to the console too, and the page behind stays.

## Tell the person

<!-- react -->

**React**

```tsx
// inertia/components/edit_link.tsx
import { useState } from 'react'
import { ModalLink } from 'adonis-inertia-modal/react'

export function EditLink({ id }: { id: number }) {
  const [message, setMessage] = useState('')

  function failed(error: unknown) {
    const status = (error as { response?: { status?: number } }).response?.status
    setMessage(status === 403 ? 'You may not edit this user.' : 'Could not open.')
  }

  return (
    <>
      <ModalLink href={`/users/${id}/edit`} onStart={() => setMessage('')} onError={failed}>
        Edit
      </ModalLink>
      <span role="alert">{message}</span>
    </>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/edit_link.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import { ModalLink } from 'adonis-inertia-modal/vue'

defineProps<{ id: number }>()
const message = ref('')

function failed(error: unknown) {
  const status = (error as { response?: { status?: number } }).response?.status
  message.value = status === 403 ? 'You may not edit this user.' : 'Could not open.'
}
</script>

<template>
  <ModalLink :href="`/users/${id}/edit`" @start="message = ''" @error="failed">Edit</ModalLink>
  <span role="alert">{{ message }}</span>
</template>
```

<!-- /framework -->

Having a handler turns the console message off.

## One handler for the whole app

Modals use the same HTTP client as Inertia's visits, with its CSRF token. A
handler registered with [`http.onError`](https://inertiajs.com/http-requests)
hears of failures of both:

<!-- react -->

**React**

```ts
// inertia/app.tsx
import { http } from '@inertiajs/react'

http.onError((error) => {
  if (error.code !== 'ERR_CANCELLED') alert('Something went wrong')
})
```

<!-- vue -->

**Vue**

```ts
// inertia/app.ts
import { http } from '@inertiajs/vue3'

http.onError((error) => {
  if (error.code !== 'ERR_CANCELLED') alert('Something went wrong')
})
```

<!-- /framework -->

Choose one of the two for a given link, or the person is told twice. This handler
does not hear of an answer that arrived well but had no modal, nor of a component that
did not load.

## Leaving before it opens

Going to another page cancels an opening in progress. The modal does not appear
there, and `onError` does not run.
