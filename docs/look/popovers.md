---
title: Popovers and selects
description: Why a select or popover can open behind a modal, and the one line that puts it on top, in React and Vue.
---

# Popovers and selects

A select, combobox or popover from a component library may open **behind** the
modal, where nobody sees it. This page has the fix. The browser's own `<select>`
does not need it.

## Why it happens

The browser draws an open `<dialog>` above everything else, and no `z-index` goes
over it. Libraries such as Radix, Base UI, Reka UI and shadcn/ui put their popovers
at the end of `<body>`, which is under the dialog.

## The fix

Draw the popover inside the modal. `useModalContainer()` gives you the element to
use as its container:

<!-- react -->

**React**

```tsx
// inertia/components/app_select.tsx
import * as Select from '@radix-ui/react-select'
import { useModalContainer } from 'adonis-inertia-modal/react'
import type { ReactNode } from 'react'

export function AppSelect({ children }: { children: ReactNode }) {
  const container = useModalContainer()

  return (
    <Select.Root>
      <Select.Trigger>
        <Select.Value placeholder="Choose" />
      </Select.Trigger>
      <Select.Portal container={container ?? undefined}>
        <Select.Content>
          <Select.Viewport>{children}</Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/app_select.vue -->
<script setup lang="ts">
import {
  SelectContent,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from 'reka-ui'
import { useModalContainer } from 'adonis-inertia-modal/vue'

// A ref: the element exists only after the modal is on the page.
const container = useModalContainer()
</script>

<template>
  <SelectRoot>
    <SelectTrigger><SelectValue placeholder="Choose" /></SelectTrigger>
    <SelectPortal :to="container ?? undefined">
      <SelectContent>
        <SelectViewport><slot /></SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
```

<!-- /framework -->

Call it in a component that is drawn **inside** `<Modal>`, such as your own select. In the
page that renders `<Modal>` it is `null`, because that page is around the modal and not in
it. Outside a modal, and inside a `<HeadlessModal>`, it is `null` too, and the library does
what it did before. With modals on top of each other, each popover gets the modal it is in.

Drawing it inside also keeps a click on the popover from counting as a click
outside the modal, which would close it.
