---
title: Props that load later
description: Deferred and optional props inside a modal, how the page shows them, how to reload them, and the ones that are refused.
---

# Props that load later

A modal can open before its slow data is ready. This page covers Inertia's prop
helpers inside [`inertia.modal()`](./modals.md), and how the modal's page waits
for them.

```ts
// app/controllers/invoices_controller.ts
import type { HttpContext } from '@adonisjs/core/http'
import Invoice from '#models/invoice'

export default class InvoicesController {
  async show({ inertia, params }: HttpContext) {
    const invoice = await Invoice.findOrFail(params.id)

    return inertia.modal(
      'invoices/show',
      {
        invoice,
        lines: inertia.defer(() => invoice.related('lines').query()),
        customer: inertia.optional(() => invoice.related('customer').query().first()),
      },
      { route: 'invoices.index' }
    )
  }
}
```

| Prop                    | When it is computed                                    |
| ----------------------- | ------------------------------------------------------ |
| A value                 | Always                                                 |
| A function              | When the modal opens, and on a reload that includes it |
| `inertia.defer(fn)`     | When the page asks for it                              |
| `inertia.optional(fn)`  | When the page asks for it                              |
| `inertia.always(value)` | Always, even on a reload that did not ask for it       |

Models, dates and transformers become plain data, as in `inertia.render()`.

## Show them when they arrive

`<Deferred>` asks for its props when it appears. `<WhenVisible>` waits until it
is scrolled into view. Import both from this package: Inertia's own look for the
props on the page, not in the modal.

<!-- react -->

**React**

```tsx
// inertia/pages/invoices/show.tsx
import { Deferred, Modal, WhenVisible } from 'adonis-inertia-modal/react'

interface Props {
  invoice: { number: string }
  lines?: { id: number; text: string }[]
  customer?: { name: string }
}

export default function ShowInvoice({ invoice, lines, customer }: Props) {
  return (
    <Modal aria-labelledby="invoice-title">
      <h1 id="invoice-title">Invoice {invoice.number}</h1>

      <Deferred data="lines" fallback={<p>Loading…</p>}>
        <ul>
          {lines?.map((line) => (
            <li key={line.id}>{line.text}</li>
          ))}
        </ul>
      </Deferred>

      <WhenVisible data="customer" fallback={<p>Loading…</p>}>
        <p>{customer?.name}</p>
      </WhenVisible>
    </Modal>
  )
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/pages/invoices/show.vue -->
<script setup lang="ts">
import { Deferred, Modal, WhenVisible } from 'adonis-inertia-modal/vue'

defineProps<{
  invoice: { number: string }
  lines?: { id: number; text: string }[]
  customer?: { name: string }
}>()
</script>

<template>
  <Modal aria-labelledby="invoice-title">
    <h1 id="invoice-title">Invoice {{ invoice.number }}</h1>

    <Deferred data="lines">
      <ul>
        <li v-for="line in lines" :key="line.id">{{ line.text }}</li>
      </ul>
      <template #fallback><p>Loading…</p></template>
    </Deferred>

    <WhenVisible data="customer">
      <p>{{ customer?.name }}</p>
      <template #fallback><p>Loading…</p></template>
    </WhenVisible>
  </Modal>
</template>
```

<!-- /framework -->

`data` takes one name or a list. Each block makes its own request, so groups
given to `inertia.defer()` have no effect.

If the request fails, the block keeps its fallback, does not try again, and the
browser reports an unhandled error. To tell the person, use
[`http.onError`](../modals/errors.md#one-handler-for-the-whole-app).

## Reload a prop

`reload()` fetches the modal again and replaces the props that come. With `only`,
the server computes just those:

<!-- react -->

**React**

```tsx
// inertia/components/reload_lines.tsx
import { useModal } from 'adonis-inertia-modal/react'

export function ReloadLines() {
  const modal = useModal()!

  return <button onClick={() => modal.reload({ only: ['lines'] })}>Update the lines</button>
}
```

<!-- vue -->

**Vue**

```vue
<!-- inertia/components/reload_lines.vue -->
<script setup lang="ts">
import { useModal } from 'adonis-inertia-modal/vue'

const modal = useModal()
</script>

<template>
  <button @click="modal?.reload({ only: ['lines'] })">Update the lines</button>
</template>
```

<!-- /framework -->

Its [options](../reference/components.md#reload) include `onError`, and the promise
rejects when it fails.

## What the request sends

`<Deferred>`, `<WhenVisible>` and `reload()` make a `GET` to the `href` of the link.
The link's `data`, `method` and `headers` are not sent again. So:

- put what the route needs in the address, as in `/invoices/1?month=5`, or give `data`
  to `reload()`;
- a modal opened with `POST` can load props later only if a `GET` route answers at the
  same address.

## Names with a dot

`'stats.today': 3` arrives as `stats: { today: 3 }`. A reload replaces the whole
`stats` object, and `<Deferred>` does not find a prop by a name with a dot. Give
a deferred prop a name without one.

## Helpers that are refused

These need information that Inertia keeps in the page and a modal does not
carry. Using one throws an error with the name of the prop:

- `inertia.once()`
- `inertia.scroll()`
- `inertia.merge()` and `inertia.deepMerge()`
- `inertia.defer()` with `{ rescue: true }`

Put those props on the page behind the modal.
