# adonis-inertia-modal

Modals and slideovers for [AdonisJS](https://adonisjs.com) apps that use
[Inertia](https://inertiajs.com), with React or Vue 3.

A controller answers with a modal, as it would with a page. The modal opens over
the page the person is on, has its own address and shows its validation errors.
There is no open state to keep in the client.

**[Read the documentation](https://filipe.braida.com.br/adonis-inertia-modal/)**,
where you can also try it in the page.

## A first look

The controller returns the modal and names the page behind it:

```ts
// app/controllers/users_controller.ts
export default class UsersController {
  async edit({ inertia, params }: HttpContext) {
    const user = await User.findOrFail(params.id)

    return inertia.modal('users/edit', { user }, { route: 'users.index' })
  }
}
```

A link opens it, in React and in Vue:

```tsx
<ModalLink href="/users/1/edit">Edit</ModalLink>
```

- **From the link**, the page stays as it was, with what was typed and scrolled.
- **At its own address**, the server draws the page behind and the modal opens on
  top, so it can be shared.
- **A refused form** keeps its modal open, with what was typed and the errors.

It also has stacked modals that talk to each other, props that load later,
prefetch, a question before discarding a form, and modals without the server. It is
the browser's own `<dialog>`, with a small stylesheet and no CSS framework.

## Install

```sh
node ace add adonis-inertia-modal
```

Then follow [Getting started](https://filipe.braida.com.br/adonis-inertia-modal/start/getting-started):
it goes from here to a form that saves from a modal, step by step.

## With a coding agent

From version 1.2.0 on, the package ships a skill and the documentation of its version.
Add one line to your `AGENTS.md` or `CLAUDE.md`:

```md
For modals, read node_modules/adonis-inertia-modal/skills/adonis-inertia-modal/SKILL.md first.
```

There is also an [`llms.txt`](https://filipe.braida.com.br/adonis-inertia-modal/llms.txt).

## Requirements

- `@adonisjs/core` ^7
- `@adonisjs/inertia` ^5, which asks for an Inertia client of 3.4 or newer, and for
  React 19.2.3 or Vue 3.5.17 at least
- React 19 with `@inertiajs/react` ^3, **or** Vue 3 with `@inertiajs/vue3` ^3

## Documentation

- [Return a modal](https://filipe.braida.com.br/adonis-inertia-modal/server/modals)
  and [props that load later](https://filipe.braida.com.br/adonis-inertia-modal/server/props)
- [Links](https://filipe.braida.com.br/adonis-inertia-modal/modals/links),
  [closing](https://filipe.braida.com.br/adonis-inertia-modal/modals/closing),
  [forms](https://filipe.braida.com.br/adonis-inertia-modal/modals/forms) and
  [errors](https://filipe.braida.com.br/adonis-inertia-modal/modals/errors)
- [Styling](https://filipe.braida.com.br/adonis-inertia-modal/look/styling) and
  [popovers inside a modal](https://filipe.braida.com.br/adonis-inertia-modal/look/popovers)
- [Components and hooks](https://filipe.braida.com.br/adonis-inertia-modal/reference/components)
  and [configuration](https://filipe.braida.com.br/adonis-inertia-modal/reference/configuration)
- [Changelog](CHANGELOG.md)

## Contributing

Bug reports, reproductions and pull requests are welcome. See
[CONTRIBUTING.md](https://github.com/filipebraida/adonis-inertia-modal/blob/main/CONTRIBUTING.md) for the setup, the checks and how PRs are
integrated.

## Credits

Architecture inspired by [inertiaui/modal](https://github.com/inertiaui/modal),
[momentum-modal](https://github.com/lepikhinb/momentum-modal) and
[emargareten/inertia-modal](https://github.com/emargareten/inertia-modal),
adapted to the AdonisJS Inertia adapter.

## License

MIT
