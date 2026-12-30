---
title: Accessibility
description: What the modal does for keyboards and screen readers, the name you need to give it, and how to translate its close button.
---

# Accessibility

The modal is the browser's own `<dialog>`, so keyboards and screen readers already
know it. This page says what is done for you and what is left to do.

## Give it a name

A screen reader announces the name of the modal when it opens. Point to the title
with `aria-labelledby`, or write the name in `aria-label` when there is no title:

<!-- react -->

**React**

```tsx
// inertia/pages/users/delete.tsx
import { Modal } from 'adonis-inertia-modal/react'

export default function DeleteUser() {
  return (
    <Modal aria-labelledby="delete-title" aria-describedby="delete-text">
      <h1 id="delete-title">Delete user</h1>
      <p id="delete-text">This cannot be undone.</p>
    </Modal>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/pages/users/delete.vue -->
<script setup lang="ts">
import { Modal } from 'adonis-inertia-modal/vue'
</script>

<template>
  <Modal aria-labelledby="delete-title" aria-describedby="delete-text">
    <h1 id="delete-title">Delete user</h1>
    <p id="delete-text">This cannot be undone.</p>
  </Modal>
</template>
```

<!-- /framework -->

`aria-describedby` is for a short text worth hearing at once.

## Translate the close button

Its name is "Close". Change it in one modal with `closeLabel`, or in the whole
app, where slideovers have their own:

```ts
putConfig({
  modal: { closeLabel: 'Fechar' },
  slideover: { closeLabel: 'Fechar' },
})
```

`putConfig` comes from `adonis-inertia-modal/react` or `adonis-inertia-modal/vue`.
See [Configuration](../reference/configuration.md).

## Choose where the focus starts

The focus goes to the first control of your content. To start elsewhere, put the
`autofocus` attribute on that control:

<!-- react -->

**React**

```tsx
// inertia/components/name_field.tsx
export function NameField() {
  // React's own autoFocus does not write the attribute, which the dialog looks for.
  return <input aria-label="Name" ref={(input) => void input?.setAttribute('autofocus', '')} />
}
```

<!-- vue -->

**Vue**

```vue
<template>
  <input aria-label="Name" autofocus />
</template>
```

<!-- /framework -->

If the modal has no control of its own, the focus goes to the close button.

## What is done for you

- The focus stays in the modal and returns to what opened it. With
  [`history`](./links.md#close-with-the-back-button), it may do so only for a link in a
  persistent layout: when closing restores the page behind, its links are new ones.
- Esc closes it, after closing what is open inside.
- The page behind cannot be used or scrolled.
- For those who ask for reduced motion, the modal appears and leaves without
  moving.
