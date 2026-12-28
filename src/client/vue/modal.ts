/*
 * adonis-inertia-modal — Vue client
 */

import {
  defineComponent,
  getCurrentInstance,
  h,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  shallowRef,
  watch,
  type PropType,
} from 'vue'

import { dialogListeners, leaveDialog, openDialog } from '../core/dialog.ts'
import { resolvePresentation } from '../core/presentation.ts'
import { lockBodyScroll } from '../core/scroll_lock.ts'
import { useModalStack } from './context.ts'
import { modalContainerKey } from './modal_container_context.ts'
import { useResolvedModal } from './use_modal.ts'

/**
 * Renders the modal using a native <dialog> element, which gives us focus
 * trapping, the top-layer/backdrop and Esc handling for free (see
 * core/dialog.ts). Body scroll is locked while any modal is open.
 *
 * The default slot is a scoped slot receiving the modal instance:
 * `<Modal v-slot="{ props, close }">…</Modal>`.
 *
 * `aria-label`, `aria-labelledby` and `aria-describedby` go to the <dialog>.
 */
export const Modal = defineComponent({
  name: 'Modal',
  // Don't leak stray page props (passed through by the modal page component)
  // onto the <dialog> element as attributes.
  inheritAttrs: false,
  props: {
    /** When set, this is a local (client-only) modal opened via href="#name". */
    name: { type: String, required: false },
    // Presentation overrides the modal page can declare on itself; the opener's
    // per-modal config (ModalLink `config`) still wins. Default undefined so an
    // unset prop falls through to the opener config / global config.
    closeButton: { type: Boolean, default: undefined },
    /** Accessible name of the close button. */
    closeLabel: { type: String, default: undefined },
    closeExplicitly: { type: Boolean, default: undefined },
    closeOnClickOutside: { type: Boolean, default: undefined },
    slideover: { type: Boolean, default: undefined },
    maxWidth: { type: String, default: undefined },
    position: { type: String, default: undefined },
    paddingClasses: { type: String, default: undefined },
    panelClasses: { type: String, default: undefined },
    /**
     * `@before-close`: asked before the modal closes, whatever way; return false to
     * keep it open. Close it later with `close({ force: true })`, which does not ask.
     * A prop because `emit` would drop what the listener returns.
     */
    onBeforeClose: { type: Function as PropType<() => boolean | void>, default: undefined },
  },
  emits: ['close'],
  setup(props, { slots, emit, attrs }) {
    const modal = useResolvedModal(props.name)
    const { instance, remove } = useModalStack()
    const component = getCurrentInstance()!
    const dialog = ref<HTMLDialogElement | null>(null)
    // The panel element, exposed to descendants via useModalContainer() so
    // popovers can portal inside the top-layer. See modal_container_context.ts.
    const panel = shallowRef<HTMLElement | null>(null)
    provide(modalContainerKey, panel)

    let unlockScroll: (() => void) | null = null
    let cancelLeave: (() => void) | null = null
    const releaseScroll = () => {
      unlockScroll?.()
      unlockScroll = null
    }

    // The page a deep-linked modal closes to may unmount this first, and `emit`
    // does nothing from then on.
    const notifyClose = () => {
      if (!component.isUnmounted) {
        emit('close')
        return
      }
      const listeners = component.vnode.props?.onClose as (() => void) | (() => void)[] | undefined
      for (const listener of [listeners ?? []].flat()) listener()
    }

    watch(
      () => modal.value?.id,
      (id, _previous, onCleanup) => {
        if (!id) return
        const detach = instance?.attach(id, () => ({
          onBeforeClose: props.onBeforeClose,
          onClose: notifyClose,
        }))
        if (detach) onCleanup(detach)
      },
      { immediate: true }
    )

    // Scroll is locked from here and not from onMounted: a local <Modal> is
    // mounted with its page, long before it opens.
    const open = () => {
      if (!dialog.value) return
      unlockScroll ??= lockBodyScroll()
      openDialog(dialog.value)
    }

    // When marked closing, play the leave transition, then remove the entry
    // (fires onAfterLeave).
    const leave = (id: string) => {
      cancelLeave = leaveDialog(dialog.value, panel.value, () => {
        releaseScroll()
        remove(id)
      })
    }

    const show = (isOpen: boolean) => {
      if (isOpen) open()
      else if (modal.value) leave(modal.value.id)
    }
    watch(
      [() => modal.value?.id, () => modal.value?.isOpen ?? false],
      ([, isOpen]) => show(isOpen),
      {
        flush: 'post',
      }
    )
    // Drives the initial state — NOT an immediate watcher, which would run during
    // setup, before the dialog ref is attached.
    onMounted(() => show(modal.value?.isOpen ?? false))

    onBeforeUnmount(() => {
      releaseScroll()
      cancelLeave?.()
    })

    return () => {
      const m = modal.value
      if (!m) return null

      const { name, onBeforeClose, ...presentation } = props
      const view = resolvePresentation(presentation, m.config)
      const { onPress, onRelease, ...listeners } = dialogListeners({
        closeExplicitly: view.closeExplicitly,
        closeOnClickOutside: view.closeOnClickOutside,
        isOpen: () => instance?.get(m.id)?.isOpen === true,
        close: m.close,
      })

      return h(
        'dialog',
        {
          // A local modal opened again while it leaves is another one, with its own <dialog>.
          'key': m.id,
          'ref': dialog,
          'class': view.dialogClass,
          'data-modal-id': m.id,
          'data-modal-index': m.index,
          'aria-label': attrs['aria-label'] as string | undefined,
          'aria-labelledby': attrs['aria-labelledby'] as string | undefined,
          'aria-describedby': attrs['aria-describedby'] as string | undefined,
          ...listeners,
          'onMousedownCapture': onPress,
          'onMouseupCapture': onRelease,
        },
        [
          h(
            'div',
            {
              ref: panel,
              class: view.panelClass,
              // Closed, it is still seen while it leaves, but takes no click and no key. Not
              // on the <dialog>, which goes on keeping clicks from what is behind.
              inert: !m.isOpen,
              onClick: (event: MouseEvent) => event.stopPropagation(),
            },
            [
              slots.default?.(m),
              // After the content, so that opening the modal focuses the content first.
              view.showCloseButton
                ? h(
                    'button',
                    {
                      'type': 'button',
                      'class': 'im-close-button',
                      'aria-label': view.closeLabel,
                      'onClick': () => m.close(),
                    },
                    '×'
                  )
                : null,
            ]
          ),
        ]
      )
    }
  },
})
