/** The site under test, and one page for each thing the tests need of a page. */
export const NAME = 'adonis-inertia-modal'
export const BASE = `/${NAME}/`
export const SITE = `https://filipe.braida.com.br${BASE}`
export const REPO = `https://github.com/filipebraida/${NAME}`

/** The folders of `docs/`. */
export const GROUPS = ['start']
/** At least this much is there: a build that lost its pages would pass the other checks. */
export const AT_LEAST = { pages: 3, links: 25, markdownLinks: 6 }

/** Has React and Vue pairs, and at least four sections. */
export const WITH_PAIR = 'start/getting-started'
/** Has none. */
export const WITHOUT_PAIR = 'changelog'
/** The last line of the menu. */
export const LAST = { path: 'changelog', text: 'Changelog' }
/** Links to a file outside `docs/`. */
export const LINKS_OUTSIDE = { path: 'start/getting-started', file: 'README.md' }
/** Has a heading with code in it. */
export const CODE_HEADING = { path: 'start/getting-started', id: 'open-it-with-modallink' }
/** Text outside the pairs, which both frameworks need. */
export const SHARED = [['start/getting-started', "return inertia.modal('users/edit', { user }"]]
