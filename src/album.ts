import { storageKey } from './host.ts'
// Persist each PNG separately. Navigating a large album reads its keys and
// only the selected frame. Keep the original blob available on quota errors.
export type Photo = {
  id: string
  location: string
  time: string
  width: number
  height: number
  blob: Blob
  // Older photos and browser captures have no system copy status.
  autoSaved?: boolean
}
function transaction<T>(mode: IDBTransactionMode, query: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(storageKey('photos'), 1)
    let cancelled = false,
      tx: IDBTransaction | undefined
    // A suspended tab can hold a database upgrade open indefinitely. Keep
    // the shutter usable and never commit a late duplicate after a timeout.
    const timer = window.setTimeout(() => fail(new Error('相册读取超时')), 5500)
    function fail(error: unknown) {
      if (cancelled) return
      cancelled = true
      window.clearTimeout(timer)
      try {
        tx?.abort()
      } catch {
        /* Already committed or aborted. */
      }
      reject(error)
    }
    open.onupgradeneeded = () => {
      if (cancelled) return open.transaction?.abort()
      open.result.createObjectStore('frames', { keyPath: 'id' })
    }
    open.onerror = () => fail(open.error)
    open.onblocked = () => fail(new Error('相册正在被另一个窗口使用'))
    open.onsuccess = () => {
      const db = open.result
      try {
        if (cancelled) return
        tx = db.transaction('frames', mode)
        const result = query(tx.objectStore('frames'))
        // A successful write request can still be rolled back at commit.
        tx.oncomplete = () => {
          window.clearTimeout(timer)
          if (!cancelled) resolve(result.result)
        }
        tx.onabort = () => fail(tx?.error)
      } catch (error) {
        fail(error)
      } finally {
        db.close()
      }
    }
  })
}
export class Album {
  private session = new Map<string, Photo>()
  temporary(id: string) {
    return this.session.has(id)
  }
  async save(photo: Photo) {
    try {
      await transaction('readwrite', (store) => store.add(photo))
      return true
    } catch {
      this.session.set(photo.id, photo)
      return false
    }
  }
  async list() {
    const keys = [...this.session.keys()]
    let readable = true
    try {
      const ids = await transaction('readonly', (store) => store.getAllKeys())
      for (const id of ids) if (typeof id === 'string') keys.push(id)
    } catch {
      readable = false
    }
    return { keys: [...new Set(keys)].sort(), readable }
  }
  async read(id: string): Promise<Photo | undefined> {
    return this.session.get(id) ?? (await transaction('readonly', (store) => store.get(id)))
  }
  async remove(id: string) {
    if (!this.session.delete(id)) await transaction('readwrite', (store) => store.delete(id))
  }
}
