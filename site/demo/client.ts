import { reactive } from 'vue'

import type { ModalPluginOptions } from 'adonis-inertia-modal/vue'

export interface User {
  id: number
  name: string
  role: string
}

interface PageProps extends Record<string, unknown> {
  users: User[]
  errors: Record<string, string>
}

export const USERS: User[] = [
  { id: 1, name: 'Lena Fischer', role: 'Designer' },
  { id: 2, name: 'Marco Silva', role: 'Engineer' },
  { id: 3, name: 'Aiko Tanaka', role: 'Support' },
]

/** What the server would do, in memory: a page with three people, and a modal to edit each. */
export function createDemo() {
  const page = reactive({
    component: 'users/index',
    url: '/users',
    version: '1',
    props: { users: USERS, errors: {} } as PageProps,
  })
  let opened = 0

  const httpClient: NonNullable<ModalPluginOptions['httpClient']> = {
    async request({ url }) {
      const id = Number(/^\/users\/(\d+)\/edit$/.exec(url)?.[1])
      const user = page.props.users.find((it) => it.id === id)
      if (!user) return { status: 404, headers: {}, data: {} }
      page.props = { ...page.props, errors: {} }
      const modal = {
        component: 'users/edit',
        props: { user: { ...user } },
        key: `demo-${++opened}`,
        baseUrl: '/users',
        redirectUrl: '/users',
      }
      return { status: 200, headers: {}, data: { ...page, props: { modal } } }
    },
  }

  /** The form's request: a new page comes back, with the change or with the error. */
  const save = (id: number, typed: string): boolean => {
    const name = typed.trim()
    const users = page.props.users.map((it) => (it.id === id && name ? { ...it, name } : it))
    page.props = { users, errors: name ? {} : { name: 'Enter a name.' } }
    return name !== ''
  }

  return { page, httpClient, save }
}
