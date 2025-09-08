<template>
  <NMessageProvider>
    <div class="container">
      <h2>Vue + IndexedDB Cache</h2>

      <div class="controls">
        <label>Cache TTL (minutes):</label>
        <input
          type="number"
          min="1"
          v-model.number="ttlMinutes"
          style="width: 60px"
        />
        <button @click="loadUsers">Refresh Data</button>
        <button @click="fetchMoreUsers">Fetch More Users</button>
      </div>

      <p class="status">{{ status }}</p>

      <div v-if="loading">Loading...</div>
      <ul v-else>
        <li v-for="user in users" :key="user.id">
          <strong>{{ user.name }}</strong> — {{ user.email }}
        </li>
      </ul>
    </div>
  </NMessageProvider>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { NMessageProvider } from 'naive-ui'
import {
  openDatabase,
  getCachedUsers,
  saveUsersToCache
} from './db'

const users = ref([])
const ttlMinutes = ref(10)
const loading = ref(false)
const status = ref('')

async function fetchUsersFromAPI() {
  const response = await fetch('https://jsonplaceholder.typicode.com/users')
  return await response.json()
}

async function loadUsers() {
  loading.value = true
  status.value = 'Loading...'
  const db = await openDatabase()
  const cachedUsers = await getCachedUsers(db)

  if (cachedUsers && cachedUsers.length > 0) {
    status.value = '✅ Loaded from cache'
    users.value = cachedUsers
    loading.value = false
    return
  }

  try {
    const fetched = await fetchUsersFromAPI()
    await saveUsersToCache(db, fetched, ttlMinutes.value * 60 * 1000)
    users.value = fetched
    status.value = '✅ Fetched from API and cached'
  } catch (err) {
    status.value = '❌ Failed to fetch users'
  } finally {
    loading.value = false
  }
}

async function fetchMoreUsers() {
  loading.value = true
  status.value = 'Loading more users...'
  const db = await openDatabase()
  try {
    // Simulate fetching more users (API only has 10, so just duplicate for demo)
    const moreUsers = await fetchUsersFromAPI()
    const appendedUsers = [...users.value, ...moreUsers.map(u => ({ ...u, id: `${u.id}-more-${Date.now()}` }))]
    users.value = appendedUsers
    // await saveUsersToCache(db, appendedUsers, ttlMinutes.value * 60 * 1000)
    await saveUsersToCache(db, JSON.parse(JSON.stringify(appendedUsers)), ttlMinutes.value * 60 * 1000)
    status.value = '✅ More users fetched, appended, and cached'
  } catch (err) {
    status.value = '❌ Failed to fetch more users'
    console.error(err)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadUsers()
})
</script>

<style scoped>
.container {
  max-width: 600px;
  margin: 40px auto;
  font-family: sans-serif;
}

.controls {
  margin-bottom: 1rem;
}

.status {
  margin-bottom: 1rem;
  color: #555;
}
</style>
