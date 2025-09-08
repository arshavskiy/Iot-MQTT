// src/db.js
const DB_NAME = 'UserCacheDB'
const STORE_NAME = 'users'
const META_STORE = 'meta'
const DB_VERSION = 2

export async function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION)

        request.onupgradeneeded = (event) => {
            const db = event.target.result
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id' })
            }
            if (!db.objectStoreNames.contains(META_STORE)) {
                db.createObjectStore(META_STORE)
            }
        }

        request.onsuccess = (event) => resolve(event.target.result)
        request.onerror = (event) => reject(event.target.error)
    })
}

export async function getCachedUsers(db) {
    const metaTx = db.transaction(META_STORE, 'readonly')
    const metaStore = metaTx.objectStore(META_STORE)
    const lastFetchTimeReq = metaStore.get('lastFetchTime')
    const cacheTTLReq = metaStore.get('cacheTTL')

    const [lastFetchTime, cacheTTL] = await Promise.all([
        new Promise((res, rej) => {
            lastFetchTimeReq.onsuccess = () => res(lastFetchTimeReq.result)
            lastFetchTimeReq.onerror = () => rej(lastFetchTimeReq.error)
        }),
        new Promise((res, rej) => {
            cacheTTLReq.onsuccess = () => res(cacheTTLReq.result || 0)
            cacheTTLReq.onerror = () => rej(cacheTTLReq.error)
        }),
    ])

    const isCacheValid = lastFetchTime && Date.now() - lastFetchTime < cacheTTL
    if (!isCacheValid) return null

    const tx = db.transaction(STORE_NAME, 'readonly')
    const store = tx.objectStore(STORE_NAME)
    const getAllReq = store.getAll()

    return new Promise((res, rej) => {
        getAllReq.onsuccess = () => res(getAllReq.result)
        getAllReq.onerror = () => rej(getAllReq.error)
    })
}

export async function saveUsersToCache(db, users, ttlMs) {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    const store = tx.objectStore(STORE_NAME)
    users.forEach((user) => store.put(user))

    const metaTx = db.transaction(META_STORE, 'readwrite')
    const metaStore = metaTx.objectStore(META_STORE)
    metaStore.put(Date.now(), 'lastFetchTime')
    metaStore.put(ttlMs, 'cacheTTL')
}
