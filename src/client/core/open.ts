/*
 * adonis-inertia-modal — framework-agnostic core
 *
 * Orchestrates the network side of opening/reloading a modal: issue the
 * controlled partial request and extract the modal payload. The HTTP client is
 * injected (Inertia's own in the app, a fake in tests).
 */

import {
  buildModalRequest,
  parseModalPayload,
  parsePage,
  type BuildModalRequestParams,
} from './request.ts'
import type { HttpMethod, ModalResponsePayload } from './types.ts'

export interface HttpResponseLike {
  data: unknown
  status?: number
  /** Response headers, lowercased keys (e.g. `x-inertia-location`). */
  headers?: Record<string, string>
  /** Whether the request followed a redirect to another page. */
  redirected?: boolean
  /** Final URL after redirects. */
  url?: string
}

export interface HttpClientLike {
  request(config: {
    url: string
    method: HttpMethod
    data: Record<string, unknown> | undefined
    params: Record<string, unknown> | undefined
    headers: Record<string, string>
    queryStringArrayFormat?: 'brackets' | 'indices'
    /** Aborted when the page the modal is being opened from is left. */
    signal?: AbortSignal
  }): Promise<HttpResponseLike>
}

/** The part of an Inertia page that is read here. */
interface ReceivedPage {
  component: string
  url: string
}

/**
 * Thrown when the modal request resolved to a navigation rather than a modal:
 * an Inertia version mismatch (409 + `X-Inertia-Location`, `hard` = full reload)
 * or a redirect such as an expired-session bounce to /login (`hard` = false, a
 * normal Inertia visit). The caller performs the navigation.
 */
export class ModalLocationError extends Error {
  constructor(
    public readonly location: string,
    public readonly hard: boolean,
    /** The page the redirect ended in, when it came whole. */
    private readonly page?: ReceivedPage
  ) {
    super(`adonis-inertia-modal: modal request resolved to a navigation → ${location}`)
    this.name = 'ModalLocationError'
  }

  /**
   * For the `onBeforeUpdate` of the visit to `location`: puts back the page that already
   * came, because the flash messages were in it and the visit gets one without them. It
   * writes on the page Inertia is about to show; if Inertia stopped taking that, this
   * would be an ordinary visit again.
   */
  restorePage = (next: ReceivedPage): void => {
    if (next.url === this.page?.url && next.component === this.page.component) {
      Object.assign(next, this.page)
    }
  }
}

/**
 * The page a redirect ended in. Not when it is of the component on screen, which the
 * server answers in part, nor of other assets.
 */
function receivedPage(data: unknown, params: BuildModalRequestParams): ReceivedPage | undefined {
  const page = parsePage(data)
  const isWhole =
    typeof page?.component === 'string' &&
    page.component !== params.currentComponent &&
    page.version === params.version
  return isWhole ? (page as ReceivedPage) : undefined
}

/**
 * Request a modal from the server and return its payload (`props.modal`).
 * Throws `ModalLocationError` when the response is a redirect / version mismatch
 * (so the caller can navigate), the client's own error when the request failed
 * (Inertia's carries `response.status`), or a generic Error when the answer simply
 * isn't a modal.
 */
export async function requestModal(
  client: HttpClientLike,
  params: BuildModalRequestParams,
  signal?: AbortSignal
): Promise<ModalResponsePayload> {
  let failure: unknown
  const response = await client
    .request({ ...buildModalRequest(params), signal })
    .catch((error: { response?: HttpResponseLike } | undefined) => {
      // Inertia's client rejects on any status >= 400, a version mismatch included.
      if (!error?.response) throw error
      failure = error
      return error.response
    })
  signal?.throwIfAborted()

  const payload = parseModalPayload(response.data)

  if (payload) {
    return payload
  }

  // Inertia version mismatch → 409 with X-Inertia-Location → full reload for fresh assets.
  const headers = response.headers ?? {}
  const location = headers['x-inertia-location'] ?? headers['X-Inertia-Location']
  if (location) {
    throw new ModalLocationError(location, true)
  }

  if (failure) {
    throw failure
  }

  // A followed redirect (e.g. an expired session bounced to /login) → visit there.
  if (response.redirected && response.url) {
    throw new ModalLocationError(response.url, false, receivedPage(response.data, params))
  }

  throw new Error(
    'adonis-inertia-modal: the response did not contain a modal payload. This usually means the ' +
      'server returned a redirect (e.g. an expired session) or the route does not return ' +
      'inertia.modal(...).'
  )
}

/**
 * Wait for something that cannot be cancelled, such as an `import()`, only while the
 * signal is not aborted. What it does after that is ignored, a failure included.
 */
export async function waitUnlessAborted(work: Promise<unknown>, signal: AbortSignal) {
  let abort!: () => void
  const aborted = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason)
  })
  signal.addEventListener('abort', abort)
  try {
    await Promise.race([work, aborted])
  } finally {
    // The signal lives as long as the page, through many openings.
    signal.removeEventListener('abort', abort)
  }
  signal.throwIfAborted()
}
