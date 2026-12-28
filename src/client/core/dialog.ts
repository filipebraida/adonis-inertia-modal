/*
 * adonis-inertia-modal — framework-agnostic core
 *
 * What React and Vue do alike with the native <dialog>.
 */

import { leaveDurationMs } from './transition.ts'

/** Open the dialog, with its way in. */
export function openDialog(dialog: HTMLDialogElement): void {
  if (!dialog.open) forgetStyle(dialog)
  showDialog(dialog)
}

/**
 * `@starting-style` is only for what had no style yet, and the content, mounted before
 * the dialog opens, may have made the browser work it out: by measuring itself or, in
 * Chromium and WebKit, by reading a form with a <textarea>. Not hidden in the CSS until it opens,
 * because then the content would measure nothing.
 */
function forgetStyle(dialog: HTMLDialogElement): void {
  const { style } = dialog
  const display = style.getPropertyValue('display')
  const priority = style.getPropertyPriority('display')
  style.setProperty('display', 'none', 'important')
  void getComputedStyle(dialog).display // makes the browser apply it now
  style.setProperty('display', display, priority) // an empty value removes it
}

/** Show the dialog and make sure focus is inside it. */
function showDialog(dialog: HTMLDialogElement): void {
  if (dialog.open) {
    return
  }
  if (typeof dialog.showModal !== 'function') {
    dialog.open = true // jsdom/happy-dom fallback
    return
  }
  dialog.showModal()
  // Ensure focus lands inside the dialog (some browsers keep it on the trigger).
  if (!dialog.contains(document.activeElement)) {
    dialog
      .querySelector<HTMLElement>('[autofocus], button, [href], input, select, textarea')
      ?.focus()
  }
  // A long text whose first control is at its end must not open scrolled down to it.
  if (!dialog.querySelector('[autofocus]')) {
    const toTop = () => (dialog.scrollTop = 0)
    toTop()
    // Firefox scrolls to the focus only before the next frame, and WebKit during it.
    requestAnimationFrame(() => {
      toTop()
      requestAnimationFrame(toTop)
    })
  }
}

/**
 * Play the leave transition (if any), close the dialog (top-layer/focus unwind)
 * and call `done`. Synchronous when there is no transition. Returns a cancel.
 */
export function leaveDialog(
  dialog: HTMLDialogElement | null,
  panel: HTMLElement | null,
  done: () => void
): () => void {
  const finish = () => {
    if (dialog?.open) {
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.open = false
    }
    done()
  }
  // Marked first: the way out may have a duration of its own.
  if (dialog?.open) dialog.setAttribute('data-leaving', '')
  const ms = dialog?.open ? leaveDurationMs(dialog, panel) : 0
  if (ms <= 0) {
    finish()
    return () => {}
  }
  // A <dialog> of the app, open in the panel, does not become inert along with it.
  // Those of other modals have their own closing.
  const inner = panel?.querySelectorAll<HTMLElement>('dialog:not([data-modal-id])') ?? []
  for (const element of inner) element.inert = true
  // The panel is inert by now, but the browser only takes the focus out of it before
  // the next frame: until then an Enter would still submit the form it is in.
  const focused = document.activeElement
  if (panel?.contains(focused)) (focused as HTMLElement).blur()
  const timer = setTimeout(finish, ms + 20)
  return () => clearTimeout(timer)
}

/** The part of a DOM event (or React's synthetic one) the handlers read. */
interface DialogEvent {
  target: unknown
  currentTarget: unknown
  cancelable: boolean
  preventDefault(): void
}

/** Dialogs whose last mouse press began or ended on their content. */
const touchedInside = new WeakSet<object>()

/**
 * The listeners of a modal <dialog>. The browser is what decides that Esc (or
 * Android's back) is for the dialog: `cancel` only fires when nothing open
 * inside it — a select, a popover, another dialog — took the key first.
 */
export function dialogListeners(modal: {
  closeExplicitly: boolean
  closeOnClickOutside: boolean
  isOpen: () => boolean
  close: () => void
}) {
  // `cancel` bubbles from a file input inside, and so do clicks.
  const isOwn = (event: DialogEvent) => event.target === event.currentTarget
  const dismiss = () => {
    if (!modal.closeExplicitly) modal.close()
  }

  return {
    onCancel(event: DialogEvent) {
      // When it cannot be prevented the dialog closes next: `onClose` handles it.
      if (!isOwn(event) || !event.cancelable) return
      event.preventDefault()
      dismiss()
    },
    // The browser closed the dialog by itself: it only lets a page refuse Esc so
    // many times in a row. Without this the stack would hold a modal nobody sees.
    onClose(event: DialogEvent) {
      if (!isOwn(event) || !modal.isOpen()) return
      dismiss()
      // Not `openDialog`: it never left, so it has no way in to play.
      if (modal.isOpen()) showDialog(event.currentTarget as HTMLDialogElement)
    },
    /** For the capture phase: the content may stop the event. */
    onPress(event: DialogEvent) {
      if (isOwn(event)) touchedInside.delete(event.currentTarget as object)
      else touchedInside.add(event.currentTarget as object)
    },
    onRelease(event: DialogEvent) {
      if (!isOwn(event)) touchedInside.add(event.currentTarget as object)
    },
    // Clicking the backdrop lands on the <dialog> element itself. So does a drag across
    // the edge of the panel, such as selecting text, which is not a click outside. A
    // click with no press before it (`detail` is 0) was sent by code.
    onClick(event: DialogEvent & { detail: number }) {
      if (!isOwn(event)) return
      if (event.detail > 0 && touchedInside.has(event.currentTarget as object)) return
      if (modal.closeOnClickOutside) dismiss()
    },
  }
}
