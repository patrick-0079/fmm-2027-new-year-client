import type { Credentials } from '../client/src/platform/contracts.ts'

declare const __FMM_API_ORIGIN__: string
type Saved = { key: CryptoKey; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }
const store = 'credentials'

// One atomic record per browser profile. The non-exportable key prevents a
// plaintext dump, but scripts on this origin can still use it to decrypt.
async function access(mode: 'read' | 'write' | 'forget', value?: Saved) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('fmm-multiplayer', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(store)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  try {
    return await new Promise<Saved | undefined>((resolve, reject) => {
      const tx = db.transaction(store, mode === 'read' ? 'readonly' : 'readwrite')
      const records = tx.objectStore(store)
      tx.onabort = () => reject(tx.error)
      const read = mode === 'read' ? records.get('login') : undefined
      if (mode === 'write') records.put(value, 'login')
      if (mode === 'forget') records.delete('login')
      tx.oncomplete = () => resolve(read?.result)
    })
  } finally {
    db.close()
  }
}

async function seal(user: string, password: string): Promise<Saved> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = new TextEncoder().encode(JSON.stringify([user, password, __FMM_API_ORIGIN__]))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)
  return { key, iv, data }
}

async function unseal(saved: Saved) {
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: saved.iv }, saved.key, saved.data)
  const [user, secret, origin] = JSON.parse(new TextDecoder().decode(bytes))
  if (typeof user !== 'string' || typeof secret !== 'string') throw Error()
  // Existing two-field records are scoped to this site. New ones are also
  // bound to its fixed backend in case the operator changes configurations.
  if (origin !== undefined && origin !== __FMM_API_ORIGIN__) throw Error('登录目标已更改')
  return { user, secret }
}

export const browserCredentials: Credentials = {
  async read() {
    const record = await access('read')
    if (record) return { open: () => unseal(record) }
  },
  async forget() {
    await access('forget')
  },
  async prepare(user, password) {
    const record = await seal(user, password)
    return async () => {
      await access('write', record)
    }
  },
}
