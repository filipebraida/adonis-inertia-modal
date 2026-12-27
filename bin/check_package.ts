/*
 * What only shows once the package is packed and installed: files left out or
 * in, exports, types, a framework it should not ask for. Run it after a build:
 * `npm run check:package`, or `npm run check:package -- <dir>` to keep the apps.
 *
 * The apps are installed by npm, which refuses versions the peer ranges do not
 * allow, at the versions installed here.
 */

import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, posix, resolve } from 'node:path'

const root = join(import.meta.dirname, '..')

const adapters = {
  react: {
    packages: ['@inertiajs/react', 'react', 'react-dom', '@types/react', '@types/react-dom'],
    types: 'react.tsx',
    other: 'vue',
  },
  vue: { packages: ['@inertiajs/vue3', 'vue'], types: 'vue.ts', other: 'react' },
}

function run(command: string, args: string[], cwd: string) {
  try {
    return execFileSync(command, args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    })
  } catch (error) {
    console.error((error as { stdout?: string }).stdout)
    throw error
  }
}

async function installed(name: string) {
  const manifest = await readFile(join(root, 'node_modules', name, 'package.json'), 'utf8')
  return `${name}@${JSON.parse(manifest).version}`
}

/** The peers the package needs, and those that `@adonisjs/inertia` needs in turn. */
const server = [
  '@adonisjs/core',
  '@adonisjs/inertia',
  '@adonisjs/session',
  '@adonisjs/vite',
  'vite',
]

/** A file of `tests/`, importing the package instead of its source. */
async function copy(from: string, to: string) {
  const source = await readFile(join(root, 'tests', from), 'utf8')
  await writeFile(
    to,
    source
      .replace(/'(\.\.\/)+src\/client\/(react|vue)\/index\.ts'/, `'adonis-inertia-modal/$2'`)
      .replace(`'../../../styles.css'`, `'adonis-inertia-modal/styles.css'`)
  )
}

const keep = process.argv[2]
const out = keep ? resolve(keep) : await mkdtemp(join(tmpdir(), 'adonis-inertia-modal-'))
await mkdir(out, { recursive: true })

const [pack] = JSON.parse(
  run('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', out], root)
)
const packed: string[] = pack.files.map((file: { path: string }) => file.path)
const allowed = [
  /^build\/(?!bin|tests)/,
  /^(README|LICENSE|CHANGELOG)\.md$/,
  /^(package\.json|styles\.css|docs\/changelog\.md|skills\/adonis-inertia-modal\/SKILL\.md)$/,
  /^docs\/(start|server|modals|look|operate|reference)\/[^/]+\.md$/,
]
const stray = packed.filter((path) => !allowed.some((it) => it.test(path)))
if (stray.length > 0) throw new Error(`Packed by mistake: ${stray.join(', ')}`)

// The skill sends an agent to these pages, and the pages to each other.
if (!packed.includes('skills/adonis-inertia-modal/SKILL.md')) throw new Error('No skill packed')
for (const path of packed.filter((it) => /^(docs|skills)[/]/.test(it))) {
  const text = await readFile(join(root, path), 'utf8')
  for (const [, link] of text.matchAll(/\]\((\.[^)#\s]+)/g)) {
    const target = posix.join(posix.dirname(path), link)
    if (!packed.includes(target)) throw new Error(`${path}: ${link} is not in the package`)
  }
}

for (const [adapter, { packages, types, other }] of Object.entries(adapters)) {
  const app = join(out, adapter)
  await rm(app, { recursive: true, force: true })
  await mkdir(join(app, 'app'), { recursive: true })
  await writeFile(join(app, 'package.json'), '{ "private": true, "type": "module" }')

  const versions = await Promise.all([...server, ...packages].map(installed))
  console.log(`${adapter}: ${versions.join(' ')}`)
  run('npm', ['install', '--no-audit', '--no-fund', join(out, pack.filename), ...versions], app)

  const tree = run('npm', ['ls', '--all', '--parseable'], app).split(/\r?\n/)
  const copies = (name: string) => tree.filter((path) => path.endsWith(join('node_modules', name)))
  if (copies('@inertiajs/core').length !== 1) throw new Error(`${adapter}: not one Inertia core`)
  if (copies(other).length > 0) throw new Error(`${adapter}: ${other} was installed too`)

  const entries = ['', '/types', '/modal_provider', `/${adapter}`]
  const imports = entries.map((entry) => `await import('adonis-inertia-modal${entry}')`)
  run('node', ['--input-type=module', '--eval', imports.join(';')], app)

  await copy(`types/${types}`, join(app, types))
  await copy(`browser/app/${types}`, join(app, 'app', types))
  await copy('browser/app/setup.ts', join(app, 'app/setup.ts'))
  await cp(join(root, 'tests/browser/app/css.d.ts'), join(app, 'app/css.d.ts'))
  await writeFile(
    join(app, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: 'esnext',
        module: 'esnext',
        moduleResolution: 'bundler',
        allowImportingTsExtensions: true,
        jsx: 'react-jsx',
        lib: ['ESNext', 'DOM', 'DOM.Iterable'],
        types: [],
        skipLibCheck: true,
      },
      include: [types, 'app'],
    })
  )
  run('node', [join(root, 'node_modules/typescript/bin/tsc'), '--project', app], app)
}

if (keep) console.log(`The apps are in ${out}`)
else await rm(out, { recursive: true, force: true })
