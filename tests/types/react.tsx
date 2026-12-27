/*
 * What 1.0 let an app write, checked by `npm run typecheck`: nothing here runs.
 */

import {
  Modal,
  ModalLink,
  putConfig,
  useModal,
  type CloseOptions,
  type ModalConfig,
  type ModalEntry,
  type ModalProps,
  type ModalStackContextValue,
  type UseModalReturn,
} from '../../src/client/react/index.ts'

// Helpers and mocks typed against 1.0.
export const plainClose: { close: () => void } = {} as UseModalReturn
export const stack: ModalStackContextValue = {
  stack: [],
  page: { component: '', url: '', props: {} },
  resolve: async () => () => null,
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
export const modal: Pick<UseModalReturn, 'close' | 'isOpen'> = { close: () => {}, isOpen: true }
export const config: ModalConfig['modal'] = {
  closeButton: true,
  closeExplicitly: false,
  closeOnClickOutside: true,
  maxWidth: 'lg',
  paddingClasses: '',
  panelClasses: '',
  position: 'center',
}

putConfig({ modal: { maxWidth: 'lg', closeButton: false } })
putConfig('modal.closeLabel', 'Fechar')

export function Page(props: ModalProps) {
  const { close } = useModal()!
  const later: () => void = close
  const forced: CloseOptions = { force: true }
  return (
    <>
      <Modal onClose={later}>{({ close: own }) => <button onClick={own}>Close</button>}</Modal>
      <Modal {...props} onBeforeClose={() => {}} aria-label="Name" closeLabel="Fechar">
        <button onClick={close}>Close</button>
        <button onClick={() => close(forced)}>Discard</button>
      </Modal>
      <ModalLink href="/users/1" onClose={() => {}}>
        Open
      </ModalLink>
      {/* @ts-expect-error force is a boolean */}
      <button onClick={() => close({ force: 'yes' })} />
      {/* @ts-expect-error the guard answers at once */}
      <Modal onBeforeClose={async () => false}>x</Modal>
    </>
  )
}
