---
title: Return a modal
description: The arguments of inertia.modal(), the page behind the modal, and the methods that change what it sends.
---

# Return a modal

Any controller can answer with a modal instead of a page. This page covers
`inertia.modal()` on the server. It needs the setup of
[Getting started](../start/getting-started.md).

```ts
// app/controllers/users_controller.ts
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'

export default class UsersController {
  async edit({ inertia, params }: HttpContext) {
    const user = await User.findOrFail(params.id)

    return inertia.modal('users/edit', { user }, { route: 'users.index' })
  }
}
```

| Argument    | What it is                                                           |
| ----------- | -------------------------------------------------------------------- |
| `component` | The page to show, named as in `inertia.render()`                     |
| `props`     | Its props. See [Props that load later](./props.md) for the lazy ones |
| `backdrop`  | The page behind the modal                                            |

## The page behind

The third argument is required. It is drawn behind the modal when someone opens
the modal's address, and it is where closing that modal goes. Give a route or
an address:

```ts
inertia.modal('users/edit', { user }, { route: 'users.index' })
inertia.modal('users/edit', { user }, { route: 'users.index', qs: { page: 2 } })
inertia.modal('users/edit', { user }, { route: 'users.show', params: { id: user.id } })
inertia.modal('users/edit', { user }, { url: '/users' })
```

It must be a `GET` route of the same app. When there is none at that address,
opening the modal's address fails with an error that names it.

It cannot be a route that returns a modal itself: that modal would open in place
of yours.

From a `<ModalLink>`, the page behind is the one the person is on, whatever this
argument says.

## Change what it sends

`inertia.modal()` returns a builder. Return it from the controller, after any of
these:

| Method                               | What it does                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `.with(props)` / `.with(key, value)` | Adds props                                                                                        |
| `.forceBase()`                       | Closing goes to the page of the third argument, even when an Inertia visit came from another page |
| `.refreshBackdrop()`                 | Runs the handler of the page behind even when an Inertia request asked for the modal alone        |

`<ModalLink>` reads only the modal from the answer, so with it
`.refreshBackdrop()` does not change the page on screen.

## A record that does not exist

`findOrFail` answers 404, and the link that opened the modal
[handles the failure](../modals/errors.md). To show your app's own 404 page, let the
link [open as a page](../modals/links.md#open-as-a-page-instead). To explain it in place, return
another modal:

```ts
const user = await User.find(params.id)
if (!user) return inertia.modal('users/not_found', {}, { route: 'users.index' })
```
