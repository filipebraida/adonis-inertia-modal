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
  demo:
    { title: Their page, text: 'The modal opens over it, and a save changes the row.', run: Run it }
  features:
    title: What you get
    all: Getting started
    items:
      - title: An address for each modal
        text: 'Share it, and it opens with the page behind it and the modal on top.'
        link: /start/how-it-works
      - title: The page stays as it was
        text: What was typed and scrolled under the modal is still there when it closes.
        link: /modals/links
      - title: Errors in the form
        text: A refused form keeps its modal open, with what was typed and the errors.
        link: /modals/forms
      - title: The browser's own dialog
        text: Focus stays inside, Esc closes, and the focus goes back to what opened it.
        link: /modals/accessibility
      - title: A question before leaving
        text: A form can refuse to close until the person agrees to lose the changes.
        link: /modals/closing
      - title: Modals over modals
        text: One can open another, hear what was chosen in it and carry on.
        link: /modals/stacking
  agents:
    title: Your coding agent can read it too
    items:
      - title: A skill in the npm package
        text: It matches the version you installed, so your agent follows the API you have.
      - title: llms.txt
        text: An index of every page, with full links.
        link: /llms.txt
      - title: Every page as Markdown
        text: Add .md to the address of any page.
    text: 'One line in your AGENTS.md or CLAUDE.md is enough:'
    line: For modals, read node_modules/adonis-inertia-modal/skills/adonis-inertia-modal/SKILL.md first.
    more: { text: More for coding agents, link: /start/coding-agents }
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
