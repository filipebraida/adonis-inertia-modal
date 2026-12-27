/*
 * adonis-inertia-modal — framework-agnostic core
 *
 * Default HTTP client: the one Inertia itself uses. Modals get what visits get —
 * the XSRF token, the app's `http.onRequest`/`onResponse`/`onError` handlers and
 * whatever client was set with `http.setClient()`.
 */

import type { HttpClientLike, HttpResponseLike } from './open.ts'
import { hasLeftPage } from './page_modal.ts'
import type { HttpMethod } from './types.ts'

/** The slice of Inertia's `http` export used here. */
export interface InertiaHttp {
  getClient(): {
    request(config: {
      url: string
      method: HttpMethod
      data?: unknown
      headers?: Record<string, string>
      signal?: AbortSignal
    }): Promise<HttpResponseLike>
  }
}

/** Serialize a (possibly nested/array) value into URLSearchParams. */
function appendParam(
  search: URLSearchParams,
  key: string,
  value: unknown,
  arrayFormat: 'brackets' | 'indices'
): void {
  if (value === undefined || value === null) {
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      const itemKey = arrayFormat === 'indices' ? `${key}[${index}]` : `${key}[]`
      appendParam(search, itemKey, item, arrayFormat)
    })
  } else if (typeof value === 'object') {
    for (const [nestedKey, nestedValue] of Object.entries(value as Record<string, unknown>)) {
      appendParam(search, `${key}[${nestedKey}]`, nestedValue, arrayFormat)
    }
  } else {
    search.append(key, String(value))
  }
}

/** Serialize a params object into a query string, handling arrays/nested objects. */
export function serializeParams(
  params: Record<string, unknown>,
  arrayFormat: 'brackets' | 'indices' = 'brackets'
): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    appendParam(search, key, value, arrayFormat)
  }
  return search.toString()
}

/** The address of the Inertia page in a response, or undefined when it is not one. */
function pageUrl(data: unknown): string | undefined {
  try {
    const page = typeof data === 'string' ? JSON.parse(data) : data
    return typeof page?.component === 'string' ? page.url : undefined
  } catch {
    return undefined
  }
}

export function createInertiaClient(http: InertiaHttp): HttpClientLike {
  return {
    async request({ url, method, data, params, headers, queryStringArrayFormat, signal }) {
      const query = params ? serializeParams(params, queryStringArrayFormat) : ''
      const href = query ? `${url}${url.includes('?') ? '&' : '?'}${query}` : url

      const response = await http.getClient().request({ url: href, method, data, headers, signal })

      // Inertia's client does not tell that a redirect was followed; the page does.
      const landed = pageUrl(response.data)
      const redirected = landed !== undefined && hasLeftPage(href, landed, false)
      return { ...response, redirected, url: landed }
    },
  }
}
