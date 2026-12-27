---
title: Configuration
description: The options of a modal with their defaults, where each can be set, which one wins, and the options of the client itself.
---

# Configuration

A modal's look and ways out can be set for the whole app, for one page or for one
link. This page lists the options, their defaults and the order between them.

## For the whole app

Call `putConfig` where your app starts, next to the
[setup of the client](../start/getting-started.md#set-up-the-client). It takes an
object, or a name with a dot and a value:

<!-- react -->

**React**

```ts
// inertia/app.tsx
import { putConfig } from 'adonis-inertia-modal/react'

putConfig({ modal: { maxWidth: 'lg', closeButton: false } })
putConfig('slideover.position', 'left')
```

<!-- vue -->

**Vue**

```ts
// inertia/app.ts
import { putConfig } from 'adonis-inertia-modal/vue'

putConfig({ modal: { maxWidth: 'lg', closeButton: false } })
putConfig('slideover.position', 'left')
```

<!-- /framework -->

What you leave out keeps its value. `getConfig()` reads the configuration, and
`resetConfig()` returns to the defaults.

## Options

`modal` and `slideover` have the same options, each with its own values:

| Option                | `modal`  | `slideover` | What it does                                                     |
| --------------------- | -------- | ----------- | ---------------------------------------------------------------- |
| `maxWidth`            | `2xl`    | `md`        | `sm` to `7xl`, or `full`                                         |
| `position`            | `center` | `right`     | `center`, `top`, `bottom`; `right`, `left`                       |
| `paddingClasses`      |          |             | Classes added to the panel                                       |
| `panelClasses`        |          |             | Classes added to the panel                                       |
| `closeButton`         | `true`   | `true`      | Shows the × button                                               |
| `closeLabel`          | `Close`  | `Close`     | The name of the × button                                         |
| `closeOnClickOutside` | `true`   | `true`      | A click outside closes                                           |
| `closeExplicitly`     | `false`  | `false`     | Only the button and your code close, not Esc nor a click outside |

At the top level there is one more: `navigate`, `false` by default, which makes every
`<ModalLink>` [open as a page](../modals/links.md#open-as-a-page-instead).

## Which one wins

From the strongest to the weakest:

1. `config` and `slideover` of the `<ModalLink>`, or of `visitModal()`;
2. the props of `<Modal>`;
3. `putConfig`;
4. the defaults above.

## Options of the client

These go in `<ModalStackProvider>` in React, and in the second argument of
`.use(modal, …)` in Vue. Most apps need only `resolveComponent`, and only in Vue.

| Option             | Default             | What it does                                                                           |
| ------------------ | ------------------- | -------------------------------------------------------------------------------------- |
| `resolveComponent` | Inertia's own       | Finds a page by its name                                                               |
| `httpClient`       | Inertia's own       | Makes the requests of the modals. Useful in [tests](../operate/testing.md#a-component) |
| `navigate`         | `router.visit()`    | Visits a page: to close a modal opened at its address, and for `navigate` links        |
| `prefetchNavigate` | `router.prefetch()` | Prefetches for `navigate` links. Change it along with `navigate`                       |
