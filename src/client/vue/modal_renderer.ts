/*
 * adonis-inertia-modal — Vue client
 */

import { defineComponent, h, provide, shallowRef, watch, type Component } from 'vue'

import { modalEntryIdKey, modalIndexKey, useModalStack } from './context.ts'

/**
 * Resolves the component for one stack entry (by name) and renders it, providing
 * its index so useModal() can find the entry. The resolved component is expected
 * to wrap its content in <Modal>.
 */
export const ModalRenderer = defineComponent({
  name: 'ModalRenderer',
  props: {
    index: { type: Number, required: true },
  },
  setup(props) {
    const ctx = useModalStack()
    const component = shallowRef<Component | null>(null)

    provide(modalIndexKey, props.index)
    const id = ctx.stack.value[props.index]?.id
    if (id) provide(modalEntryIdKey, id)

    watch(
      () => ctx.stack.value[props.index]?.component,
      (name) => {
        if (!name) return
        ctx.resolve(name).then(
          (resolved) => {
            // Ignore a stale resolution if the entry's component changed while the
            // resolver was in flight (e.g. the slot at this index was replaced).
            if (ctx.stack.value[props.index]?.component === name) component.value = resolved
          },
          // Only a modal that came with the page: visit() has loaded the others.
          (error) => {
            if (!id || !ctx.stack.value.some((entry) => entry.id === id)) return
            console.error('[adonis-inertia-modal] Failed to open modal:', error)
            ctx.remove(id)
          }
        )
      },
      { immediate: true }
    )

    return () => {
      const entry = ctx.stack.value[props.index]
      if (!component.value || !entry) return null
      return h(component.value, { ...entry.props })
    }
  },
})
