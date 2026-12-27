<script setup lang="ts">
import { USERS } from './client'
</script>

<!-- The demo as it starts, drawn with the same classes, until the real components load. -->
<template>
  <div class="demo" data-demo="still">
    <div class="demo-bar">Users</div>
    <ul role="list">
      <li v-for="user in USERS" :key="user.id" class="demo-row">
        <span class="demo-user">
          <span class="demo-name">{{ user.name }}</span>
          <span class="demo-role">{{ user.role }}</span>
        </span>
        <span class="demo-button">Edit</span>
      </li>
    </ul>
  </div>
</template>
