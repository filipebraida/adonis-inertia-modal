# adonis-inertia-modal

Backend-driven modals for [Inertia.js](https://inertiajs.com) on
[AdonisJS](https://adonisjs.com). Open any route in a modal or slideover —
deep-linkable, validation-aware, with the backdrop page preserved — without
fighting client-side state.

> React and Vue 3 supported, both validated end-to-end in a real AdonisJS 7 +
> Inertia app. SSR-safe (deep-linked modals mount after hydration).

## Why

A controller decides a response is a modal:

```ts
// app/controllers/users_controller.ts
export default class UsersController {
  async show({ inertia, params }: HttpContext) {
    const user = await User.findOrFail(params.id)

    return inertia.modal('users/show', { user }, { route: 'users.index' })
  }
}
```

The modal is delivered as a shared `modal` prop on a normal Inertia page, so:

- **Opened via a link** — the current page stays as the backdrop, the modal stacks on top.
- **Opened directly via URL** — the base route renders the backdrop and the modal appears
  on top (deep-linkable, SEO-friendly, browser URL stays on the modal route).
- **Validation errors** — flow through Inertia's shared `errors` without reloading or
  remounting the modal.

## Requirements

- `@adonisjs/core` ^7
- `@adonisjs/inertia` ^5, which asks for an Inertia client of 3.4 or newer, and for
  React 19.2.3 or Vue 3.5.17 at least
- React 19 + `@inertiajs/react` ^3, **or** Vue 3 + `@inertiajs/vue3` ^3

## Install

```sh
node ace add adonis-inertia-modal
```

`add` installs the package (with your detected package manager) and runs the
`configure` hook, which registers the provider and prints the wiring steps below.

> Prefer doing it manually? `npm i adonis-inertia-modal && node ace configure adonis-inertia-modal`.

### Wire the frontend (React)

```tsx
// inertia/app.tsx
import 'adonis-inertia-modal/styles.css'
import { ModalStackProvider } from 'adonis-inertia-modal/react'

createInertiaApp({
  resolve: (name) => resolvePageComponent(/* ... */),
  setup({ el, App, props }) {
    createRoot(el).render(
      <ModalStackProvider>
        <App {...props} />
      </ModalStackProvider>
    )
  },
})
```

Render `<ModalRoot />` once **inside** the app (e.g. in a layout or persistent
layout), where Inertia's `usePage()` is available:

```tsx
import { ModalRoot } from 'adonis-inertia-modal/react'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <ModalRoot />
    </>
  )
}
```

### Wire the frontend (Vue 3)

```ts
// inertia/app.ts
import 'adonis-inertia-modal/styles.css'
import { createApp, h } from 'vue'
import { createInertiaApp } from '@inertiajs/vue3'
import { modal } from 'adonis-inertia-modal/vue'

createInertiaApp({
  resolve: (name) => resolvePageComponent(/* ... */),
  setup({ el, App, props, plugin }) {
    createApp({ render: () => h(App, props) })
      .use(plugin)
      // Pass Inertia's page resolver so modal pages resolve the same way.
      .use(modal, { resolveComponent: (name) => resolvePageComponent(/* ... */) })
      .mount(el)
  },
})
```

Render `<ModalRoot />` once **inside** the app (e.g. in a layout), where Inertia's
`usePage()` is available:

```vue
<script setup lang="ts">
import { ModalRoot } from 'adonis-inertia-modal/vue'
</script>

<template>
  <slot />
  <ModalRoot />
</template>
```

A page renders as a modal by wrapping itself in `<Modal>` (a scoped slot exposes
the modal instance), and `<ModalLink>` opens a route in a modal:

```vue
<script setup lang="ts">
import { Modal, ModalLink, useModal } from 'adonis-inertia-modal/vue'

defineProps<{ user: { name: string } }>()
</script>

<template>
  <Modal v-slot="{ close }">
    <h1>{{ user.name }}</h1>
    <button @click="close">Close</button>
  </Modal>
</template>
```

`useModal()` returns a reactive `ComputedRef` of the modal instance
(`modal.value.props`, `.errors`, `.close()`, `.reload()`, `.emit()`, …). Extra
`@event` listeners on `<ModalLink>` become event-bus listeners. The server API
and all features below are identical across React and Vue.

## Server API

`inertia.modal(component, props, backdrop)` returns a chainable, awaitable builder
— just `return` it from a controller.

The **`backdrop`** (3rd argument) is **required**: it's the page rendered behind
the modal and where it navigates on close. It's typed `{ route, params?, qs? } | { url }`,
so a modal can't be declared without one:

```ts
inertia.modal('users/show', { user }, { route: 'users.index' })
inertia.modal('users/show', { user }, { route: 'users.show', params: { id } })
inertia.modal('users/show', { user }, { url: '/users' })
```

| Method                               | Description                                            |
| ------------------------------------ | ------------------------------------------------------ |
| `.with(props)` / `.with(key, value)` | Merge extra props.                                     |
| `.refreshBackdrop(refresh?)`         | Re-render the backdrop with fresh data.                |
| `.forceBase(force?)`                 | Ignore referer/redirect header; close to the backdrop. |

Modal props support dot-notation keys (`'stats.today'`) and the adapter's prop
wrappers **inside** the modal:

```ts
return inertia.modal(
  'invoices/show',
  {
    invoice,
    lines: inertia.defer(() => invoice.related('lines').query()), // <Deferred>
    customer: inertia.optional(() => invoice.related('customer').query()), // <WhenVisible>
  },
  { route: 'invoices.index' }
)
```

## Client API (React)

### `<ModalLink>`

Opens a route in a modal (like Inertia's `<Link>`).

```tsx
<ModalLink href="/users/1" /* method, data, headers, as */>Open</ModalLink>
<ModalLink href="/users/create" slideover>New user</ModalLink>
<ModalLink href="/users/1" prefetch="hover">Open</ModalLink>
```

Props: `href`, `method`, `data`, `headers`, `as`, `config`, `slideover`,
`prefetch` (`hover`/`click`/`mount`), `cacheFor`, `history`, `navigate`. Callbacks:
`onStart`, `onSuccess`, `onError`, `onClose`, `onAfterLeave`. Render-prop exposes
`{ loading }`. Extra `on<Event>` props become event-bus listeners.

With `history` (opt-in), opening the modal pushes a browser-history entry so the
**Back button closes it** (and closing via the UI rolls that entry back). Know its
limits before turning it on:

- Going back is a navigation. Inertia restores the page under the modal, so what
  was typed or scrolled in it is lost unless you
  [remember](https://inertiajs.com/remembering-state) it.
- `onBeforeClose` is asked, but Back has already happened by then. A refusal keeps
  the modal open; it cannot keep the entry, nor always what was typed in the modal.
- Forward does not re-open a closed modal.

Leave `history` off for a form that must not be lost.

With `navigate` (per-link, or `putConfig('navigate', true)` globally), the route opens
as a **full page** instead of a modal — useful as a responsive opt-out on small screens.

`prefetch` works in both modes, but they warm different caches: modal mode fills this
package's, `navigate` mode calls Inertia's `router.prefetch`, which is what `router.visit`
reads. Automatic — except if you pass a custom `navigate` to `ModalStackProvider` (React)
or the plugin (Vue), in which case pass a matching `prefetchNavigate`. One difference
worth knowing: in `navigate` mode `onPrefetched` fires when the prefetch is dispatched
rather than when it lands — `router.prefetch` returns nothing to await.

Opening a modal via link is a controlled partial request, **not** a page swap, so the
backdrop page keeps its form state and scroll position. Closing it does too, except with
`history` (above) and for a deep-linked modal, which closes by visiting its backdrop.

### `<Modal>` and `useModal()`

The page that should render as a modal wraps itself in `<Modal>`:

```tsx
import { Modal, useModal } from 'adonis-inertia-modal/react'

export default function ShowUser({ user }) {
  return (
    <Modal>
      {({ close }) => (
        <>
          <h1>{user.name}</h1>
          <button onClick={close}>Close</button>
        </>
      )}
    </Modal>
  )
}
```

`useModal()` (inside a modal) returns `{ props, errors, config, isOpen, index,
onTopOfStack, close, reload, emit, on, getParentModal, getChildModal }`.
`getParentModal()` / `getChildModal()` return the modal directly below / above in
the stack (or null). A stacked modal also receives `blur` (another modal opened on
top) and `focus` (it became top again) on its event bus — `useModal().on('blur', …)`.

### Closing

`close()`, `closeAll()`, the close button, Esc, a click on the backdrop and Back (with
`history`) all go through the same steps:

1. `onBeforeClose` on `<Modal>`. Return `false` to keep the modal open; anything else
   lets it close. The answer is synchronous.
2. `onClose` on `<Modal>`, then on the `<ModalLink>` (or `visitModal`) that opened it.
3. The leave transition, then `onAfterLeave`.

Each callback runs once per close. One that throws does not keep the modal open, except
`onBeforeClose`: an error there is not a permission to close. `close({ force: true })` skips step 1, for when the
user has already agreed. `closeAll()` starts from the top and stops at the first modal
that refuses. Esc first closes what is open _inside_ the modal, such as a select or a
popover.

A **deep-linked** modal closes by visiting its backdrop. It stays on screen, with
everything typed in it, until that page arrives: `onClose` runs then, there is no leave
transition, and if the visit fails the modal is still there to try again. Another page
arriving closes the modals over it: `onAfterLeave` runs, but `onClose` only does if a
close had been asked for.

#### Prevent closing

```tsx
// React
<Modal onBeforeClose={() => !form.processing}>…</Modal>
```

```vue
<!-- Vue -->
<Modal @before-close="() => !form.processing">…</Modal>
```

#### Confirm before discarding

The question is yours, in your own UI; the modal only needs the answer:

```tsx
// React
const { close } = useModal()!
const [asking, setAsking] = useState(false)

<Modal
  onBeforeClose={() => {
    if (!form.isDirty) return true
    setAsking(true)
    return false
  }}
>
  {/* the form */}
  {asking && (
    <div role="alertdialog" aria-label="Discard changes?">
      <button onClick={() => setAsking(false)}>Keep editing</button>
      <button onClick={() => close({ force: true })}>Discard</button>
    </div>
  )}
</Modal>
```

```vue
<!-- Vue -->
<script setup lang="ts">
const modal = useModal()
const asking = ref(false)

function guard() {
  if (!form.isDirty) return true
  asking.value = true
  return false
}
</script>

<template>
  <Modal @before-close="guard">
    <!-- the form -->
    <div v-if="asking" role="alertdialog" aria-label="Discard changes?">
      <button @click="asking = false">Keep editing</button>
      <button @click="modal?.close({ force: true })">Discard</button>
    </div>
  </Modal>
</template>
```

With a guard like this, close with `force` after saving too: right after a successful
submit the form still counts as dirty.

### Accessibility

Name the dialog with `aria-labelledby` (or `aria-label`), and describe it with
`aria-describedby` if there is something to say. `closeLabel` is the accessible name of
the close button:

```tsx
<Modal aria-labelledby="edit-title" closeLabel="Fechar">
  <h1 id="edit-title">Editar usuário</h1>
</Modal>
```

`putConfig('modal.closeLabel', 'Fechar')` translates it everywhere (slideovers have
their own, `slideover.closeLabel`). Focus starts on the first control of your content,
or on the one with `autofocus`, and returns to the opener on close.

### Forms & validation

Use Inertia's `useForm` inside the modal. On a validation error the modal stays
open with the errors; close it yourself on success:

```tsx
import { useForm } from '@inertiajs/react'
import { Modal } from 'adonis-inertia-modal/react'

export default function CreateNote() {
  const form = useForm({ title: '', body: '' })
  return (
    <Modal>
      {({ close }) => (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            form.post('/notes', { onSuccess: () => close() })
          }}
        >
          <input value={form.data.title} onChange={(e) => form.setData('title', e.target.value)} />
          {form.errors.title && <span>{form.errors.title}</span>}
          <button disabled={form.processing}>Save</button>
        </form>
      )}
    </Modal>
  )
}
```

`useModal().errors` also exposes the shared errors, and `useModal().reload({ only })`
re-fetches specific (deferred) props.

A refused form comes back to the page it was sent from: the modal stays, with what was
typed, even if `redirect().back()` writes the query string another way (`roles[]=a` as
`roles[0]=a`) or drops it, as AdonisJS does unless `forwardQueryString` is on. A redirect
to another page, or to the same one with other parameters, closes the modal.

### Error handling

Opening a modal via link expects the server to return `inertia.modal(...)`. If it
returns anything else — a `404` (e.g. `findOrFail` on a missing record), an auth
redirect, or any other non-modal response — the open fails: the modal doesn't
appear and, **by default, the error is logged to the console** so it isn't silent.

Pass `onError` to handle it your way (and silence the default log):

```tsx
<ModalLink
  href={`/institutos/${id}/edit`}
  onError={(error: any) =>
    toast.error(error.response?.status === 403 ? 'Not allowed' : 'Not found')
  }
>
  Edit
</ModalLink>
```

In Vue, attach `@error`. When the server answered with an error, `error` is Inertia's own,
with the status in `error.response.status`.

Modals are fetched with the HTTP client Inertia uses. A `POST` opening carries the CSRF
token, and a handler registered once with
[`http.onError`](https://inertiajs.com/http-requests) hears of failed openings along
with failed visits:

```ts
import { http } from '@inertiajs/react' // or @inertiajs/vue3

http.onError((error) => {
  if (error.code !== 'ERR_CANCELLED') toast.error('Something went wrong')
})
```

Use one or the other for a given link, or the user is told twice. Leaving the page
cancels an opening in progress: no modal and no `onError`.

To handle a missing record gracefully, prefer returning a
modal from the server (`return inertia.modal('institutos/not-found', { id }, { route: 'institutos.index' })`)
or use `navigate` so the route opens as a full page (showing your real 404).

### Deferred / lazy props

```tsx
import { Deferred, WhenVisible } from 'adonis-inertia-modal/react'

<Deferred data="lines" fallback={<p>Loading…</p>}>
  <Lines />
</Deferred>

<WhenVisible data="customer" fallback={<p>Loading…</p>}>
  <Customer />
</WhenVisible>
```

`inertia.defer()`, `inertia.optional()` and `inertia.always()` work inside modal
props. The Inertia v3 wrappers whose state lives in the page object — `inertia.once()`,
`inertia.scroll()` and `inertia.defer(..., { rescue: true })` — do not: the modal
travels as a single `modal` prop and the envelope has nowhere to carry their
metadata. Using one throws with the offending prop name instead of silently
sending the wrapper object to your component. Put those on the backdrop page.

### Nested, slideover & event bus

```tsx
// Open a modal from within a modal — it stacks automatically.
<Modal>
  <ModalLink href="/users/1/edit">Edit</ModalLink>
</Modal>

// Emit up to the opener:
<ModalLink href="/users/create" onCreated={(user) => /* ... */}>New</ModalLink>
// inside the modal: useModal()!.emit('created', user)
```

### Programmatic & local modals

```tsx
import { useModalStack, Modal } from 'adonis-inertia-modal/react'

const { visitModal, closeAll } = useModalStack()
visitModal('/users/create', { slideover: true })
closeAll() // close every open modal, top-most first, until one refuses

// Local (client-only) modal — no server request:
visitModal('#confirm', { props: { message: 'Sure?' } })
<Modal name="confirm">{({ props, close }) => <p>{props.message}</p>}</Modal>
```

Per-modal presentation comes from `config` (on `<ModalLink>`) or `putConfig`:
`maxWidth` (`sm`…`7xl`/`full`) maps to an `im-max-w-*` class; `panelClasses` /
`paddingClasses` are appended to the panel so you can add your own.

### Popovers, selects & comboboxes inside a modal

`<Modal>` opens a native `<dialog>` in modal mode, which the browser promotes to
its **top-layer** — a rendering layer above every other element, unreachable by
z-index. Popover primitives from Radix, Base UI, Floating UI, shadcn/ui, etc.
default to portaling their content to `document.body`, which lives _below_ the
`::backdrop` and stays invisible.

Read the enclosing modal panel with `useModalContainer()` and pass it as the
portal target of your popover primitive. The panel is a descendant of the
`<dialog>`, so its subtree inherits the top-layer; it also sits inside the
panel's `stopPropagation` guard, which prevents popovers that unmount
synchronously on `pointerdown` (e.g. Base UI Select) from bubbling a stray
click to the dialog and closing the modal. Outside a modal the hook returns
`null`, so popovers fall back to their default (`document.body`) — you can wire
this once in your design system and forget about it.

```tsx
import { useModalContainer } from 'adonis-inertia-modal/react'
import * as Select from '@radix-ui/react-select'

export function AppSelect(props: Select.SelectProps) {
  const container = useModalContainer()
  return (
    <Select.Root {...props}>
      <Select.Trigger />
      <Select.Portal container={container ?? undefined}>
        <Select.Content>{/* ... */}</Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
```

In Vue, `useModalContainer()` returns a `ShallowRef` (the panel only exists
after mount), so read `.value` — or hand the ref itself to primitives that
accept one:

```vue
<script setup lang="ts">
import { useModalContainer } from 'adonis-inertia-modal/vue'
import { SelectRoot, SelectTrigger, SelectPortal, SelectContent } from 'reka-ui'

const container = useModalContainer()
</script>

<template>
  <SelectRoot>
    <SelectTrigger />
    <SelectPortal :to="container ?? undefined">
      <SelectContent><!-- ... --></SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
```

Stacked modals resolve automatically: each `<Modal>` provides its own container,
so a popover inside the innermost modal portals into the innermost dialog.

### Headless mode

```tsx
import { HeadlessModal } from 'adonis-inertia-modal/react'

<HeadlessModal>{(modal) => /* your own dialog UI */}</HeadlessModal>
```

### Configuration

```ts
import { putConfig } from 'adonis-inertia-modal/react'

putConfig({ modal: { maxWidth: 'lg', closeButton: false } })
putConfig('slideover.position', 'left')
```

The opener's `config` wins over the props of `<Modal>`, which win over `putConfig`.

### Styling

Default styles ship in `adonis-inertia-modal/styles.css`; everything is prefixed
with `im-` so you can restyle freely:

- `.im-dialog` — the native `<dialog>` (full-viewport flex container); `::backdrop`
  is the overlay (target with plain CSS: `.im-dialog::backdrop { … }`).
- `.im-modal` / `.im-slideover` and `.im-position-{center,top,bottom,left,right}`.
- `.im-panel` — the content panel; `.im-max-w-{sm…7xl,full}` (from `maxWidth`),
  plus any `paddingClasses` / `panelClasses` you pass.
- `.im-close-button`. Enter/leave use `@starting-style` / `[data-leaving]` and
  honor `prefers-reduced-motion`.

Colors and surfaces are variables, so a theme needs no selector of the package's own
panel. Set any of them on `.im-dialog`:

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

A panel taller than the screen scrolls with the dialog. To turn modals into bottom
sheets on small screens, CSS is enough:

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
}
```

## How it works

The controller shares a `modal` envelope on a normal Inertia page. When opened
via a link, the client issues a controlled partial request so only the modal is
fetched and the current page stays as the backdrop. When opened directly by URL,
the server dispatches the base route to render the backdrop, then layers the
modal on top — keeping the modal route deep-linkable.

## SSR

The client is SSR-safe — it never touches `window`/`document` during render, so
server-side rendering won't crash. A deep-linked modal's backdrop is rendered on
the server; the modal itself mounts after client hydration (it is not yet part of
the initial server HTML). Rendering deep-linked modals during SSR is planned.

## Contributing

Bug reports, reproductions and pull requests are welcome — see
[CONTRIBUTING.md](./CONTRIBUTING.md) for the setup, the checks and how PRs are
integrated.

## Credits

Architecture inspired by [inertiaui/modal](https://github.com/inertiaui/modal),
[momentum-modal](https://github.com/lepikhinb/momentum-modal) and
[emargareten/inertia-modal](https://github.com/emargareten/inertia-modal),
adapted to the AdonisJS Inertia adapter.

## License

MIT
