---
title: Components and hooks
description: The props, events, options and return values an app uses from the client, in React and Vue.
---

# Components and hooks

What an app uses from the client, to look things up. React imports from
`adonis-inertia-modal/react` and Vue from `adonis-inertia-modal/vue`. The names are
the same, written as each framework does: `onAfterLeave` in React is
`@after-leave` in Vue, and `maxWidth` can be `max-width`.

## `<ModalLink>`

See [Links](../modals/links.md).

| Prop        | Type                                         | Default  | What it does                                |
| ----------- | -------------------------------------------- | -------- | ------------------------------------------- |
| `href`      | `string`                                     | required | The route, or `#name` for a local modal     |
| `method`    | `get`, `post`, `put`, `patch`, `delete`      | `get`    | The method of the request                   |
| `data`      | object                                       |          | The query string of a `GET`, or the body    |
| `headers`   | object                                       |          | Extra headers                               |
| `as`        | element or component                         | `a`      | What to draw                                |
| `config`    | object                                       |          | [Options](./configuration.md) of this modal |
| `slideover` | `boolean`                                    |          | Opens from the side                         |
| `prefetch`  | `true`, `hover`, `click`, `mount`, or a list | `false`  | When to fetch before the click              |
| `cacheFor`  | milliseconds                                 | `30000`  | How long a prefetched modal is good for     |
| `history`   | `boolean`                                    | `false`  | Back closes the modal                       |
| `navigate`  | `boolean`                                    | `false`  | Visits the route instead of opening a modal |

| React           | Vue            | When                                                         |
| --------------- | -------------- | ------------------------------------------------------------ |
| `onStart`       | `@start`       | The request starts                                           |
| `onSuccess`     | `@success`     | The modal opened                                             |
| `onError`       | `@error`       | It could not open. Receives the [error](../modals/errors.md) |
| `onClose`       | `@close`       | The modal closed                                             |
| `onAfterLeave`  | `@after-leave` | The modal is off the screen                                  |
| `onPrefetching` | `@prefetching` | A prefetch starts                                            |
| `onPrefetched`  | `@prefetched`  | A prefetch ended                                             |

Any other listener receives an
[event sent by the modal](../modals/stacking.md#send-an-event-to-the-opener). Other
props go to the element. The content can be a function in React, or use the slot in
Vue, to receive `{ loading }`.

## `<Modal>`

Goes around the content of a page that opens as a modal. Its content receives the
same as [`useModal()`](#usemodal): as a function in React, and in the slot in Vue.

| Prop                                                     | What it does                                                                        |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `name`                                                   | Makes it a [local modal](../modals/from-code.md#a-modal-without-the-server)         |
| `slideover`                                              | Opens from the side                                                                 |
| `maxWidth`, `position`, `paddingClasses`, `panelClasses` | [Look](../look/styling.md)                                                          |
| `closeButton`, `closeExplicitly`, `closeOnClickOutside`  | [Ways out](../modals/closing.md#choose-the-ways-out)                                |
| `closeLabel`                                             | The name of the close button                                                        |
| `aria-label`, `aria-labelledby`, `aria-describedby`      | The [name and description](../modals/accessibility.md#give-it-a-name) of the dialog |

| React           | Vue             | When                                                                                  |
| --------------- | --------------- | ------------------------------------------------------------------------------------- |
| `onBeforeClose` | `@before-close` | Before it closes. Return `false` to [keep it open](../modals/closing.md#keep-it-open) |
| `onClose`       | `@close`        | The modal closed                                                                      |

## `<ModalRoot>`

Draws the open modals. Render it once on every page, where
[Getting started](../start/getting-started.md#set-up-the-client) puts it. `usePageHook`
replaces Inertia's `usePage()`, for [tests](../operate/testing.md#a-component).

## `<HeadlessModal>`

Takes `name` and the same content as `<Modal>`, and draws nothing of its own. See
[Draw it yourself](../look/styling.md#draw-it-yourself).

## `<Deferred>` and `<WhenVisible>`

| Prop       | What it is                                           |
| ---------- | ---------------------------------------------------- |
| `data`     | The name of the prop to wait for, or a list of names |
| `fallback` | What to show meanwhile. In Vue, a slot               |

See [Props that load later](../server/props.md#show-them-when-they-arrive).

## `useModal()`

The modal that this component is in, or `null` outside one. In Vue it is a
`ComputedRef`, so read `.value` in the script.

| Name                                  | What it is                                                                        |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| `props`                               | The props of the modal                                                            |
| `errors`                              | The validation errors that Inertia shares                                         |
| `close(options?)`                     | Closes it. `{ force: true }` does not ask                                         |
| `reload(options?)`                    | [Fetches it again](#reload)                                                       |
| `emit(event, ...args)`                | [Sends an event](../modals/stacking.md#send-an-event-to-the-opener) to the opener |
| `on(event, callback)`                 | Listens to an event. Returns the function that stops it                           |
| `getParentModal()`, `getChildModal()` | The modal below and the one above, or `null`                                      |
| `isOpen`                              | `false` while it leaves                                                           |
| `index`                               | Its place, from `0` at the bottom                                                 |
| `onTopOfStack`                        | Whether nothing is over it                                                        |
| `config`                              | The options the opener gave                                                       |
| `id`                                  | Its identifier                                                                    |

### Reload

| Option                                        | What it does                                               |
| --------------------------------------------- | ---------------------------------------------------------- |
| `only`                                        | The props to compute and replace                           |
| `except`                                      | Props to leave as they are, although the server sends them |
| `data`, `headers`                             | Added to the request, a `GET`                              |
| `onStart`, `onSuccess`, `onError`, `onFinish` | Called on the way                                          |

## `useModalStack()`

Works in any component of the app, in a modal or not.

| Name                         | What it is                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------- |
| `visitModal(href, options?)` | [Opens a modal](#visitmodal)                                                        |
| `close(id, options?)`        | Closes one modal. `{ force: true }` does not ask                                    |
| `closeAll()`                 | Closes every modal, from the top, until one refuses                                 |
| `prefetch(href, options?)`   | Fetches a modal for the next open. Takes `method`, `data`, `headers` and `cacheFor` |
| `stack`                      | The open modals, from the bottom. A ref in Vue                                      |

### visitModal

| Option                                                       | What it does                                                                |
| ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `method`, `data`, `headers`, `history`                       | As in [`<ModalLink>`](#modallink)                                           |
| `config`                                                     | [Options](./configuration.md) of this modal, `slideover` included           |
| `props`                                                      | The props of a local modal                                                  |
| `listeners`                                                  | Events of the modal, by name: `{ picked: (role) => … }`                     |
| `onStart`, `onSuccess`, `onError`, `onClose`, `onAfterLeave` | As in [`<ModalLink>`](#modallink)                                           |
| `queryStringArrayFormat`                                     | Lists in a `GET`: `brackets` (`a[]=1`, the default) or `indices` (`a[0]=1`) |

It returns a promise of the opened modal, whose `id` you can give to `close()`. It
[rejects when it does not open](../modals/from-code.md#open-a-route).

## `useModalContainer()`

The element to put [popovers and selects](../look/popovers.md) in. Call it in a component
drawn inside `<Modal>`: anywhere else, the page that renders `<Modal>` included, it is
`null`. A ref in Vue.
