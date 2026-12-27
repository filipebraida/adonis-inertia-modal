# Contributing

Thanks for considering a contribution. Bug reports, reproductions and pull
requests are all welcome.

## Getting set up

Node 24.11 or newer (the tooling asks for it; the package itself runs on any Node 24),
and pnpm, at the version `packageManager` names in `package.json`:

```sh
git clone https://github.com/filipebraida/adonis-inertia-modal.git
cd adonis-inertia-modal
pnpm install
```

The main suite runs a DOM under Node via `@happy-dom/global-registrator`, so it
needs no browser. The browser suite does; install its browsers once:

```sh
pnpm exec playwright install chromium firefox webkit
```

## The checks

```sh
npm run quick:test   # the suite, no coverage — what you want while iterating
npm run test:browser # the browser suite, on Chromium, Firefox and WebKit
npm test             # lint + suite + coverage report
npm run lint         # eslint (includes prettier)
npm run format       # prettier --write, fixes most lint complaints
npm run typecheck    # tsc --noEmit
npm run build        # tsdown bundle + declarations
npm run check:package # after a build: installs the packed package in apps of its own
```

CI installs from `pnpm-lock.yaml` as it is (`--frozen-lockfile`), so commit the
lockfile with any change of dependencies. It runs lint, typecheck, the package check
and the browser suite on Ubuntu, and the main suite on Ubuntu and Windows. Run
`npm run lint` and `npm run quick:test` before pushing and you will rarely be
surprised.

Every Monday, and on demand from the Actions tab, `compatibility.yml` repeats the
checks away from the lockfile: on the oldest versions the package supports, and on
the newest its ranges allow. A failure there with `main` green means a dependency
moved; the summary of the run lists the versions. To reproduce the second one:

```sh
npm install # not pnpm: npm leaves the lockfile alone and takes the newest versions
npm run build
npm run check:package -- /tmp/apps
PACKAGED_APPS=/tmp/apps BROWSERS=chromium npm run test:browser
```

Run it in a copy of the repo, or `pnpm install` afterwards to come back.

While iterating, filter instead of running everything:

```sh
npm run quick:test -- --files="vue"
npm run quick:test -- --groups="vue | portal container"
npm run quick:test -- --tests="opens a modal from within a modal (stacked)"
npm run quick:test -- --failed
BROWSERS=chromium npm run test:browser -- --groups="browser | chromium | vue"
```

## How the package is laid out

```
src/                    server side: ModalResponse, prop resolution, headers
src/client/core/        framework-agnostic client: stack, config, prefetch, history
src/client/react/       React adapter
src/client/vue/         Vue 3 adapter
providers/              the AdonisJS provider that adds inertia.modal()
tests/                  Japa specs, mirroring the layout above
tests/browser/          the same scenarios for React and Vue in real browsers
tests/types/            what apps may write against the public types
```

Two things worth knowing before you change client code:

**React and Vue are expected to stay at parity.** The documentation
shows every feature in both. A feature landing in one adapter should land in the
other, with the same behaviour and mirrored tests — or its page needs to say how
they differ, in the same PR.

**The modal envelope is not the Inertia page object.** Server-side props travel
nested under a shared `modal` prop, so anything Inertia signals through
top-level page fields (`onceProps`, `scrollProps`, `mergeProps`,
`matchPropsOn`, …) has nowhere to go. `src/resolve_modal_props.ts` rejects
those wrappers with an explicit error rather than dropping them silently. If
you are adding support for a new Inertia prop wrapper, that file is where the
decision gets made.

## Tests

Every behaviour change wants a test. The suite uses
[Japa](https://japa.dev) with `@japa/assert`; client tests use
`@testing-library/react` and `@vue/test-utils`.

Esc, focus, layout and history are the browser's own: happy-dom does not have
them, so test those in `tests/browser/`.

A test that guards against a regression should **fail without your fix**.
Check it: stash the source change, run the test, confirm it goes red, restore.
It is the difference between a test that documents the fix and one that only
documents that the code runs.

## Documentation

The pages are in `docs/` and the site that shows them in `site/`, whose
[README](site/README.md) says how to run it. Each fact has one place: the README
only presents the package.

React and Vue examples go in pairs, between the marks `<!-- react -->`,
`<!-- vue -->` and `<!-- /framework -->`; what is true of both stays outside them.
Start an example that is a whole file with a comment that names it. Every example is
compiled by `node --test tests/examples.test.ts`, in `site/`.

The package ships these pages and `skills/adonis-inertia-modal/SKILL.md`. A change to an
option or to a limit usually changes the skill too. `npm run check:package` checks that
every page they link to is packed.

## Commits and pull requests

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org)
— `feat:`, `fix:`, `chore:`, `test:`, `docs:`, `refactor:`, with an optional
scope (`fix(client):`, `feat(vue):`) and `!` for a breaking change. The
changelog is written from them.

Explain _why_ in the body, not just what. The diff already shows what changed;
what it cannot show is the reasoning that makes the change reviewable.

PRs are integrated by rebase onto `main`, so your branch may be replayed rather
than merged with the button. Your authorship is preserved. GitHub will show the
PR as closed rather than merged — that is the rebase, not a rejection.

## Releasing

A release is a tag; `.github/workflows/release.yml` does the rest. Nothing is
published from a local machine.

1. Set `version` in `package.json`, and date the `## Unreleased` section of
   `CHANGELOG.md`: `## 1.1.0 — 2026-08-22`.
2. Commit both as `chore: prepare 1.1.0`, push, and wait for the checks on `main`.
3. Tag that commit and push the tag: `git tag v1.1.0 && git push origin v1.1.0`.

The workflow runs every check again, refuses a tag that does not match
`package.json`, publishes to npm with provenance, and creates the GitHub release.
The version picks the npm dist-tag: `-alpha`, `-beta` and `-rc` publish under that
name, anything else under `latest`.

## Verifying against a real app

The automated suite covers behaviour, but the package's whole point is what
happens inside a running AdonisJS + Inertia app. For changes to rendering,
transitions, focus or the browser's top-layer, it is worth checking in a real
one: scaffold an AdonisJS 7 app with the Inertia starter kit, then point it at
your checkout with `pnpm link` (or `npm i /path/to/adonis-inertia-modal`).

There is no example app committed to this repo, so mention in your PR what you
verified by hand and how.

## Reporting bugs and asking questions

Open an issue — the bug and feature templates ask for what is usually needed.
Usage questions are welcome as blank issues; there is no separate forum.

A reproduction beats a description. The most useful report names the versions
(`adonis-inertia-modal`, `@adonisjs/inertia`, `@inertiajs/*`), says whether it
is React or Vue, and shows the controller returning the modal alongside the
component receiving it.

## License

By contributing you agree that your contributions are licensed under the
[MIT License](./LICENSE.md).
