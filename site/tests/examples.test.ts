import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { test } from 'node:test'
import { promisify } from 'node:util'

const DOCS = new URL('../../docs/', import.meta.url)
const SITE = new URL('../', import.meta.url)
const OUT = new URL('.examples/', SITE)

/** What an example without imports takes for granted. */
const CLIENT = `Deferred, Modal, ModalLink, putConfig, WhenVisible`
const PRELUDE = {
  tsx: `import { useForm } from '@inertiajs/react'
import { ${CLIENT} } from 'adonis-inertia-modal/react'
declare const form: ReturnType<typeof useForm<{ name: string }>>
void [${CLIENT}, form]
`,
  vue: `<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import { ${CLIENT} } from 'adonis-inertia-modal/vue'
const form = useForm({ name: '' })
</script>
`,
  ts: `import type { HttpContext } from '@adonisjs/core/http'
import router from '@adonisjs/core/services/router'
import { putConfig } from 'adonis-inertia-modal/react'
import { controllers } from '#generated/controllers'
import User from '#models/user'
declare const inertia: HttpContext['inertia']
declare const params: { id: number }
declare const user: User
void [router, putConfig, controllers, User, inertia, params, user]
`,
}

/** The app around the examples. */
const APP = `
declare module '#models/user' {
  export default class User {
    static find(id: unknown): Promise<User | null>
    static findOrFail(id: unknown): Promise<User>
    id: number
    merge(values: { name?: string }): this
    save(): Promise<this>
  }
}
declare module '#models/invoice' {
  export default class Invoice {
    static findOrFail(id: unknown): Promise<Invoice>
    related(name: 'lines' | 'customer'): { query(): Promise<{ id: number }[]> & { first(): Promise<{ id: number } | null> } }
  }
}
declare module '#generated/controllers' {
  export const controllers: { Users: () => Promise<{ default: new () => Record<'index' | 'edit' | 'update', () => void> }> }
}
declare module '#validators/user' {
  export const updateUserValidator: import('@vinejs/vine').VineValidator<any, undefined>
}
declare module '@playwright/test' {
  export { expect, test } from 'playwright/test'
}
declare module 'vitest' {
  export const test: (name: string, run: () => Promise<void>) => void
  export const expect: (value: unknown) => Record<'toBeTruthy' | 'toBeNull', () => void> & Record<'toBe' | 'toContain', (value: unknown) => void>
}
`

/** The types that an AdonisJS app loads by its providers and plugins. */
const TYPES = `import '@japa/api-client'
import '@adonisjs/core/providers/vinejs_provider'
import '@adonisjs/inertia/inertia_middleware'
import '@adonisjs/inertia/plugins/api_client'
import 'adonis-inertia-modal/modal_provider'
`

function complete(kind: 'ts' | 'tsx' | 'vue', code: string): string {
  if (kind === 'vue') return code.includes('<script') ? code : PRELUDE.vue + code
  if (/^import /m.test(code)) return code
  if (kind === 'tsx' && /^export /m.test(code)) return code
  if (kind === 'tsx') return `${PRELUDE.tsx}export const example = (\n${code})\n`
  if (/^export /m.test(code)) return PRELUDE.ts + code
  return `${PRELUDE.ts}export async function example() {\n${code}}\n`
}

test('every example of the pages compiles', async () => {
  await rm(OUT, { recursive: true, force: true })
  const names = (await readdir(DOCS, { recursive: true })).filter((name) => name.endsWith('.md'))
  let count = 0
  for (const name of names) {
    const text = await readFile(new URL(name.replaceAll('\\', '/'), DOCS), 'utf8')
    const folder = new URL(`${name.replaceAll('\\', '/').slice(0, -3)}/`, OUT)
    await mkdir(folder, { recursive: true })
    for (const [, kind, code] of text.matchAll(/^```(tsx|ts|vue)\n([\s\S]*?)^```$/gm)) {
      const line = text.slice(0, text.indexOf(code)).split('\n').length
      const file = new URL(`line_${line}.${kind}`, folder)
      await writeFile(file, complete(kind as 'ts', code))
      count++
    }
  }
  assert.ok(count >= 75, `${count} examples`)

  await writeFile(new URL('app.d.ts', OUT), APP)
  await writeFile(new URL('types.ts', OUT), TYPES)
  await writeFile(
    new URL('tsconfig.json', OUT),
    JSON.stringify({
      compilerOptions: {
        target: 'ESNext',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        jsx: 'react-jsx',
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: ['vite/client'],
        lib: ['ESNext', 'DOM', 'DOM.Iterable'],
        // One copy for the examples and for the packages of the root.
        paths: Object.fromEntries(
          ['vue', '@japa/api-client', '@japa/runner'].map((it) => [it, [`../node_modules/${it}`]])
        ),
      },
      vueCompilerOptions: { strictTemplates: false },
      include: ['./**/*'],
    })
  )
  const compiler = new URL('node_modules/vue-tsc/bin/vue-tsc.js', SITE).pathname
  const run = promisify(execFile)
  const problems = await run(process.execPath, [
    compiler,
    '-p',
    new URL('tsconfig.json', OUT).pathname,
  ]).then(
    () => '',
    (error: { stdout: string; message: string }) => error.stdout || error.message
  )
  assert.equal(problems, '')
})
