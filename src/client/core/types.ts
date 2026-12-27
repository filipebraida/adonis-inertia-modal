/*
 * adonis-inertia-modal — framework-agnostic core
 */

import type { EventEmitter } from './event_emitter.ts'

/**
 * The modal envelope as delivered by the server in `page.props.modal`
 * (mirrors the server-side ModalPayload).
 */
export interface ModalResponsePayload {
  component: string
  props: Record<string, unknown>
  baseUrl?: string
  redirectUrl?: string
  key?: string
}

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete'

/**
 * Per-modal presentation overrides (subset of ModalTypeConfig + slideover flag).
 */
export type ModalOptions = Record<string, unknown> & { slideover?: boolean }

/**
 * An entry in the modal stack. Framework-agnostic: holds the component *name*;
 * the framework layer (React/Vue) resolves it to an actual component.
 */
export interface ModalEntry {
  id: string
  name?: string
  component: string
  props: Record<string, unknown>
  /** The URL this modal was requested from (used to reload its props). */
  url?: string
  baseUrl?: string
  redirectUrl?: string
  config: ModalOptions
  /** A local (client-only) modal whose content is defined inline via <Modal name>. */
  local: boolean
  isOpen: boolean
  index: number
  onTopOfStack: boolean
  emitter: EventEmitter
  onClose?: () => void
  onAfterLeave?: () => void
  /** Set on a deep-linked modal, which closes by leaving its address. */
  leave?: (hooks: LeaveHooks) => void
}

/** Tell the stack whether the visit that closes a deep-linked modal is on its way. */
export interface LeaveHooks {
  onStart: () => void
  onFinish: () => void
}

export interface CloseOptions {
  /** Close without asking `onBeforeClose`: the exit was already agreed to. */
  force?: boolean
}

/** What the <Modal> on screen has to say about its own closing. */
export interface ModalHandlers {
  onBeforeClose?: () => boolean | void
  onClose?: () => void
}

export interface PushOptions {
  name?: string
  url?: string
  local?: boolean
  config?: ModalOptions
  onClose?: () => void
  onAfterLeave?: () => void
  leave?: (hooks: LeaveHooks) => void
}
