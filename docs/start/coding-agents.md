---
title: For coding agents
description: The skill in the npm package, llms.txt and the Markdown of every page, for an agent that writes the code with you.
---

# For coding agents

An agent that knows the package only from memory mixes versions and invents options.
Point it at the documentation of the version you installed: it comes in the npm package
from version 1.2.0 on, with a skill that says what to read for each task.

## Tell your agent where to look

Add this to the file your agent reads at the start, such as `AGENTS.md` or `CLAUDE.md`,
in the root of your app:

```md
For modals, slideovers and confirmations, read
node_modules/adonis-inertia-modal/skills/adonis-inertia-modal/SKILL.md
before you write code.
```

In a monorepo, write the path of the app that installs the package, such as
`apps/web/node_modules/…`.

There is nothing else to install or to update: a new version of the package brings its
own skill and pages.

## What the package ships

| Path in `node_modules/adonis-inertia-modal`                                          | What it is                                                              |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| [`skills/adonis-inertia-modal/SKILL.md`](../../skills/adonis-inertia-modal/SKILL.md) | The order of a setup, the mistakes to avoid, and the page for each task |
| `docs/`                                                                              | The pages of this site, in Markdown                                     |
| `CHANGELOG.md`                                                                       | What changed in each version                                            |

## Read this site as Markdown

For an agent that reads the web, or a chat you paste into:

- [`llms.txt`](https://filipe.braida.com.br/adonis-inertia-modal/llms.txt) lists every
  page, with its address and what it holds.
- [`llms-full.txt`](https://filipe.braida.com.br/adonis-inertia-modal/llms-full.txt) is
  every page in one file.
- Every page is also there as Markdown: add `.md` to its address, or use **Copy page as
  Markdown** at its top. It has the React and the Vue code, whichever you chose on the
  site.

The site follows the latest version. For another one, read the files in `node_modules`.
