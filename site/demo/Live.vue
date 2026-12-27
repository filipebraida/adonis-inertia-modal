<script setup lang="ts">
import { h, nextTick, onBeforeUnmount, onMounted, provide, useTemplateRef } from 'vue'
import { createModalContext, ModalLink, ModalRoot, modalStackKey } from 'adonis-inertia-modal/vue'

import { createDemo, type User } from './client'
import EditUser from './EditUser.vue'
import { highlight } from './motion'

const demo = createDemo()
const root = useTemplateRef<HTMLElement>('root')

function save(id: number, name: string) {
  const saved = demo.save(id, name)
  if (saved) nextTick(() => highlight(root.value?.querySelector(`[data-user="${id}"]`)))
  return saved
}

const context = createModalContext({
  httpClient: demo.httpClient,
  resolveComponent: async () => (props: { user: User }) => h(EditUser, { ...props, save }),
  // The address is the site's, not the demo's.
  navigate() {},
})
provide(modalStackKey, context)

// The site's search would open under the modal, out of sight.
function holdSearch(event: KeyboardEvent) {
  const opensSearch = event.key === '/' || (event.key === 'k' && (event.ctrlKey || event.metaKey))
  if (opensSearch && context.stack.value.length) event.stopImmediatePropagation()
}
onMounted(() => window.addEventListener('keydown', holdSearch, true))
onBeforeUnmount(() => window.removeEventListener('keydown', holdSearch, true))

let opening = false
defineExpose({
  async run() {
    if (opening || context.stack.value.length) return
    opening = true
    await context.visit('/users/1/edit').finally(() => (opening = false))
  },
})
</script>

<template>
  <!-- vp-raw: VitePress leaves the links inside alone. -->
  <div ref="root" class="demo vp-raw" data-demo="live">
    <div class="demo-bar">Users</div>
    <ul role="list">
      <li
        v-for="user in demo.page.props.users"
        :key="user.id"
        class="demo-row"
        :data-user="user.id"
      >
        <span class="demo-user">
          <span class="demo-name">{{ user.name }}</span>
          <span class="demo-role">{{ user.role }}</span>
        </span>
        <ModalLink
          :href="`/users/${user.id}/edit`"
          as="button"
          type="button"
          class="demo-button"
          :aria-label="`Edit ${user.name}`"
          >Edit</ModalLink
        >
      </li>
    </ul>
    <ModalRoot :use-page-hook="() => demo.page" />
  </div>
</template>
