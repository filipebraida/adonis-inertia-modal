# Changelog

All notable changes to this project are documented here.
This project adheres to [Semantic Versioning](https://semver.org).

## 1.2.3 — 2026-12-30

### Fixed

- **Reloads behind a modal:** with a modal opened at its own address, the deferred props,
  polling and infinite scroll of the page behind get their data. They came back empty
  before. The handler of that page runs for each of these reloads, every poll included.
- **Partial visits to a modal:** a `<Link>` or `router.visit()` from another page, with
  `except` or with more than `modal` in `only`, shows the page behind that the modal
  declares, as an ordinary visit does. When the visit asked for `modal` alone, a later poll
  of the page it came from does the same. `<ModalLink>` does not change.
- **Query of the page behind:** the one given in `qs` or `url` reaches the handler of that
  page. For a parameter that is also in the request, the value of the request is used.
- **Component that does not load:** opening a modal whose component fails to load runs
  `onError`, not `onSuccess`, and leaves nothing open. For a modal that came with the page,
  the failure goes to the console and the page behind stays. `loading` and `onSuccess` now
  wait for the component.
- **Redirect to another page:** when the opening of a modal is redirected, as by an expired
  session to the login, the flash message of that answer is shown. It was lost before. With
  your own `navigate`, or when the page has the component already on screen, it still is.
- **Back after an update:** Back closes a modal opened with `history` also after the page
  behind was updated, by polling, a deferred prop or a saved form. It went back an entry and
  left the modal open. Closing the modal another way still does not undo a saved form.
- **Address changed in the browser:** a modal stays open when `<InfiniteScroll>` writes the
  page in view in the address. It closed by itself before, and what was typed in it was lost.
  It also stays open when your own `router.replace({ url })` or `router.push({ url })` changes
  only the parameters; `preserveState: true` keeps what was typed. A visit to the server with
  other parameters still closes the modal.

## 1.2.2 — 2026-12-28

### Fixed

- **Motion:** the entry transition now runs when the content was measured, focused or
  scrolled while mounting. Before, the panel appeared at once; in Chromium and WebKit, a
  `<Form>` with a `<textarea>` was enough to cause it. Content can still be measured
  before the modal opens.

## 1.2.1 — 2026-12-28

Fixes to a modal while it closes. No option or export changed. A close can still be
refused or forced, a deep link whose close failed can still be used, and there is still no
motion for those who ask for less.

### Fixed

- **Closing:** a modal that closed takes no click and no key while its transition ends. When
  the server answered fast, a second click or Enter sent the form again, and one right
  after Cancel or Esc still sent it. This covers what is open inside it, a popover or a
  `<dialog>` of your own. The focus now leaves the content when the transition starts, not
  when it ends, so a `blur` handler there runs that much sooner. This is about the
  interface only: an operation that must not run twice still has to be guarded on the
  server.
- **Local modals:** one opened again while it was still leaving is shown. It closed by
  itself before, or, in Vue, stayed in the stack if it was closed too in that time.
- **Motion:** a duration set for the way out only, under `[data-leaving]`, is respected. The
  modal waited for the one of the way in, so a shorter way out left the page blocked after
  the panel was gone, and a longer one was cut. With no transition or animation to play,
  the modal does not wait, even if a duration is set. Before, one of yours kept it, already
  unseen, for those who ask for less motion.

## 1.2.0 — 2026-12-27

Three fixes to stacked modals, link clicks and clicks outside, and documentation that a
coding agent can read from the installed package. No option or export changed.

### Added

- **Documentation:** the package has a site,
  <https://filipe.braida.com.br/adonis-inertia-modal/>, and ships the same pages in
  `docs/`, with this changelog.
- **For coding agents:** the package ships a skill,
  `skills/adonis-inertia-modal/SKILL.md`, with the order of a setup, the mistakes to avoid
  and the page for each task.

### Fixed

- **Deep links:** submitting a form in a modal stacked over one opened at its own
  address no longer opens that one a second time. It is updated in place instead.
- **`<ModalLink>`:** a click with Ctrl, Cmd, Shift or Alt is left to the browser, which
  opens the modal's address in a new tab or window. Links with `data`, `headers`, another
  `method` or a `#name` open their modal as before, because the address alone would lose
  what they send.
- **Click outside:** dragging across the edge of the modal, such as when selecting text, no
  longer closes it.

## 1.1.0 — 2026-12-27

Closing, focus and failures behave as an app expects, and a modal can ask before it
closes. No option or export was removed, but read "Changed" before updating.

### Fixed

- **Esc:** it closes what is open inside the modal (a select, a popover, a nested
  dialog) before the modal itself. Repeated Esc no longer gets past
  `closeExplicitly`, nor leaves the stack holding a modal the browser had closed.
- **Deep links:** a close that fails (offline, 403, 500, cancelled) no longer takes
  the modal and what was typed in it. The modal leaves when the backdrop arrives.
- **Validation:** a refused form no longer closes the modal when the server writes
  the query string another way (`roles[]=a` → `roles[0]=a`) or drops it on the way
  back. Other parameters still close it.
- **`history`:** closing after a successful submit no longer goes back over the saved
  page; closing several modals goes back once; Back closes the modal in Vue even
  when its page is remounted.
- **`redirectUrl`:** it is never the modal's own URL, which made a deep-linked modal
  open again on close after a refused form.
- **CSRF:** a modal opened with `POST`, `PUT`, `PATCH` or `DELETE` sends the token.
- **Late answers:** an opening still in progress when the page is left is cancelled
  instead of opening its modal over the next page.
- **Callbacks:** `onClose` of `<Modal>` runs whichever way the modal closes, the
  render-prop `close` and `closeAll()` included, and before the opener's. A callback
  that throws no longer leaves the closed modal on screen.
- **`putConfig`:** `closeExplicitly`, `closeOnClickOutside` and `position` now take
  effect, and the documented partial `modal`/`slideover` objects
  type-check.
- **Vue:** a local modal can be closed with its close button every time it opens, and
  no longer locks the page's scroll while closed; closing a modal beneath another
  keeps the one on top.
- **Layout:** long content is readable from its first line, and the panel fits a
  320px screen.

### Added

- `onBeforeClose` on `<Modal>` (`@before-close` in Vue): return `false` to keep it open.
- `close({ force: true })`, which does not ask.
- **Accessibility and translation:** `aria-label`, `aria-labelledby` and
  `aria-describedby` name the dialog, and `closeLabel` (also in `putConfig`) translates
  the name of the close button.
- **Styling:** `--im-*` CSS variables for the backdrop and the panel.

### Changed

What an app may notice, with no change to its code:

- Modals are fetched with Inertia's own HTTP client instead of `fetch`. Its
  `http.onRequest`, `onResponse` and `onError` handlers now see these requests, hover
  prefetches included; tests that stub `fetch` should pass an `httpClient`.
- A status of 400 or above rejects with Inertia's error (`error.response.status`)
  instead of a generic one.
- A redirect to a page that is not Inertia's is reported to `onError` instead of
  being visited.
- `onClose` of `<Modal>` used to be skipped when the app itself called `close()`. If
  yours does something the code around `close()` already does, it now happens twice.
- A deep-linked modal has no leave transition, and its `onClose` runs once the
  backdrop arrives.
- Focus starts on the content: the close button now comes after it in the document.
- Esc is handled through the dialog's `cancel` event. Tests that dispatch a `keydown`
  should dispatch `cancel` on the `<dialog>`, or use a real browser.
- A deep-linked modal waits for its backdrop to close, so a story or a test that builds
  the page by hand must answer the visit to `redirectUrl`.
- The panel no longer has a minimum width of 340px (380px for slideovers).

### Known limits

- With `history`, Back is a navigation that has already happened when `onBeforeClose`
  is asked: a refusal keeps the modal open, but not its history entry, nor always what
  was typed. Leave `history` off for a form that must not be lost.

## 1.0.0 — 2026-08-22

First stable release. React and Vue 3 support.

### Since rc.1

- **Vue:** `useModalContainer()` now exists on the Vue side too, closing the
  one real gap in the README's "identical across React and Vue" promise. Same
  escape hatch as React — popover primitives that portal to `document.body`
  land under the `<dialog>`'s `::backdrop`; portal them into the panel instead.
  Returns a `ShallowRef` (the panel only exists after mount); outside a
  `<Modal>` it stays `null`.
- **Configure:** `node ace configure` now prints the wiring for the adapter
  the app actually uses (detected from `@inertiajs/react` / `@inertiajs/vue3`
  in its package.json) instead of always printing React imports. Ambiguous
  apps get both.
- **Breaking (vs rc.1):** the unused stub machinery is gone — the embedded
  `controller_example.stub` no code path could generate, and the `stubsRoot`
  export that pointed at it. The example lives in the README.
- **Packaging:** every export subpath now declares its `types` explicitly
  (previously found via the resolver fallback; behaviour verified unchanged),
  and the default fetch client went from 54% to fully covered.

### rc.1

- **Breaking — `inertia.merge()` and `inertia.deepMerge()` are rejected inside
  modal props.** beta.8 turned away the v3 wrappers the modal envelope cannot
  carry and left `merge` on the supported list; it never belonged there. The
  envelope emitted `mergeProps`/`deepMergeProps` and no client ever read them,
  so a reloaded modal prop replaced the previous value wholesale instead of
  accumulating onto it. Inertia v5 widened the gap: `merge()` became chainable
  (`.prepend()`, `.append()`, `.matchOn(key)`) and that intent lives in two more
  symbols the envelope has nowhere to put. Supporting it properly means shipping
  deep-merge semantics, both merge directions, `matchOn` dedupe and a `reset`
  path on modal reload, and keeping all four in step with the adapter — while
  infinite scroll, the main thing merge accumulates for, is already turned away
  here. Put accumulating props on the backdrop page, where the adapter's own
  `mergeProps`/`matchPropsOn` reach the client intact. `defer`, `optional` and
  `always` are unaffected. Rejecting is breaking, so it lands before 1.0;
  supporting it later would be additive.
- **Client:** `prefetch` on a `navigate` link reached the wrong cache. A
  navigating click hands off to Inertia's router and never reaches `visit()`,
  the only reader of this package's prefetch cache — so the prefetch spent a
  request, stored the payload where nothing would look for it, and the click
  fetched the same route again, doubling traffic instead of saving any. It now
  warms Inertia's own cache via `router.prefetch`. `ModalStackProvider` (React)
  and the plugin (Vue) accept `prefetchNavigate` for apps that override
  `navigate`, defaulting to `router.prefetch` as `navigate` defaults to
  `router.visit`. Thanks to [@muco-rolle] ([#1]). Note that `onPrefetched` fires
  on dispatch in `navigate` mode — `router.prefetch` returns nothing to await.
- **Client:** `navigate` mode is read when the click happens rather than when
  the link renders. `Config` is a module singleton with no subscription, so a
  mode captured at render froze at whatever it was when the link mounted and a
  `putConfig('navigate', true)` issued afterwards never reached the click.
- **Internal:** the dev matrix moved onto the current stable upstream —
  `@adonisjs/core` 7.5.0, `@adonisjs/inertia` 5.0.1, `@inertiajs/*` 3.7.0. All
  three are on `latest` with no prerelease channel ahead of them, which is what
  makes this line releasable: the churn the betas absorbed was the Inertia v3
  migration, and it has settled. No protocol changes ride along.

[@muco-rolle]: https://github.com/muco-rolle
[#1]: https://github.com/filipebraida/adonis-inertia-modal/pull/1

## 0.1.0 prereleases

The alpha and beta line that led here. No final 0.1.0 was released — the work
graduated straight to 1.0.

### beta.8

- **Breaking — requires `@adonisjs/inertia` ^5 (Inertia v3).** The provider
  registers `modal()` through `Inertia.macro()`, and `Macroable` only landed on
  the `Inertia` class in 5.0.0-next.3 ([adonisjs/inertia#102]), so v4 no longer
  type-checks (`Property 'macro' does not exist on type 'typeof Inertia'`). The
  client adapters move to `@inertiajs/react` / `@inertiajs/vue3` ^3, which in
  turn drops React 18 — `@inertiajs/react@3` peers on `react` ^19.
- **Client:** a modal is no longer re-opened on the page you just navigated to.
  Inertia v3 instant visits pre-render the destination with the current page's
  shared props carried forward, and the modal travels as a shared prop, so the
  new page could arrive still carrying the modal that was on screen. It is now
  recognised by its key (the server mints a fresh one for every response except
  a sparse reload, which keeps the same URL) and ignored.
- **Server:** `inertia.once()`, `inertia.scroll()` and
  `inertia.defer(..., { rescue: true })` now throw when used inside modal props,
  naming the offending prop. The first two used to serialize the wrapper object
  itself into `modal.props` (your component received
  `{ value: [Function], onceKey, … }` instead of its data); the third silently
  dropped the rescue flag, giving the opposite of the resilience it asks for.
  `defer`, `optional`, `always` and `merge` are unaffected.
- **Stubs:** the example controller called `.baseRoute(...)`, a method that never
  shipped, and passed two arguments where the backdrop has been a required third
  one since beta.3. It now matches the real signature.
- **Internal:** prop-wrapper symbols and request info are read from the adapter
  (`symbols`, `inertia.requestInfo()`) instead of being re-derived from headers
  and `Symbol.for(...)`. No consumer API change.

[adonisjs/inertia#102]: https://github.com/adonisjs/inertia/pull/102

### beta.7

- **Types:** `inertia.modal(...)` is now typed in split-tsconfig setups. The
  `declare module '@adonisjs/inertia'` merge only attached when the barrel was
  loaded in the program, so a second TS program that never imports it — e.g. a
  Tuyau client tsconfig that pulls controllers in through the generated registry
  — saw `Property 'modal' does not exist`. The augmentation now lives in a shared
  module that force-loads the barrel (type-only) and is delivered from the server
  provider and the react/vue client entrypoints, so it reaches every program that
  type-checks a caller. All type-only: no server code enters client bundles. No
  consumer API change.

### beta.6

- **React:** `useModalContainer()` now points to the modal panel (a descendant
  of the `<dialog>`) instead of the `<dialog>` itself. Popovers that unmount
  synchronously on `pointerdown` — Base UI Select for one — used to leak a
  residual click straight to the dialog, which read it as a backdrop click and
  closed the modal. Portaling into the panel puts the popover subtree inside
  the panel's `stopPropagation` guard while still inheriting the top-layer
  (the panel is inside the dialog). No consumer API change; existing calls
  continue to work.

### beta.5

- **React:** `useModalContainer()` publishes the enclosing `<dialog>` element
  via context. Popover / select / combobox libraries (Radix, Base UI, Floating
  UI, shadcn/ui…) default to portaling into `document.body`, which sits below
  the native dialog backdrop because modal dialogs are promoted to the browser
  top-layer. Read the hook and pass its value as your popover's `container` to
  portal into the top-layer; outside a modal it returns `null` (default
  behavior). Additive, no API change.

### beta.4

- Internal type hygiene (no API/behavior change): access `ctx.containerResolver`
  and `ctx.session` with their real types (the latter via the
  `@adonisjs/session/session_middleware` reference, as `@adonisjs/inertia` does)
  instead of `as any`; remove other lazy `as any` / `as never` casts. The server
  no longer uses `as any`.

### beta.3

- **Breaking:** the backdrop is now a required 3rd argument of `inertia.modal()`,
  typed `{ route, params?, qs? } | { url }`, instead of the chainable `.baseRoute()`
  / `.baseUrl()` (removed). It can no longer be forgotten (it won't compile), and
  the shape mirrors the AdonisJS router's explicit route-vs-path convention.
  ```ts
  // before
  inertia.modal('users/show', { user }).baseRoute('users.index')
  // after
  inertia.modal('users/show', { user }, { route: 'users.index' })
  ```

### beta.2

Closes the remaining inertiaui/modal feature-parity gaps.

- `<Modal>` accepts presentation props so a page can declare its own appearance
  (`slideover`, `maxWidth`, `position`, `paddingClasses`, `panelClasses`,
  `closeButton`, `closeExplicitly`, `closeOnClickOutside`); the opener's config
  still wins, then these, then the global config.
- `useModal()` gains `getParentModal()` / `getChildModal()` to navigate the stack,
  and stacked modals receive `blur` / `focus` events on their event bus when
  another modal opens on top / closes (`useModal().on('blur', …)`).
- `<ModalLink>` emits `prefetching` / `prefetched` (`onPrefetching` / `onPrefetched`
  in React) around a prefetch.
- Array/nested values in GET `data` are now serialized properly (previously an
  array became `key=1,2`); `visit`/`visitModal` take `queryStringArrayFormat`
  (`'brackets'` default, or `'indices'`).

### beta.1

First beta. Feature-complete vs. the alpha line; React validated end-to-end in a
real AdonisJS + Inertia app and Vue validated the same way (open via link, deep-link
by URL with server props, history, focus, scroll-lock). Known limitation: deep-linked
modals render after client hydration, not in the initial SSR HTML.

- ModalRenderer unwraps ES module namespaces from the resolver (`{ default: Component }`),
  so custom `resolveComponent` using `resolvePageComponent` works (found validating the
  Vue client in a real Inertia + AdonisJS app).
- Graceful handling of non-modal responses when opening: an Inertia version
  mismatch (`409` + `X-Inertia-Location`) triggers a full reload, and a followed
  redirect (e.g. an expired session bounced to `/login`) navigates there — instead
  of just logging. The default HTTP client now exposes status/headers/redirect.

### alpha.6

- A failed modal open (non-modal response: 404, auth redirect, …) now logs to the
  console by default instead of failing silently; pass `onError` / `@error` to
  override (e.g. a toast).

### alpha.5

- Panel presentation config is now applied: `maxWidth` (token → `im-max-w-*`
  class, with a Tailwind-aligned scale in `styles.css`) and `paddingClasses` /
  `panelClasses` (appended to the panel), from the per-modal `config` or global
  `putConfig`. Dropped the dead `useNativeDialog` / `appElement` config fields.
- `useModalStack().closeAll()` closes every open modal (top-most first).
- Opt-in browser-history integration: `<ModalLink history>` / `visit(href, { history: true })`
  pushes a history entry so the **Back button closes the modal** (and a UI close rolls
  the entry back), coordinating with Inertia's own popstate so the page isn't reloaded.
  Back-to-close only (no Forward re-open).
- `navigate` mode: `<ModalLink navigate>` (or `putConfig('navigate', true)`) opens the
  route as a full page instead of a modal — a responsive opt-out.
- SSR-safe: no `window`/`document` access during render. Deep-linked modals mount
  after client hydration (full server-side modal rendering is planned).

### Server

- `inertia.modal(component, props?)` builder with `baseRoute()`, `baseUrl()`,
  `with()`, `refreshBackdrop()`, `forceBase()`; awaitable from a controller.
- Three render paths: open via link (partial), backdrop refresh, and direct-URL
  access (re-dispatches the base route so the modal is deep-linkable).
- Validation-aware: errors flow through Inertia's shared `errors`; the modal key
  is reused on validation responses so the form is not remounted.
- Resolves the adapter's prop wrappers (`defer`/`optional`/`merge`/`always`) and
  dot-notation **inside** `modal.props`; deferred props are listed for the client
  and computed on a sparse reload.
- Serializes `modal.props` like top-level Inertia props, so transformer outputs
  (`SomeTransformer.transform(...)`), Lucid models and dates resolve to plain JSON.

### React client (`adonis-inertia-modal/react`)

- `ModalStackProvider`, `ModalRoot`, `ModalLink`, `Modal`, `useModal`,
  `useModalStack` (`visit`/`visitModal`).
- Native `<dialog>`: top-layer, `::backdrop`, Esc and backdrop-click close
  (gated by `closeExplicitly` / `closeOnClickOutside`), body scroll-lock.
- Nested/stacked modals, slideover, positions, and an event bus
  (`emit` / `on<Event>` / `listeners`).
- Deferred props: `<Deferred>` and `<WhenVisible>`.
- Local (client-only) modals via `<Modal name>` + `#name` / `visitModal('#name')`.
- Headless mode: `HeadlessModal`.
- Prefetch on `hover` / `click` / `mount` with `cacheFor`.
- Configuration: `putConfig` / `getConfig` / `resetConfig`.

### Vue client (`adonis-inertia-modal/vue`)

- Vue 3 plugin (`app.use(modal, { resolveComponent })`) sharing the framework-agnostic
  core with React; same component surface: `ModalRoot`, `ModalLink`, `Modal`,
  `useModal`, `useModalStack` (`visit`/`visitModal`), `Deferred`, `WhenVisible`,
  `HeadlessModal`, and `putConfig`/`getConfig`/`resetConfig`.
- Scoped-slot API: `<Modal v-slot="{ props, close }">`; reactive `useModal()`
  returns a `ComputedRef`. Extra `@event` listeners on `<ModalLink>` become
  event-bus listeners.
- Same native `<dialog>` behavior (top-layer, `::backdrop`, Esc / backdrop-click
  close, scroll-lock) and deep-link / nested / slideover / prefetch support.

### Transitions

- Two-phase close on both clients: a modal marked closing plays its leave
  transition, then the native `dialog.close()` runs and the entry is removed
  (`onClose` → leave → `onAfterLeave`). Default enter (`@starting-style`) and
  leave (`[data-leaving]`) fade/slide ship in `styles.css`, with a
  `prefers-reduced-motion` opt-out; removal is immediate when no transition is set.

### Hardening (alpha.4)

- Ref-counted body scroll-lock so stacked modals can't leave the page locked.
- Open-redirect guard: the close-redirect target is reduced to a same-origin path.
- `ModalResponse.render()` is memoized and restores the request's routing state
  after dispatching the backdrop; `with()` no longer mutates the caller's props.
- Bounded prefetch cache (TTL + size cap); `EventEmitter` dispatch is mutation-safe.
- Close button honors per-modal and global (`putConfig`) config; lazy props stay
  lazy on `except` reloads. Browser-verified in Chromium.

### Tooling

- `node ace configure adonis-inertia-modal` registers the provider and prints wiring steps.
- Ships default styles via `import 'adonis-inertia-modal/styles.css'`.
