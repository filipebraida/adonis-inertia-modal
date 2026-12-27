import { createInertiaApp, router, usePage } from '@inertiajs/vue3'
import { createApp, defineComponent, h, ref, type Component } from 'vue'

import {
  modal,
  Modal,
  ModalLink,
  ModalRoot,
  useModal,
  useModalStack,
} from '../../../src/client/vue/index.ts'
import { expose, isExplicit, isGuarded, isLong, log, longText, say } from './setup.ts'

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
  return () => [
    h('h1', 'Items'),
    h('p', { id: 'saved' }, String(page.props.saved)),
    h(
      ModalLink,
      { href: '/items/edit', onClose: say('opener'), onAfterLeave: say('left') },
      () => 'Edit'
    ),
    h(ModalLink, { href: '/items/edit', history: true }, () => 'Edit with history'),
    h(ModalLink, { href: '/items/edit', data: { month: 5 } }, () => 'With data'),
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

const Note = defineComponent(() => {
  const send = (name: string) => router.put('/items', { name, to: '/items/edit' })
  return () =>
    h(Modal, { 'aria-label': 'Note' }, () => [
      button('Refuse', () => send('x')),
      button('Accept', () => send('Grace')),
    ])
})

const pages: Record<string, Component> = {
  items: Items,
  other: defineComponent(() => () => [h('h1', 'Other'), h(ModalRoot)]),
  edit: Edit,
  note: Note,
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
