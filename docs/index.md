---
layout: landing
sidebar: false
pageClass: landing
title: adonis-inertia-modal
titleTemplate: Modals for AdonisJS and Inertia
description: Modals and slideovers that an AdonisJS controller returns, for Inertia apps with React or Vue.
home:
  note: AdonisJS and Inertia, in React and Vue
  title: Return a modal from your controller.
  text: Any route can open over the page the person is on, with its own address, its data and its validation errors. There is no open state to keep in the client.
  start: { text: Get started, link: /start/getting-started }
  command: node ace add adonis-inertia-modal
  code: { title: Your code, text: 'A link, and a route that answers with a modal.', runs: 12 }
  demo: { title: Their page, text: 'The modal opens over it, and a save changes the row.', run: Run it }
  features:
    title: What you get
    all: Getting started
    items:
      - title: An address for each modal
        text: Opened directly, the route draws the page behind it and the modal on top.
        link: /start/getting-started#return-a-modal
      - title: The page stays as it was
        text: What was typed and scrolled under the modal is still there when it closes.
        link: /start/getting-started#open-it-with-modallink
      - title: Errors in the form
        text: A refused form keeps its modal open, with what was typed and the errors.
        link: /start/getting-started#save-from-the-modal
      - title: The browser's own dialog
        text: Focus stays inside, Esc closes, and the focus goes back to what opened it.
        link: /start/getting-started#write-the-modals-page
---

```tsx
<ModalLink href="/users/1/edit">Edit</ModalLink>
```

```ts
// app/controllers/users_controller.ts
export default class UsersController {
  async edit({ inertia, params }: HttpContext) {
    const user = await User.findOrFail(params.id)

    return inertia.modal(
      'users/edit',
      { user },
      { route: 'users.index' } // the page behind it
    )
  }
}
```
