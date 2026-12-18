// Cadangan foto dan logo di IndexedDB (localStorage terlalu kecil untuk beberapa MB).
// Kunci cache = assetsHash dari database: bila foto atau logo berubah, hash berubah dan cache tidak dipakai.
// Semua fungsi aman dipanggil di mode privat atau bila IndexedDB tidak ada: hasilnya null dan aplikasi lanjut tanpa cache.
const DB = 'slide-cache'
const STORE = 'kv'
const KEY = 'assets'

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function cacheGet(hash) {
  try {
    const db = await open()
    return await new Promise((resolve) => {
      const q = db.transaction(STORE).objectStore(STORE).get(KEY)
      q.onsuccess = () => {
        const v = q.result
        resolve(v && v.hash === hash ? v.data : null)
      }
      q.onerror = () => resolve(null)
    })
  } catch {
    return null
  }
}

export async function cachePut(hash, data) {
  try {
    const db = await open()
    await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put({ hash, data }, KEY)
      tx.oncomplete = resolve
      tx.onerror = resolve
      tx.onabort = resolve
    })
  } catch {
    /* tanpa cache */
  }
}
