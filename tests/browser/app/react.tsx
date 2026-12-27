import { createInertiaApp, router, useForm, usePage } from '@inertiajs/react'
import { useState, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'

import {
  Modal,
  ModalLink,
  ModalRoot,
  ModalStackProvider,
  useModal,
  useModalStack,
} from '../../../src/client/react/index.ts'
import { expose, isExplicit, isGuarded, isLong, log, longText, say } from './setup.ts'

function Wrapped({ href, children, ...rest }: any) {
  return (
    <span {...rest}>
      <a href={href}>{children}</a>
    </span>
  )
}

function Items() {
  const page = usePage<{ saved: number }>()
  return (
    <>
      <h1>Items</h1>
      <p id="saved">{page.props.saved}</p>
      <ModalLink href="/items/edit" onClose={say('opener')} onAfterLeave={say('left')}>
        Edit
      </ModalLink>
      <ModalLink href="/items/edit" history>
        Edit with history
      </ModalLink>
      <ModalLink href="/items/edit" data={{ month: 5 }}>
        With data
      </ModalLink>
      <ModalLink href="/items/edit" headers={{ 'X-Draft': 'Grace' }}>
        With headers
      </ModalLink>
      <ModalLink href="/items/edit" data={{}} headers={{}}>
        With nothing
      </ModalLink>
      <ModalLink href="/other" navigate data={{ month: 5 }} headers={{ 'X-Draft': 'Grace' }}>
        Full page
      </ModalLink>
      <ModalLink href="/items/edit" as={Wrapped}>
        Wrapped
      </ModalLink>
      <ModalLink href="/drafts" method="post" data={{ name: 'Draft' }}>
        New
      </ModalLink>
      <ModalLink
        href="/items/refused"
        onError={(error) => log.push(`refused ${(error as any).response.status}`)}
      >
        Refused
      </ModalLink>
      <ModalRoot />
    </>
  )
}

function Edit({ name }: { name: string }) {
  const { close } = useModal()!
  const { closeAll } = useModalStack()
  const errors = usePage().props.errors as Record<string, string>
  const [value, setValue] = useState(name)
  const [asking, setAsking] = useState(false)

  const save = (to: string) =>
    router.put('/items', { name: value, to }, { onSuccess: () => close({ force: true }) })

  return (
    <Modal
      aria-labelledby="title"
      closeLabel="Dismiss"
      closeExplicitly={isExplicit}
      onBeforeClose={() => {
        log.push('before')
        if (!isGuarded || value === name) return true
        setAsking(true)
        return false
      }}
      onClose={say('closed')}
    >
      <h2 id="title">Edit item</h2>
      {isLong && <p>{longText}</p>}
      <input aria-label="Name" value={value} onChange={(e) => setValue(e.target.value)} />
      {errors.name && <p role="alert">{errors.name}</p>}
      <button onClick={() => save('/items')}>Save</button>
      <button onClick={close}>Cancel</button>
      <button onClick={closeAll}>Close all</button>
      <ModalLink href="/items/edit">Another</ModalLink>
      <ModalLink href="/items/note">Note</ModalLink>
      <p onMouseDown={(event) => event.stopPropagation()}>Handle</p>
      <button popoverTarget="tips">Tips</button>
      <div id="tips" popover="auto">
        Some tips
      </div>
      {asking && (
        <p>
          <button onClick={() => setAsking(false)}>Stay</button>
          <button onClick={() => close({ force: true })}>Discard</button>
        </p>
      )}
    </Modal>
  )
}

function RecordForm({ id, name, saved }: { id: number; name: string; saved: number }) {
  const { close } = useModal()!
  const form = useForm({ name })
  return (
    <Modal aria-label={`Record ${id}`} onClose={say(`closed ${id}`)}>
      <p>{`${name}, saved ${saved}`}</p>
      <input
        aria-label="Name"
        value={form.data.name}
        onChange={(event) => form.setData('name', event.target.value)}
      />
      {form.errors.name && <p role="alert">{form.errors.name}</p>}
      <button
        onClick={() =>
          form.put(`/items/${id}`, { onSuccess: say(`success ${id}`), onError: say(`error ${id}`) })
        }
      >
        Save
      </button>
      <button onClick={close}>Cancel</button>
      <ModalLink href="/items/2/edit" onSuccess={say('opened')} onClose={say('opener')}>
        Second
      </ModalLink>
    </Modal>
  )
}

function Note() {
  const send = (name: string) => router.put('/items', { name, to: '/items/edit' })
  return (
    <Modal aria-label="Note">
      <button onClick={() => send('x')}>Refuse</button>
      <button onClick={() => send('Grace')}>Accept</button>
    </Modal>
  )
}

const pages: Record<string, ComponentType<any>> = {
  items: Items,
  other: () => (
    <>
      <h1>Other</h1>
      <ModalRoot />
    </>
  ),
  edit: Edit,
  note: Note,
  record: RecordForm,
}

createInertiaApp({
  resolve: (name: string) => pages[name],
  setup({ el, App, props }: any) {
    expose(router)
    createRoot(el).render(
      <ModalStackProvider resolveComponent={async (name) => pages[name]}>
        <App {...props} />
      </ModalStackProvider>
    )
  },
})
