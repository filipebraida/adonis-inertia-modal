<script setup lang="ts">
import { ref } from 'vue'
import { Modal } from 'adonis-inertia-modal/vue'

import type { User } from './client'

const props = defineProps<{ user: User; save: (id: number, name: string) => boolean }>()
const name = ref(props.user.name)
</script>

<template>
  <Modal v-slot="{ errors, close }" aria-labelledby="demo-title" max-width="sm">
    <h2 id="demo-title">Edit {{ user.name }}</h2>
    <form novalidate @submit.prevent="save(user.id, name) && close()">
      <label for="demo-name">Name</label>
      <input
        id="demo-name"
        v-model="name"
        autofocus
        autocomplete="off"
        maxlength="40"
        :aria-invalid="!!errors.name"
        aria-describedby="demo-error"
      />
      <p id="demo-error" role="alert">{{ errors.name }}</p>
      <div class="demo-actions">
        <button type="button" class="demo-button" @click="close()">Cancel</button>
        <button type="submit" class="demo-button demo-save">Save</button>
      </div>
    </form>
  </Modal>
</template>
