/*
 * The smallest backend that speaks Inertia's protocol, for the browser suite.
 * It answers the way AdonisJS does where that matters to a modal: Shield's
 * XSRF check, and the query of a redirect-back written as `roles[0]=a`.
 */

import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { build, type Rollup } from 'vite'

const VERSION = '1'

function cookies(request: IncomingMessage): Record<string, string> {
  return Object.fromEntries(
    (request.headers.cookie ?? '')
      .split('; ')
      .filter(Boolean)
      .map((pair) => pair.split('=') as [string, string])
  )
}

async function body(request: IncomingMessage): Promise<Record<string, any>> {
  let text = ''
  for await (const chunk of request) text += chunk
  return text ? JSON.parse(text) : {}
}

/** Compile a fixture app; answers with its files by path. */
async function compile(adapter: string): Promise<Map<string, string>> {
  const entry = adapter === 'react' ? 'react.tsx' : 'vue.ts'
  // The apps `check:package` leaves behind use the package as installed, not its source.
  const apps = process.env.PACKAGED_APPS
  const root = apps ? join(apps, adapter, 'app') : join(import.meta.dirname, 'app')
  const { output } = (await build({
    configFile: false,
    root,
    logLevel: 'error',
    build: {
      write: false,
      minify: false,
      rollupOptions: {
        input: join(root, entry),
        output: { entryFileNames: 'app.js', assetFileNames: 'app.[ext]' },
      },
    },
  })) as Rollup.RollupOutput
  return new Map(
    output.map((file) => [
      `/${file.fileName}`,
      file.type === 'chunk' ? file.code : String(file.source),
    ])
  )
}

export async function startServer(adapter: string) {
  const files = await compile(adapter)
  let saved = 0
  const records: Record<number, string> = { 1: 'Ada', 2: 'Alan' }

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url!, 'http://localhost')
    const file = files.get(url.pathname)
    if (file !== undefined) {
      const type = url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript'
      response.writeHead(200, { 'content-type': type }).end(file)
      return
    }
    const address = decodeURI(url.pathname) + url.search
    const jar = cookies(request)
    const header = (name: string) => request.headers[name] as string | undefined
    const input = request.method === 'GET' ? {} : await body(request)

    if (request.method !== 'GET' && header('x-xsrf-token') !== jar['XSRF-TOKEN']) {
      response.writeHead(403).end('Invalid or expired CSRF token')
      return
    }

    const redirect = (location: string, headers = {}) =>
      response.writeHead(303, { location, ...headers }).end()

    const send = (pageUrl: string, component: string, modal?: Record<string, unknown>) => {
      const refused = jar.refused === '1'
      const notice = jar.notice
      const props: Record<string, unknown> = {
        saved,
        errors: refused ? { name: 'Too short' } : {},
        notice,
        rows: ['Row'],
      }
      if (modal) {
        props.modal = {
          baseUrl: '/items',
          redirectUrl: header('x-inertia-modal-redirect') ?? '/items',
          key: header('x-inertia-modal-key') ?? randomUUID(),
          ...modal,
        }
      }
      const flash = notice ? { notice } : {}
      // For <InfiniteScroll>: the rows are the second page, and the only one there is.
      const scrollProps = {
        rows: { pageName: 'page', previousPage: null, nextPage: null, currentPage: 2 },
      }
      const page = { component, props, url: pageUrl, version: VERSION, flash, scrollProps }
      response.setHeader('set-cookie', [
        `XSRF-TOKEN=${jar['XSRF-TOKEN'] ?? randomUUID()}; Path=/`,
        'refused=; Max-Age=0; Path=/',
        'notice=; Max-Age=0; Path=/',
      ])
      if (header('x-inertia')) {
        response.writeHead(200, {
          'content-type': 'application/json',
          'x-inertia': 'true',
          'vary': 'X-Inertia',
        })
        response.end(JSON.stringify(page))
        return
      }
      const html = `<!doctype html><html lang="en"><head><title>Fixture</title>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <link rel="stylesheet" href="/app.css"></head><body>
        <script data-page="app" type="application/json">${JSON.stringify(page).replaceAll('<', '\\u003c')}</script>
        <div id="app"></div>
        <script type="module" src="/app.js"></script>
        </body></html>`
      response.setHeader('content-type', 'text/html')
      response.end(html)
    }

    switch (`${request.method} ${url.pathname}`) {
      case 'GET /items':
        return send(address, 'items')
      case 'GET /other':
        return send(address, 'other')
      case 'GET /items/edit':
        return send(address, 'items', {
          component: 'edit',
          props: { name: header('x-draft') ?? 'Ada' },
        })
      case 'GET /feed':
        return send(address, 'feed')
      case 'GET /feed/edit':
        return send(address, 'feed', {
          component: 'edit',
          props: { name: 'Ada' },
          baseUrl: '/feed',
          redirectUrl: '/feed?page=2',
        })
      case 'GET /items/1/edit':
      case 'GET /items/2/edit': {
        const id = Number(url.pathname.split('/')[2])
        return send(address, 'items', {
          component: 'record',
          props: { id, name: records[id], saved },
        })
      }
      case 'PUT /items/1':
      case 'PUT /items/2': {
        const isValid = input.name.length >= 3
        if (isValid) {
          saved += 1
          records[Number(url.pathname.split('/')[2])] = input.name
        }
        const cookie = isValid ? {} : { 'set-cookie': 'refused=1; Path=/' }
        return redirect(new URL(header('referer')!).pathname, cookie)
      }
      case 'GET /items/task':
        return send(address, 'items', { component: 'task', props: {} })
      case 'GET /items/message':
        return send(address, 'items', { component: 'message', props: {} })
      case 'GET /items/note':
        return send(address, 'items', { component: 'note', props: {} })
      case 'POST /drafts':
        return send('/items', 'items', { component: 'edit', props: { name: input.name } })
      // What an expired session does: a message for the next page only, and a redirect to it.
      case 'GET /items/private':
        return redirect(url.searchParams.get('to') ?? '/login', {
          'set-cookie': 'notice=Expired; Path=/',
        })
      case 'GET /login':
        return send(address, 'login')
      case 'GET /items/refused':
        response.writeHead(403).end('Not allowed')
        return
      case 'PUT /items': {
        if (input.name.length >= 3) {
          saved += 1
          return redirect(input.to ?? '/items')
        }
        const back = new URL(header('referer')!)
        const query = [...back.searchParams].map(([key, value], at) =>
          key.endsWith('[]') ? `${key.slice(0, -2)}[${at}]=${value}` : `${key}=${value}`
        )
        // `?dropped` stands for `forwardQueryString: false`, the default in AdonisJS.
        const isKept = query.length > 0 && !back.searchParams.has('dropped')
        const location = back.pathname + (isKept ? `?${encodeURI(query.join('&'))}` : '')
        return redirect(location, { 'set-cookie': 'refused=1; Path=/' })
      }
      default:
        response.writeHead(404).end('Not found')
    }
  }

  const server = createServer((request, response) => {
    handle(request, response).catch((error) => response.writeHead(500).end(String(error?.stack)))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close() {
      server.closeAllConnections()
      server.close()
    },
  }
}
