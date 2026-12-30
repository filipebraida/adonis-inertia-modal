---
title: Links
description: Open a route in a modal or a slideover with ModalLink, prefetch it, close it with the Back button, or open it as a page.
---

# Links

`<ModalLink>` opens a route in a modal. This page covers what it can do beyond
`href`. The route must return [`inertia.modal()`](../server/modals.md).

<!-- react -->

**React**

```tsx
// inertia/components/user_links.tsx
import { ModalLink } from 'adonis-inertia-modal/react'

export function UserLinks() {
  return (
    <>
      <ModalLink href="/users/1">Open</ModalLink>
      <ModalLink href="/users/create" slideover>
        New user
      </ModalLink>
      <ModalLink href="/users/1" config={{ maxWidth: 'lg' }}>
        Open wider
      </ModalLink>
      <ModalLink href="/reports" method="post" data={{ month: 5 }} as="button" type="button">
        {({ loading }) => (loading ? 'Building…' : 'Build the report')}
      </ModalLink>
    </>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/user_links.vue -->
<script setup lang="ts">
import { ModalLink } from 'adonis-inertia-modal/vue'
</script>

<template>
  <ModalLink href="/users/1">Open</ModalLink>
  <ModalLink href="/users/create" slideover>New user</ModalLink>
  <ModalLink href="/users/1" :config="{ maxWidth: 'lg' }">Open wider</ModalLink>
  <ModalLink
    v-slot="{ loading }"
    href="/reports"
    method="post"
    :data="{ month: 5 }"
    as="button"
    type="button"
  >
    {{ loading ? 'Building…' : 'Build the report' }}
  </ModalLink>
</template>
```

<!-- /framework -->

- `slideover` opens from the side of the screen.
- `config` changes [how this modal looks and closes](../reference/configuration.md).
- `method`, `data` and `headers` are those of the request. With `GET`, `data`
  goes in the query string.
- `as` is the element or component to draw, `a` by default. Use a button for
  what is not a `GET`.
- `loading` is true from the click until the modal opens. Clicks in between are
  ignored.

A click with Ctrl or Cmd opens the modal's address in a new tab, as with any link. A
link with `data`, `headers` or another `method` opens its modal even then, because the
address alone would not be the same request. All props and events are in
[Components and hooks](../reference/components.md#modallink).

## Know when it opens and closes

<!-- react -->

**React**

```tsx
// inertia/components/edit_link.tsx
import { ModalLink } from 'adonis-inertia-modal/react'

export function EditLink({ onDone }: { onDone: () => void }) {
  return (
    <ModalLink href="/users/1/edit" onSuccess={() => console.log('open')} onAfterLeave={onDone}>
      Edit
    </ModalLink>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/edit_link.vue -->
<script setup lang="ts">
import { ModalLink } from 'adonis-inertia-modal/vue'

const emit = defineEmits<{ done: [] }>()
const opened = () => console.log('open')
</script>

<template>
  <ModalLink href="/users/1/edit" @success="opened" @after-leave="emit('done')">Edit</ModalLink>
</template>
```

<!-- /framework -->

In order: start, success (or [error](./errors.md)), close, and after leave, when
the modal is off the screen. Any other event is one
[the modal sends](./stacking.md#send-an-event-to-the-opener).

## Prefetch

`prefetch` fetches the modal before the click, so that it opens at once:

<!-- react -->

**React**

```tsx
<ModalLink href="/users/1" prefetch="hover" cacheFor={60_000}>
  Open
</ModalLink>
```

<!-- vue -->

**Vue**

```vue
<template>
  <ModalLink href="/users/1" prefetch="hover" :cache-for="60_000">Open</ModalLink>
</template>
```

<!-- /framework -->

- `hover` (or just `prefetch`) after the pointer rests on the link for 75 ms;
- `click` when the mouse button goes down;
- `mount` as soon as the link appears;
- or a list of them.

`cacheFor` is in milliseconds, 30 seconds by default. While it lasts, every open
shows the data that was fetched, so keep it short for what changes.

## Close with the Back button

With `history`, opening adds an entry to the browser's history, and Back closes
the modal. Closing it another way takes that entry out.

<!-- react -->

**React**

```tsx
<ModalLink href="/users/1" history>
  Open
</ModalLink>
```

<!-- vue -->

**Vue**

```vue
<template>
  <ModalLink href="/users/1" history>Open</ModalLink>
</template>
```

<!-- /framework -->

Leave it off for a form that must not be lost:

- When the modal closes, the browser goes back one entry, and Inertia restores the page
  behind. What was typed in that page is lost, unless you
  [remember it](https://inertiajs.com/remembering-state).
- If the page behind was updated in the meantime, by a saved form, polling or infinite
  scroll, closing the modal another way does not go back, because that would undo the
  update. The entry stays, and Back has to be pressed once more.
- When [`onBeforeClose`](./closing.md#keep-it-open) is asked, Back has already
  happened. A refusal keeps the modal open, but not its history entry, nor always
  what was typed in it.
- Forward does not open the modal again.

## Open as a page instead

With `navigate`, the link makes a normal Inertia visit to the modal's address.
Use it where a modal does not fit, such as a small screen:

<!-- react -->

**React**

```tsx
// inertia/components/responsive_link.tsx
import { ModalLink } from 'adonis-inertia-modal/react'

export function ResponsiveLink({ small }: { small: boolean }) {
  return (
    <ModalLink href="/users/1" navigate={small}>
      Open
    </ModalLink>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/responsive_link.vue -->
<script setup lang="ts">
import { ModalLink } from 'adonis-inertia-modal/vue'

defineProps<{ small: boolean }>()
</script>

<template>
  <ModalLink href="/users/1" :navigate="small">Open</ModalLink>
</template>
```

<!-- /framework -->

It is a `GET` of `href`. The link's `method`, `data` and `headers` are not sent, and
its events do not run, except those of `prefetch`. A link to `#name` still opens its
[local modal](./from-code.md#a-modal-without-the-server).

The route decides what comes: `inertia.render()` gives a full page, and
`inertia.modal()` a modal over its own page behind.

`putConfig('navigate', true)` makes it the default for every link, those with
another `method` included: give them `navigate={false}`, or `:navigate="false"` in Vue.

`prefetch` works here too, through Inertia's own cache. Its `prefetched` event then
means that the request was sent, not that it arrived.
