/*
 * What 1.0 let an app write, checked by `npm run typecheck`: nothing here runs.
 */

import { h, ref, shallowRef } from 'vue'

import {
  Modal,
  putConfig,
  useModal,
  type ModalContext,
  type ModalEntry,
  type UseModalReturn,
} from '../../src/client/vue/index.ts'

// Helpers and mocks typed against 1.0.
export const plainClose: { close: () => void } = {} as UseModalReturn
export const context: ModalContext = {
  stack: ref([]),
  page: shallowRef({ component: '', url: '', props: {} }),
  resolve: async () => ({}),
  visit: async () => ({}) as ModalEntry,
  visitModal: async () => ({}) as ModalEntry,
  close: (_id: string) => {},
  closeAll: () => {},
  remove: () => {},
  reload: async () => {},
  prefetch: async () => {},
  navigate: () => {},
  prefetchNavigate: () => {},
  syncPage: () => {},
}

putConfig({ slideover: { position: 'left' } })

const modal = useModal()
h('button', { onClick: modal.value!.close }, 'Close')
h(Modal, { 'onClose': () => {}, 'onBeforeClose': () => false, 'aria-label': 'Name' })
h(Modal, { closeLabel: 'Fechar' }, () => [])
modal.value!.close({ force: true })
// @ts-expect-error force is a boolean
modal.value!.close({ force: 'yes' })
