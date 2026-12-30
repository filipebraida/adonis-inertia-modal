/*
 * adonis-inertia-modal — React client
 */

import { useEffect, useState, type ComponentType } from 'react'

import { ModalIndexContext, useModalStack } from './context.ts'

/**
 * Resolves the component for one stack entry (by name) and renders it, exposing
 * its index so useModal() can find the entry. The resolved component is expected
 * to wrap its content in <Modal>.
 */
export function ModalRenderer({ index }: { index: number }) {
  const { stack, resolve, remove } = useModalStack()
  const entry = stack[index]
  const [Component, setComponent] = useState<ComponentType | null>(null)

  useEffect(() => {
    let active = true
    resolve(entry.component).then(
      (component) => {
        if (active) setComponent(() => component)
      },
      // Only a modal that came with the page: visit() has loaded the others.
      (error) => {
        if (!active) return
        console.error('[adonis-inertia-modal] Failed to open modal:', error)
        remove(entry.id)
      }
    )
    return () => {
      active = false
    }
  }, [entry.id, entry.component, resolve, remove])

  if (!Component) {
    return null
  }

  return (
    <ModalIndexContext.Provider value={index}>
      <Component {...entry.props} />
    </ModalIndexContext.Provider>
  )
}
