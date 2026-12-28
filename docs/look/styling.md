---
title: Styling
description: Change the size, position, colours and spacing of a modal, turn it into a bottom sheet, or draw your own.
---

# Styling

The package brings its own small stylesheet and asks for no CSS framework. This
page goes from the simplest change to drawing the whole modal yourself.

## Size and position

<!-- react -->

**React**

```tsx
<Modal maxWidth="lg" position="top">
  …
</Modal>
```

<!-- vue -->

**Vue**

```vue
<template>
  <Modal max-width="lg" position="top">…</Modal>
</template>
```

<!-- /framework -->

- `maxWidth`: `sm`, `md`, `lg`, `xl`, `2xl` to `7xl`, or `full`. A modal starts at
  `2xl` and a slideover at `md`.
- `position`: `center`, `top` or `bottom` for a modal, `right` or `left` for a
  slideover.

The link can set the same in `config`, and `putConfig` for the whole app. The
order between them is in
[Configuration](../reference/configuration.md#which-one-wins).

## Colours and spacing

Set these variables on `.im-dialog`, in your own CSS:

```css
.im-dialog {
  --im-backdrop: rgb(0 0 0 / 0.7);
  --im-panel-background: var(--color-card);
  --im-panel-color: var(--color-card-foreground);
  --im-panel-radius: 0.75rem;
  --im-panel-padding: 1.5rem;
  --im-panel-shadow: none;
}
```

The panel is white until you do. If your app has a dark theme, set at least the
background and the colour for it.

## Your own classes

`panelClasses` and `paddingClasses` are added to the panel, for Tailwind or any
other CSS:

<!-- react -->

**React**

```tsx
<Modal panelClasses="border border-zinc-200">…</Modal>
```

<!-- vue -->

**Vue**

```vue
<template>
  <Modal panel-classes="border border-zinc-200">…</Modal>
</template>
```

<!-- /framework -->

With Tailwind 4, a class cannot change what the package already sets: background,
colour, radius, padding, shadow and width. Use the variables above for those.

These are the classes the package draws with:

| Class                                         | What it is                              |
| --------------------------------------------- | --------------------------------------- |
| `.im-dialog`                                  | The `<dialog>`, which covers the screen |
| `.im-dialog::backdrop`                        | The shade over the page                 |
| `.im-modal`, `.im-slideover`                  | Which of the two it is                  |
| `.im-position-{center,top,bottom,left,right}` | Where it sits                           |
| `.im-panel`                                   | The box with your content               |
| `.im-max-w-{sm…7xl,full}`                     | Its width                               |
| `.im-close-button`                            | The × button                            |

## Motion

The panel takes 150 ms to enter and to leave. The way in uses
`@starting-style`, and the way out the attribute `data-leaving`, which stays on the
dialog while the panel's `transition-duration` lasts. Change that duration in your
CSS and the modal waits for it. There is no motion for those who ask for less.

For a way out with a duration of its own, set it under `data-leaving`:

```css
.im-dialog[data-leaving] .im-panel,
.im-dialog[data-leaving]::backdrop {
  transition-duration: 100ms;
}
```

The modal waits for the panel only, so do not make the shade take longer than it.

## Bottom sheet on small screens

A panel taller than the screen scrolls with the dialog. For a sheet at the bottom,
CSS is enough:

```css
@media (max-width: 640px) {
  .im-modal {
    align-items: flex-end;
    padding: 0;
  }
  .im-modal .im-panel {
    max-width: none;
    max-height: 85dvh;
    overflow: auto;
    border-radius: 1rem 1rem 0 0;
    padding-bottom: max(1.5rem, env(safe-area-inset-bottom));
  }
  .im-modal[data-leaving] .im-panel {
    transform: translateY(100%);
  }
  @starting-style {
    .im-modal[open] .im-panel {
      transform: translateY(100%);
    }
  }
}
```

## Draw it yourself

`<HeadlessModal>` takes the place of `<Modal>` and draws nothing. It gives you the
modal, and the rest is yours:

<!-- react -->

**React**

```tsx
// inertia/pages/users/show.tsx
import { HeadlessModal } from 'adonis-inertia-modal/react'

export default function ShowUser({ user }: { user: { name: string } }) {
  return (
    <HeadlessModal>
      {({ close }) => (
        <aside aria-label="User">
          <p>{user.name}</p>
          <button onClick={() => close()}>Close</button>
        </aside>
      )}
    </HeadlessModal>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/pages/users/show.vue -->
<script setup lang="ts">
import { HeadlessModal } from 'adonis-inertia-modal/vue'

defineProps<{ user: { name: string } }>()
</script>

<template>
  <HeadlessModal v-slot="{ close }">
    <aside aria-label="User">
      <p>{{ user.name }}</p>
      <button @click="close()">Close</button>
    </aside>
  </HeadlessModal>
</template>
```

<!-- /framework -->

What `<Modal>` did is then up to you: the focus, Esc, the scroll of the page, the
transition and the names for screen readers. The options of this page do not apply,
and there is no `onBeforeClose`. It disappears as soon as it is closed.
