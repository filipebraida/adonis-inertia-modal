import { defineConfig, type DefaultTheme } from 'vitepress'

import { frameworkBlocks } from './plugins/framework'
import { fromSite } from './plugins/imports'
import { outsideLinks } from './plugins/links'
import { writeLlms } from './plugins/llms'
import { slug } from './plugins/slug'
import { codeTheme } from './theme/code'
import { FRAMEWORK_SCRIPT } from './theme/framework'

const REPO = 'filipebraida/adonis-inertia-modal'
const BASE = '/adonis-inertia-modal/'
const SITE = `https://filipe.braida.com.br${BASE}`

type Link = [text: string, page: string]

const group = (text: string, links: Link[]): DefaultTheme.SidebarItem => ({
  text,
  items: links.map(([label, link]) => ({ text: label, link })),
})

export default defineConfig({
  srcDir: '../docs',
  base: BASE,
  cleanUrls: true,
  lang: 'en',
  title: 'adonis-inertia-modal',
  description:
    'Modals and slideovers that an AdonisJS controller returns, for Inertia apps with React or Vue.',
  sitemap: { hostname: SITE },
  head: [['script', {}, FRAMEWORK_SCRIPT]],
  transformHead: ({ page }) =>
    page === 'index.md' || page === '404.md'
      ? []
      : [['link', { rel: 'alternate', type: 'text/markdown', href: SITE + page }]],
  buildEnd: (config) =>
    writeLlms(config, {
      repo: REPO,
      notes: [
        'For AdonisJS 7 with Inertia 3, in React 19 or Vue 3.5.',
        'Start with Getting started: from the install to a form that saves from a modal.',
        'Props, events and options are in the pages under Reference.',
        'From version 1.2.0 on, the npm package ships these pages and a skill: node_modules/adonis-inertia-modal/skills/adonis-inertia-modal/SKILL.md',
        'A page shows React and Vue one after the other, each under its name.',
      ].join('\n'),
    }),
  markdown: {
    theme: codeTheme,
    anchor: { slugify: slug },
    config: (md) => {
      frameworkBlocks(md)
      outsideLinks(md, REPO)
    },
  },
  vite: {
    plugins: [fromSite()],
  },
  themeConfig: {
    search: { provider: 'local' },
    outline: { level: [2, 3], label: 'On this page' },
    editLink: {
      pattern: `https://github.com/${REPO}/edit/main/docs/:path`,
      text: 'Edit on GitHub',
    },
    footer: {
      message: 'MIT license',
      copyright: 'For AdonisJS 7 with Inertia, in React 19 or Vue 3.5',
    },
    nav: [
      { text: 'Docs', link: '/start/getting-started', activeMatch: '^/(?!reference/|changelog|$)' },
      { text: 'Reference', link: '/reference/components', activeMatch: '^/reference/' },
      { text: 'Changelog', link: '/changelog' },
      { text: 'GitHub', link: `https://github.com/${REPO}`, noIcon: true },
    ],
    sidebar: [
      group('Start', [
        ['Getting started', '/start/getting-started'],
        ['How it works', '/start/how-it-works'],
        ['For coding agents', '/start/coding-agents'],
      ]),
      group('Server', [
        ['Return a modal', '/server/modals'],
        ['Props that load later', '/server/props'],
      ]),
      group('Modals', [
        ['Links', '/modals/links'],
        ['Closing', '/modals/closing'],
        ['Forms', '/modals/forms'],
        ['Errors', '/modals/errors'],
        ['Stacking and events', '/modals/stacking'],
        ['Open from code', '/modals/from-code'],
        ['Accessibility', '/modals/accessibility'],
      ]),
      group('Look', [
        ['Styling', '/look/styling'],
        ['Popovers and selects', '/look/popovers'],
      ]),
      group('Operate', [
        ['Testing', '/operate/testing'],
        ['Changelog', '/changelog'],
      ]),
      group('Reference', [
        ['Components and hooks', '/reference/components'],
        ['Configuration', '/reference/configuration'],
      ]),
    ],
  },
})
