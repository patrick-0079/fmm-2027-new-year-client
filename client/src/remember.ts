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
  const bytes = new TextEncoder().encode(JSON.stringify([user, password]))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)
  return { key, iv, data }
}

async function unseal(saved: Saved) {
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: saved.iv }, saved.key, saved.data)
  const [user, secret] = JSON.parse(new TextDecoder().decode(bytes))
  if (typeof user !== 'string' || typeof secret !== 'string') throw Error()
  return { user, secret }
}

export function rememberedLogin(
  form: HTMLFormElement,
  account: HTMLInputElement,
  password: HTMLInputElement
) {
  const remember = form.querySelector<HTMLInputElement>('#room-remember')!
  const forget = form.querySelector<HTMLButtonElement>('#room-forget')!
  const hint = form.querySelector<HTMLElement>('#room-device')!
  let revision = 0
  let filled = ''
  let touched = false
  let pending = Promise.resolve()

  function hintText(text = '') {
    hint.hidden = !text && !forget.hidden
    hint.textContent = text || '仅在个人设备上使用'
  }
  function clearFields() {
    revision++
    touched = false
    filled = account.value = password.value = ''
    remember.checked = false
  }
  async function restore() {
    clearFields()
    const id = revision
    forget.hidden = true
    hintText()
    await pending
    if (id !== revision) return
    remember.disabled = false
    try {
      const record = await access('read')
      if (id !== revision || !record) return
      forget.hidden = false
      hintText()
      const stored = await unseal(record)
      // Do not overwrite typing or a browser password manager's autofill.
      if (id !== revision || touched || account.value || password.value) return
      filled = account.value = stored.user
      password.value = stored.secret
      remember.checked = true
    } catch {
      if (id !== revision) return
      // A damaged record must remain removable even if decryption failed.
      remember.disabled = forget.hidden
      hintText(forget.hidden ? '本机存储不可用' : '已保存的密码无法读取')
    }
  }
  function remove() {
    const id = ++revision
    forget.disabled = remember.disabled = true
    pending = pending.then(async () => {
      try {
        await access('forget')
        if (id === revision) {
          forget.hidden = true
          hintText('已清除保存的密码')
        }
      } catch {
        if (id === revision) hintText('清除失败，请重试')
      } finally {
        forget.disabled = remember.disabled = false
      }
    })
  }
  forget.onclick = () => {
    clearFields()
    remove()
    account.focus()
  }
  remember.onchange = () => {
    touched = true
    if (!remember.checked && !forget.hidden) remove()
  }
  account.addEventListener('input', () => {
    touched = true
    if (filled && account.value !== filled) {
      filled = password.value = ''
      remember.checked = false
    }
  })
  password.addEventListener('input', () => {
    touched = true
  })

  // Seal before clearing the fields. Commit only after the server's welcome,
  // so a rejected login cannot replace a working password.
  function prepare(user: string) {
    revision++
    if (remember.disabled || !remember.checked) return
    const sealed = seal(user, password.value).catch(() => undefined)
    return (notify: (text: string) => void) => {
      pending = pending.then(async () => {
        try {
          const value = await sealed
          if (!value) throw Error()
          await access('write', value)
        } catch {
          notify('本次登录成功，但浏览器未能保存密码。')
        }
      })
    }
  }
  return { prepare, restore, clearFields }
}
