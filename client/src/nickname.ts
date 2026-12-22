import { nicknameError } from '../.engine/shared/nickname.ts'
import { get } from './bag.ts'

export function nicknameEditor(pause: (yes: boolean) => void, submit: (nickname: string) => boolean) {
  const dialog = get<HTMLDialogElement>('nameDialog')
  const edit = get<HTMLButtonElement>('editName')
  const input = get<HTMLInputElement>('displayName')
  const name = get('name')
  const save = get<HTMLButtonElement>('saveName')
  const error = get('nameError')
  let pending = false
  function waiting(yes: boolean) {
    pending = yes
    input.readOnly = save.disabled = yes
    save.textContent = yes ? '正在保存…' : '保存昵称'
  }
  function fail(text: string) {
    waiting(false)
    if (!dialog.open) return
    error.textContent = text
    input.setAttribute('aria-invalid', 'true')
    input.focus()
  }
  function open() {
    if (dialog.open) return
    pause(true)
    input.value = name.textContent ?? ''
    input.removeAttribute('aria-invalid')
    error.textContent = ''
    dialog.showModal()
    input.focus()
    input.select()
  }
  edit.onclick = open
  get('closeName').onclick = () => dialog.close()
  input.oninput = () => {
    input.removeAttribute('aria-invalid')
    error.textContent = ''
  }
  get<HTMLFormElement>('nameForm').onsubmit = (event) => {
    event.preventDefault()
    if (pending) return
    const value = input.value.trim()
    if (value === name.textContent) return dialog.close()
    const message = nicknameError(value)
    if (message) return fail(message)
    if (!submit(value)) return fail('连接已中断，重新连接后再试。')
    waiting(true)
  }
  dialog.onclose = () => pause(false)
  return {
    open,
    get visible() {
      return dialog.open
    },
    fail,
    update(value: string) {
      name.textContent = value
      edit.setAttribute('aria-label', value + '，修改游戏昵称（N）')
      waiting(false)
      dialog.close()
    },
    reset() {
      waiting(false)
      dialog.close()
    },
  }
}
