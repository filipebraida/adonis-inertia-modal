/*
 * adonis-inertia-modal — React client
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type AriaAttributes,
  type ReactNode,
} from 'react'

import { dialogListeners, leaveDialog, openDialog } from '../core/dialog.ts'
import { resolvePresentation } from '../core/presentation.ts'
import { lockBodyScroll } from '../core/scroll_lock.ts'
import { useModalStack } from './context.ts'
import { ModalContainerContext } from './modal_container_context.ts'
import { useResolvedModal, type UseModalReturn } from './use_modal.ts'

/** Presentation overrides a modal page can declare on itself (the opener's config still wins). */
export interface ModalPresentationProps {
  closeButton?: boolean
  /** Accessible name of the close button. */
  closeLabel?: string
  closeExplicitly?: boolean
  closeOnClickOutside?: boolean
  slideover?: boolean
  maxWidth?: string
  position?: string
  paddingClasses?: string
  panelClasses?: string
}

/** What names and describes the <dialog> to assistive technology. */
type DialogLabels = Pick<AriaAttributes, 'aria-label' | 'aria-labelledby' | 'aria-describedby'>

export interface ModalProps extends ModalPresentationProps, DialogLabels {
  children: ReactNode | ((modal: UseModalReturn) => ReactNode)
  /** When set, this is a local (client-only) modal opened via href="#name". */
  name?: string
  /**
   * Asked before the modal closes, whatever way: return false to keep it open.
   * Close it later with `close({ force: true })`, which does not ask.
   */
  onBeforeClose?: () => boolean | void
  /** The modal closed. */
  onClose?: () => void
}

/**
 * Renders the modal using a native <dialog> element, which gives us focus
 * trapping, the top-layer/backdrop and Esc handling for free (see
 * core/dialog.ts). Body scroll is locked while any modal is open.
 */
function ModalShell({
  modal,
  children,
  onBeforeClose,
  onClose,
  labels,
  presentation,
}: {
  modal: UseModalReturn
  labels: DialogLabels
  presentation: ModalPresentationProps
} & Pick<ModalProps, 'children' | 'onBeforeClose' | 'onClose'>) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [panelEl, setPanelEl] = useState<HTMLDivElement | null>(null)
  // Callback ref: setState so consumers of useModalContainer() re-render once
  // the panel is in the DOM. A plain ref would leave them with the initial
  // null value forever. The panel (not the <dialog>) is the portal target so
  // popover contents land inside the panel's onClick={stopPropagation} guard:
  // otherwise a popover that unmounts synchronously (e.g. Base UI Select on
  // pointerdown) leaves the follow-up `click` bubbling straight to the dialog,
  // which reads it as a backdrop click and closes the modal.
  const setPanelNode = useCallback((node: HTMLDivElement | null) => {
    panelRef.current = node
    setPanelEl(node)
  }, [])
  const { remove, instance } = useModalStack()

  const callbacks = useRef({ onBeforeClose, onClose })
  callbacks.current = { onBeforeClose, onClose }
  useEffect(() => instance?.attach(modal.id, () => callbacks.current), [instance, modal.id])

  useEffect(() => {
    if (modal.isOpen && dialogRef.current) {
      openDialog(dialogRef.current)
    }
  }, [modal.isOpen])

  // When marked closing, play the leave transition, then remove the entry (fires
  // onAfterLeave).
  useEffect(() => {
    if (modal.isOpen) {
      return
    }
    return leaveDialog(dialogRef.current, panelRef.current, () => remove(modal.id))
  }, [modal.isOpen, modal.id, remove])

  // Lock body scroll while open; ref-counted so stacked modals restore the
  // original value only once the last one closes.
  useEffect(() => lockBodyScroll(), [])

  const view = resolvePresentation({ ...presentation }, modal.config)
  const { onPress, onRelease, ...listeners } = dialogListeners({
    closeExplicitly: view.closeExplicitly,
    closeOnClickOutside: view.closeOnClickOutside,
    isOpen: () => instance?.get(modal.id)?.isOpen === true,
    close: modal.close,
  })

  return (
    <dialog
      ref={dialogRef}
      className={view.dialogClass}
      data-modal-id={modal.id}
      data-modal-index={modal.index}
      {...labels}
      {...listeners}
      onMouseDownCapture={onPress}
      onMouseUpCapture={onRelease}
    >
      <div
        ref={setPanelNode}
        className={view.panelClass}
        // Closed, it is still seen while it leaves, but takes no click and no key. Not
        // on the <dialog>, which goes on keeping clicks from what is behind.
        inert={!modal.isOpen}
        onClick={(event) => event.stopPropagation()}
      >
        <ModalContainerContext.Provider value={panelEl}>
          {typeof children === 'function' ? children(modal) : children}
        </ModalContainerContext.Provider>
        {/* After the content, so that opening the modal focuses the content first. */}
        {view.showCloseButton && (
          <button
            type="button"
            className="im-close-button"
            aria-label={view.closeLabel}
            onClick={() => modal.close()}
          >
            &times;
          </button>
        )}
      </div>
    </dialog>
  )
}

/**
 * Wraps a page's content so it renders as a modal. Without `name`, it reads the
 * current server modal from context. With `name`, it is a local modal that shows
 * when opened via a `#name` link / visitModal('#name').
 */
export function Modal({
  children,
  name,
  onBeforeClose,
  onClose,
  closeButton,
  closeLabel,
  closeExplicitly,
  closeOnClickOutside,
  slideover,
  maxWidth,
  position,
  paddingClasses,
  panelClasses,
  ...labels
}: ModalProps) {
  const modal = useResolvedModal(name)

  if (!modal) {
    return null
  }

  const presentation: ModalPresentationProps = {
    closeButton,
    closeLabel,
    closeExplicitly,
    closeOnClickOutside,
    slideover,
    maxWidth,
    position,
    paddingClasses,
    panelClasses,
  }

  return (
    <ModalShell
      // A local modal opened again while it leaves is another one: it gets its own <dialog>.
      key={modal.id}
      modal={modal}
      onBeforeClose={onBeforeClose}
      onClose={onClose}
      labels={{
        'aria-label': labels['aria-label'],
        'aria-labelledby': labels['aria-labelledby'],
        'aria-describedby': labels['aria-describedby'],
      }}
      presentation={presentation}
    >
      {children}
    </ModalShell>
  )
}
