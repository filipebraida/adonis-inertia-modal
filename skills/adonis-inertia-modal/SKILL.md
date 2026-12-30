---
name: adonis-inertia-modal
description: Use when an AdonisJS app with Inertia (React or Vue) needs a modal, dialog, slideover, drawer or confirmation with the adonis-inertia-modal package - returning a modal from a controller with inertia.modal(), opening it with ModalLink or visitModal, forms in modals, asking before discarding, stacked modals, or a select hidden behind a dialog - or when changing, testing, upgrading or debugging that code.
---

# adonis-inertia-modal

A controller returns a page as a modal with `inertia.modal()`. The client draws it in
a native `<dialog>` over the page the person is on.

The pages linked here ship with the package and match the installed version. Read the
page of the task before you write code; do not rely on memory for option names. The
links are relative to this file. From the root of the app, the pages are in
`node_modules/adonis-inertia-modal/docs/`.

## Set it up

Follow [Getting started](../../docs/start/getting-started.md) in its order:

1. `node ace add adonis-inertia-modal`, which registers the provider.
2. Import `adonis-inertia-modal/styles.css` in the browser entry.
3. React: `<ModalStackProvider>` around `<App>`. Vue: `.use(modal, { resolveComponent })`.
   If the app has an SSR entry, the same there, without the stylesheet.
4. One `<ModalRoot />` on every page, login and error pages included. React with
   `@inertiajs/react` 3.12 or newer: beside `renderPage()`, in the function given to
   `<App>`, and in no layout. Vue: `h(ModalRoot)` right after `h(App, props)`, inside any
   provider around it, such as `TuyauProvider`, and in no layout. React before 3.12, or Vue
   modals that `inject` from a layout: in the layouts. With SSR, the same tree in both
   entries, and `hydrateRoot` or `createSSRApp` in the browser one.
5. A `GET` route whose controller returns
   `inertia.modal('users/edit', { user }, { route: 'users.index' })`.
6. The page `users/edit`, with its content inside `<Modal>`.
7. `<ModalLink href="/users/1/edit">` where it opens.

Then check both ways in: click the link, and open the modal's address directly.

## Mistakes to avoid

- **`<ModalRoot />` in the wrong place.** In React, inside `<App>`, not beside it. In Vue,
  after `App`, not before it. Two on a page open each modal twice. On a page with none, a
  modal left open can come back later.
- **No page behind.** The third argument of `inertia.modal()` is required, as
  `{ route, params?, qs? }` or `{ url }`, never a plain string.
- **A page without `<Modal>` around it.** It appears loose under the page.
- **Open state in the client.** Do not keep an `isOpen`. Open with `<ModalLink>` or
  `visitModal()`, and close with `close()`.
- **A form that saves and stays open.** Close it in `onSuccess`. If the modal has
  `onBeforeClose`, use `close({ force: true })`: right after saving, the form still
  counts as changed.
- **`useModal()` in Vue.** It returns a ref: `modal.value?.close()` in the script. In a
  local modal (`<Modal name="…">`), take `props` and `close` from `<Modal>` itself.
- **A local modal in each row of a list.** All those with the same `name` open together.
  Use one outside the rows, and send the row in `props`.
- **A select, combobox or popover that does not show.** It is behind the dialog. Give the
  library `useModalContainer()` as its container.
- **`useModalContainer()` in the page that renders `<Modal>`.** It is `null` there. Call it in
  a component inside `<Modal>`, such as the app's own select.
- **Names of events.** `emit('rolePicked')`, in camelCase, for `onRolePicked` and
  `@role-picked`. Not `close`, `success` or another event of the link.
- **`Deferred` and `WhenVisible` from Inertia.** Inside a modal, import them from
  `adonis-inertia-modal/react` or `/vue`.
- **Props that a modal refuses.** `inertia.once()`, `scroll()`, `merge()`, `deepMerge()`
  and `defer()` with `rescue` throw. Put them on the page behind.
- **Data of the link in lazy props.** `<Deferred>` and `reload()` make a `GET` to the
  `href` alone. Put what the route needs in the address.
- **`visitModal()` without a `catch`.** Its promise rejects when the modal does not open,
  even with `onError`.
- **An error told twice.** Use the link's `onError` or Inertia's `http.onError`, not both.
- **`history` on a form.** The page behind is restored on close, and what was typed in it
  is lost.
- **`autoFocus` in React.** It does not choose the first focus. Set the attribute with a
  ref.
- **Tests that send a `keydown` for Esc, or replace `fetch`.** Dispatch `cancel` on the
  `<dialog>`, and pass an `httpClient`.

## Which page to read

| Task                                                      | Page                                                   |
| --------------------------------------------------------- | ------------------------------------------------------ |
| Install, and a first form                                 | [Getting started](../../docs/start/getting-started.md) |
| Reloads, shared addresses, middleware, SSR                | [How it works](../../docs/start/how-it-works.md)       |
| The controller, the page behind, a missing record         | [Return a modal](../../docs/server/modals.md)          |
| Slow data                                                 | [Props that load later](../../docs/server/props.md)    |
| Slideover, prefetch, Back button, a page on small screens | [Links](../../docs/modals/links.md)                    |
| Ways out, confirm before discarding                       | [Closing](../../docs/modals/closing.md)                |
| Validation errors, keep open after saving                 | [Forms](../../docs/modals/forms.md)                    |
| 403, 404, a toast when it does not open                   | [Errors](../../docs/modals/errors.md)                  |
| A modal over another, sending a value back                | [Stacking and events](../../docs/modals/stacking.md)   |
| Open from code, a confirmation without the server         | [Open from code](../../docs/modals/from-code.md)       |
| Names, focus, translating the close button                | [Accessibility](../../docs/modals/accessibility.md)    |
| Size, colours, dark theme, bottom sheet, headless         | [Styling](../../docs/look/styling.md)                  |
| Radix, Base UI, Reka UI, shadcn/ui in a modal             | [Popovers and selects](../../docs/look/popovers.md)    |
| Tests                                                     | [Testing](../../docs/operate/testing.md)               |
| A new version of the package                              | [The changelog](../../CHANGELOG.md)                    |

To look something up: [components and hooks](../../docs/reference/components.md) and
[configuration](../../docs/reference/configuration.md).
