import type { Credentials } from '../platform/contracts.ts'

export function rememberedLogin(
  form: HTMLFormElement,
  account: HTMLInputElement,
  password: HTMLInputElement,
  credentials?: Credentials
) {
  const remember = form.querySelector<HTMLInputElement>('#room-remember')!
  const forget = form.querySelector<HTMLButtonElement>('#room-forget')!
  const hint = form.querySelector<HTMLElement>('#room-device')!
  if (!credentials) {
    form.querySelector<HTMLElement>('#room-preferences')!.hidden = true
    remember.disabled = true
  }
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
    if (!credentials) return
    const id = revision
    forget.hidden = true
    hintText()
    await pending
    if (id !== revision) return
    remember.disabled = false
    try {
      const record = await credentials.read()
      if (id !== revision || !record) return
      forget.hidden = false
      hintText()
      const stored = await record.open()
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
        await credentials?.forget()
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
    if (!credentials || remember.disabled || !remember.checked) return
    const sealed = credentials.prepare(user, password.value).catch(() => undefined)
    return (notify: (text: string) => void) => {
      pending = pending.then(async () => {
        try {
          const value = await sealed
          if (!value) throw Error()
          await value()
        } catch {
          notify('本次登录成功，但本机未能保存密码。')
        }
      })
    }
  }
  return { prepare, restore, clearFields, settled: () => pending }
}
