import { createInertiaApp, Form, InfiniteScroll, router, useForm, usePage } from '@inertiajs/vue3'
import { createApp, defineComponent, h, onMounted, ref, Teleport, type Component } from 'vue'

import {
  modal,
  Modal,
  ModalLink,
  ModalRoot,
  useModal,
  useModalContainer,
  useModalStack,
} from '../../../src/client/vue/index.ts'
import { expose, isExplicit, isGuarded, isLong, log, longText, prepare, say } from './setup.ts'

const button = (text: string, onClick: (event: MouseEvent) => void) =>
  h('button', { onClick }, text)

const Wrapped = defineComponent({
  props: { href: String },
  setup:
    (props, { slots }) =>
    () =>
      h('span', h('a', { href: props.href }, slots.default?.())),
})

const Items = defineComponent(() => {
  const page = usePage<{ saved: number }>()
  Object.assign(window, { closeAll: useModalStack().closeAll })
  return () => [
    h('h1', 'Items'),
    h('p', { id: 'saved' }, String(page.props.saved)),
    h('input', { 'aria-label': 'Search' }),
    h(
      ModalLink,
      { href: '/items/edit', onClose: say('opener'), onAfterLeave: say('left') },
      () => 'Edit'
    ),
    h(ModalLink, { href: '/items/edit', history: true }, () => 'Edit with history'),
    h(ModalLink, { href: '/items/edit', data: { month: 5 } }, () => 'With data'),
    h(ModalLink, { href: '/items/edit', headers: { 'X-Draft': 'Grace' } }, () => 'With headers'),
    h(ModalLink, { href: '/items/edit', data: {}, headers: {} }, () => 'With nothing'),
    h(
      ModalLink,
      { href: '/other', navigate: true, data: { month: 5 }, headers: { 'X-Draft': 'Grace' } },
      () => 'Full page'
    ),
    h(ModalLink, { href: '/items/edit', as: Wrapped as any }, () => 'Wrapped'),
    h(ModalLink, { href: '/drafts', method: 'post', data: { name: 'Draft' } }, () => 'New'),
    h(
      ModalLink,
      {
        href: '/items/refused',
        onError: (error: any) => void log.push(`refused ${error.response.status}`),
      },
      () => 'Refused'
    ),
    h(
      ModalLink,
      { href: '/items/task', onClose: say('opener'), onAfterLeave: say('left') },
      () => 'Task'
    ),
    h(ModalLink, { href: '/items/message' }, () => 'Message'),
    h(ModalLink, { href: '/items/message', config: { slideover: true } }, () => 'Message aside'),
    h(ModalLink, { href: '/items/private' }, () => 'Private'),
    h(ModalLink, { href: '/items/private?to=/items?page=2' }, () => 'Private filter'),
    h(ModalLink, { href: '#local', onAfterLeave: say('left') }, () => 'Local'),
    h(Modal, { 'name': 'local', 'aria-label': 'Local' }, () => button('Act', say('act local'))),
    h(ModalRoot),
  ]
})

const Edit = defineComponent({
  props: { name: { type: String, required: true } },
  setup(props) {
    const current = useModal()
    const close = current.value!.close
    const { closeAll } = useModalStack()
    const page = usePage()
    const value = ref(props.name)
    const asking = ref(false)

    const save = (to: string) =>
      router.put('/items', { name: value.value, to }, { onSuccess: () => close({ force: true }) })

    return () =>
      h(
        Modal,
        {
          'aria-labelledby': 'title',
          'closeLabel': 'Dismiss',
          'closeExplicitly': isExplicit,
          'onBeforeClose': () => {
            log.push('before')
            if (!isGuarded || value.value === props.name) return true
            asking.value = true
            return false
          },
          'onClose': say('closed'),
        },
        () => [
          h('h2', { id: 'title' }, 'Edit item'),
          isLong ? h('p', longText) : null,
          h('input', {
            'aria-label': 'Name',
            'value': value.value,
            'onInput': (event: Event) => (value.value = (event.target as HTMLInputElement).value),
          }),
          page.props.errors.name ? h('p', { role: 'alert' }, page.props.errors.name) : null,
          button('Save', () => save('/items')),
          h('button', { onClick: close }, 'Cancel'),
          button('Close all', closeAll),
          h(ModalLink, { href: '/items/edit' }, () => 'Another'),
          h(ModalLink, { href: '/items/note' }, () => 'Note'),
          h('p', { onMousedown: (event: Event) => event.stopPropagation() }, 'Handle'),
          h('button', { popovertarget: 'tips' }, 'Tips'),
          h('div', { id: 'tips', popover: 'auto' }, 'Some tips'),
          asking.value
            ? h('p', [
                button('Stay', () => (asking.value = false)),
                button('Discard', () => close({ force: true })),
              ])
            : null,
        ]
      )
  },
})

const RecordForm = defineComponent({
  props: {
    id: { type: Number, required: true },
    name: { type: String, required: true },
    saved: { type: Number, required: true },
  },
  setup(props) {
    const close = useModal().value!.close
    const form = useForm({ name: props.name })
    const save = () =>
      form.put(`/items/${props.id}`, {
        onSuccess: say(`success ${props.id}`),
        onError: say(`error ${props.id}`),
      })
    return () =>
      h(Modal, { 'aria-label': `Record ${props.id}`, 'onClose': say(`closed ${props.id}`) }, () => [
        h('p', `${props.name}, saved ${props.saved}`),
        h('input', {
          'aria-label': 'Name',
          'value': form.name,
          'onInput': (event: Event) => (form.name = (event.target as HTMLInputElement).value),
        }),
        form.errors.name ? h('p', { role: 'alert' }, form.errors.name) : null,
        button('Save', save),
        h('button', { onClick: close }, 'Cancel'),
        h(
          ModalLink,
          { href: '/items/2/edit', onSuccess: say('opened'), onClose: say('opener') },
          () => 'Second'
        ),
      ])
  },
})

const Note = defineComponent(() => {
  const send = (name: string) => router.put('/items', { name, to: '/items/edit' })
  return () =>
    h(Modal, { 'aria-label': 'Note' }, () => [
      button('Refuse', () => send('x')),
      button('Accept', () => send('Grace')),
    ])
})

/** In a popover's place: rendered elsewhere, and put in the modal by a teleport. */
const Portalled = defineComponent(() => {
  const container = useModalContainer()
  return () =>
    container.value
      ? h(Teleport, { to: container.value }, [button('Portalled', say('act portal'))])
      : null
})

/** Like the forms of an app: it refuses a second submit only while the first is on its way. */
const Task = defineComponent(() => {
  const { close, index } = useModal().value!
  Object.assign(window, { closeTask: close })
  const form = useForm({ name: 'Grace', to: '/items' })
  const submit = (event: Event) => {
    event.preventDefault()
    if (!form.processing) form.put('/items', { onSuccess: () => close({ force: true }) })
  }
  return () =>
    h(
      Modal,
      {
        'aria-label': 'Task',
        'onBeforeClose': () => {
          log.push('before')
          return !isGuarded
        },
        'onClose': say('closed'),
      },
      () => [
        h('form', { onSubmit: submit }, [
          h('input', {
            'aria-label': 'Name',
            'value': form.name,
            'onInput': (event: Event) => (form.name = (event.target as HTMLInputElement).value),
          }),
          h('button', 'Save'),
        ]),
        button('Act', say(`act ${index}`)),
        h('button', { onClick: close }, 'Cancel'),
        h(ModalLink, { href: '/items/task' }, () => 'Another'),
        h(Portalled),
        button('Ask', () => document.querySelector<HTMLDialogElement>('#ask')!.showModal()),
        h('dialog', { id: 'ask' }, button('Sure', say('act asked'))),
      ]
    )
})

/** A component of its own: inside the modal, it is mounted before the modal opens. */
const Lines = defineComponent(() => {
  const field = ref<HTMLTextAreaElement>()
  onMounted(() => {
    prepare(field.value!)
  })
  return () =>
    h('textarea', {
      'ref': field,
      'name': 'name',
      'aria-label': 'Name',
      'rows': 1,
      'value': 'line\n'.repeat(9),
    })
})

/** Inertia's `<Form>` reads its fields when it is mounted, before the modal opens too. */
const Message = defineComponent(
  () => () =>
    h(Modal, { 'aria-label': 'Message', 'closeExplicitly': isExplicit }, () =>
      h(Form, { action: '/items', method: 'put' }, () => h(Lines))
    )
)

const Login = defineComponent(() => {
  const page = usePage<{ notice?: string }>()
  return () => [
    h('h1', 'Login'),
    h('p', { id: 'notice' }, `${page.props.notice}, ${page.flash.notice}`),
    h(ModalRoot),
  ]
})

const Feed = defineComponent({
  props: { rows: { type: Array<string>, required: true } },
  setup: (props) => () => [
    h('h1', 'Feed'),
    h(InfiniteScroll, { data: 'rows' }, () => props.rows.map((row) => h('p', { key: row }, row))),
    h(ModalLink, { href: '/items/edit' }, () => 'Edit'),
    h(ModalRoot),
  ],
})

const pages: Record<string, Component> = {
  items: Items,
  other: defineComponent(() => () => [h('h1', 'Other'), h(ModalRoot)]),
  login: Login,
  feed: Feed,
  edit: Edit,
  note: Note,
  message: Message,
  task: Task,
  record: RecordForm,
}

createInertiaApp({
  resolve: (name: string) => pages[name] as any,
  setup({ el, App, props, plugin }: any) {
    expose(router)
    createApp({ render: () => h(App, props) })
      .use(plugin)
      .use(modal, { resolveComponent: async (name: string) => pages[name] })
      .mount(el)
  },
})
