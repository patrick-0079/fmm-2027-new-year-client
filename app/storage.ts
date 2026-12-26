import type { Accounts, NativePort, ServerList } from './platform.ts'
import type { ServerTarget } from '../client/src/platform/contracts.ts'
import { canonicalOrigin } from '../client/src/network/target.ts'
import { profileScope } from '../client/src/platform/profile.ts'

const serverKey = 'fmm.launcher.servers.1'
const userPattern = /^[A-Za-z0-9_]{3,24}$/

type ListStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void | Promise<void>
}

export function serverList(storage: ListStorage, accounts: Accounts): ServerList {
  function validate(server: ServerTarget) {
    const origin = canonicalOrigin(server.origin)
    if (['https://app.fmm.invalid', 'https://appassets.androidplatform.net'].includes(origin))
      throw Error('应用资源来源不能作为游戏服务器。')
    // Only abbreviate the suggested display name. The origin is always
    // shown in full and remains the key for saved accounts and game data.
    const host = new URL(origin).host
    const label =
      server.label?.trim() || (host.length > 48 ? host.slice(0, 23) + '…' + host.slice(-24) : host)
    if (label.length > 48 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(label))
      throw Error('请使用不超过 48 个字符的服务器名称。')
    return { origin, label }
  }
  function all() {
    try {
      const values: unknown = JSON.parse(storage.getItem(serverKey) ?? '[]')
      if (Array.isArray(values)) return values.map(validate)
    } catch {
      // A damaged record may contain private text. Never display the parser error.
    }
    throw Error('无法读取服务器列表，请返回启动页重试。')
  }
  const save = (servers: ServerTarget[]) => storage.setItem(serverKey, JSON.stringify(servers))
  return {
    all,
    async put(server) {
      const item = validate(server)
      const others = all().filter((s) => s.origin !== item.origin)
      if (others.length >= 32) throw Error('最多保存 32 个服务器。')
      await save([item, ...others])
      return item
    },
    async remove(origin) {
      origin = canonicalOrigin(origin)
      const remaining = all().filter((s) => s.origin !== origin)
      await accounts.remove(origin)
      await save(remaining)
    },
  }
}

type Cipher = { device: string } | { key: CryptoKey; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }
type RecordValue = { id: string; label: Cipher; password: Cipher }
export interface RecordStore {
  read(id: string): Promise<RecordValue | undefined>
  write(value: RecordValue): Promise<void>
  list(prefix: string): Promise<RecordValue[]>
  drop(prefix: string): Promise<void>
}

function indexedStore(name: 'accounts' | 'servers') {
  return async function request<T>(
    write: boolean,
    action: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('fmm-device-' + name, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(name, { keyPath: 'id' })
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
      req.onblocked = () => reject(Error('请关闭其他游戏窗口。'))
    })
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(
          name,
          write ? 'readwrite' : 'readonly',
          write ? { durability: 'strict' } : undefined
        )
        const result = action(tx.objectStore(name))
        tx.oncomplete = () => resolve(result.result)
        tx.onabort = () => reject(tx.error ?? new DOMException('保存已中止', 'AbortError'))
      })
    } finally {
      db.close()
    }
  }
}

// Android WebView may still have localStorage writes queued when its process
// is stopped. Reopen after commit before retiring a previous, usable list.
// Existing installations keep their old list until the first successful edit.
export async function androidServerList(accounts: Accounts): Promise<ServerList> {
  const request = indexedStore('servers')
  const row = await request(false, (store) => store.get(serverKey))
  if (row !== undefined && typeof row?.value !== 'string') throw Error('无法读取服务器列表。')
  let value: string | null = row === undefined ? localStorage.getItem(serverKey) : row.value
  const forgetLegacy = () => {
    try {
      localStorage.removeItem(serverKey)
    } catch {
      // The committed list also takes precedence if legacy storage is unavailable.
    }
  }
  const list = serverList(
    {
      getItem: () => value,
      async setItem(id, next) {
        await request(true, (store) => store.put({ id, value: next }))
        const stored = await request(false, (store) => store.get(id))
        if (stored?.value !== next) throw Error('未能确认本机服务器列表已保存，请重试。')
        value = next
        forgetLegacy()
      },
    },
    accounts
  )
  // A force stop can interrupt removal of the old copy even after the IDB
  // commit. Check that the new records are readable before retrying cleanup.
  if (row !== undefined) {
    list.all()
    forgetLegacy()
  }
  return list
}

export function indexedRecords(): RecordStore {
  const request = indexedStore('accounts')
  const range = (prefix: string) => IDBKeyRange.bound(prefix, prefix + '\uffff')
  return {
    read: (id) => request(false, (store) => store.get(id)),
    write: (value) => request(true, (store) => store.put(value)).then(() => {}),
    list: (prefix) => request(false, (store) => store.getAll(range(prefix))),
    drop: (prefix) => request(true, (store) => store.delete(range(prefix))).then(() => {}),
  }
}

export function accountVault(port?: NativePort, records = indexedRecords()): Accounts {
  // Browser preview uses a non-exportable key. Native builds refuse a missing
  // or failed system key instead of silently falling back to browser storage.
  async function seal(value: string): Promise<Cipher> {
    if (port) {
      const encrypted = await port.request({ action: 'protect', value })
      if (!encrypted || encrypted === value) throw Error('系统保护不可用。')
      return { device: encrypted }
    }
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ])
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(value))
    return { key, iv, data }
  }
  async function open(value: Cipher) {
    if ('device' in value && port) return port.request({ action: 'unprotect', value: value.device })
    if ('device' in value || port) throw Error('需要在保存此账号的设备上读取。')
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: value.iv }, value.key, value.data)
    return new TextDecoder().decode(data)
  }
  const prefix = async (origin: string) => (await profileScope(origin, '')) + '.'
  const identifier = async (origin: string, user: string) => {
    if (!userPattern.test(user)) throw Error('账号格式不正确。')
    return (await prefix(origin)) + (await profileScope(origin, user))
  }
  async function nameOf(origin: string, row: RecordValue) {
    const [id, user] = JSON.parse(await open(row.label))
    if (typeof user !== 'string' || id !== row.id || id !== (await identifier(origin, user)))
      throw Error('账号记录与来源不一致。')
    return user as string
  }
  async function remove(origin: string, user?: string) {
    const key = user === undefined ? await prefix(origin) : await identifier(origin, user)
    await records.drop(key)
    if (port && (await records.list(key)).length) throw Error('未能确认本机记录已清除。')
  }
  const sameDeviceValue = (a: Cipher, b: Cipher) => 'device' in a && 'device' in b && a.device === b.device
  return {
    async names(origin) {
      const rows = await records.list(await prefix(origin))
      const names = await Promise.allSettled(rows.map((row) => nameOf(origin, row)))
      const valid = names.flatMap((item) => (item.status === 'fulfilled' ? [item.value] : []))
      if (rows.length && !valid.length) throw Error('本机记录不可读，请清除后重新登录。')
      return valid.sort((a, b) => a.localeCompare(b))
    },
    remove,
    select(origin, user) {
      origin = canonicalOrigin(origin)
      return {
        async read() {
          if (!user) return
          const id = await identifier(origin, user)
          const record = await records.read(id)
          if (!record) return
          return {
            async open() {
              const account = await nameOf(origin, record)
              const [bound, secret] = JSON.parse(await open(record.password))
              if (bound !== id || typeof secret !== 'string') throw Error('保存的密码无效。')
              return { user: account, secret }
            },
          }
        },
        async forget() {
          if (user) await remove(origin, user)
          user = undefined
        },
        async prepare(account, secret) {
          const id = await identifier(origin, account)
          const label = await seal(JSON.stringify([id, account]))
          const password = await seal(JSON.stringify([id, secret]))
          return async () => {
            await records.write({ id, label, password })
            if (port) {
              // Compare the sealed fields, never open a password to verify
              // a write. A previous record for this account is not enough.
              const saved = await records.read(id)
              if (
                saved?.id !== id ||
                !sameDeviceValue(saved.label, label) ||
                !sameDeviceValue(saved.password, password)
              )
                throw Error('未能确认本机登录记录已保存。')
            }
            user = account
          }
        },
      }
    },
  }
}
