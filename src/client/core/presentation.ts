/*
 * adonis-inertia-modal — framework-agnostic core
 *
 * Resolve the panel's CSS classes from the per-modal config (set via ModalLink)
 * falling back to the global config (putConfig) for the modal/slideover type.
 * `maxWidth` is a token (sm/md/lg/.../full) mapped to an `im-max-w-<token>` class
 * defined in styles.css; `paddingClasses`/`panelClasses` are appended verbatim so
 * users can add their own (Tailwind or otherwise).
 */

import { getConfigByType } from './config.ts'
import type { ModalOptions } from './types.ts'

/**
 * Effective presentation = the `<Modal>` component's props overlaid by the
 * opener's per-modal config (ModalLink `config` / visit `config` wins, since
 * it's the most specific intent for this open). Undefined component props are
 * dropped so they fall through to the opener config / global config.
 */
export function mergePresentation(
  componentProps: Record<string, unknown>,
  entryConfig: ModalOptions
): ModalOptions {
  const defined: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(componentProps)) {
    if (value !== undefined) {
      defined[key] = value
    }
  }
  return { ...defined, ...entryConfig }
}

/** A setting of this modal, or the global default (`putConfig`) for its type. */
function settingOf(config: ModalOptions, isSlideover: boolean, key: string): unknown {
  return config[key] ?? getConfigByType(isSlideover, key)
}

export function resolvePanelClasses(config: ModalOptions, isSlideover: boolean): string {
  const pick = (key: string): string => {
    const value = settingOf(config, isSlideover, key)
    return typeof value === 'string' ? value : ''
  }

  const maxWidth = pick('maxWidth')

  return [
    'im-panel',
    maxWidth ? `im-max-w-${maxWidth}` : '',
    pick('paddingClasses'),
    pick('panelClasses'),
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * Everything the <dialog> needs to render: the opener's config, over the
 * `<Modal>` props, over the global config.
 */
export function resolvePresentation(
  componentProps: Record<string, unknown>,
  entryConfig: ModalOptions
) {
  const config = mergePresentation(componentProps, entryConfig)
  const isSlideover = config.slideover === true
  const setting = (key: string) => settingOf(config, isSlideover, key)
  const position = setting('position')

  return {
    dialogClass: [
      'im-dialog',
      isSlideover ? 'im-slideover' : 'im-modal',
      typeof position === 'string' && position ? `im-position-${position}` : '',
    ]
      .filter(Boolean)
      .join(' '),
    panelClass: resolvePanelClasses(config, isSlideover),
    showCloseButton: setting('closeButton') !== false,
    closeLabel: String(setting('closeLabel')),
    closeExplicitly: setting('closeExplicitly') === true,
    closeOnClickOutside: setting('closeOnClickOutside') !== false,
  }
}
