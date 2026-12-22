import { keycap, physicalKey } from './keyboard.ts'
import { byId } from './input.ts'
import { paint } from './icons.ts'
import { load, save } from './journal.ts'

const designs = [
  ['flower', '初雪花园'],
  ['fox', '粉狐狸'],
  ['firework', '跨年夜空'],
  ['moon', '月光花海'],
] as const
type Card = { stamp: number; message: string }
const greeting = '愿你有勇气走向很远的地方，也有一盏为你留着的灯。元旦快乐！'

function previous(): Card | undefined {
  try {
    const data = JSON.parse(load('postcard', 'null'))
    if (
      data &&
      Number.isInteger(data.stamp) &&
      designs[data.stamp] &&
      typeof data.message === 'string' &&
      data.message.trim()
    ) {
      return { stamp: data.stamp, message: data.message.slice(0, 100) }
    }
  } catch {
    /* An interrupted save leaves the stationery blank. */
  }
}

// A single local keepsake. Never place player text in innerHTML, a URL or
// network storage. The journal remains usable even when storage is blocked.
export function postOffice(open: (page: string) => void, close: () => void, post: (saved: boolean) => void) {
  const input = byId<HTMLTextAreaElement>('wish-text')
  const picker = byId('choose-stamp'),
    read = byId('open-card')
  const seal = byId<HTMLButtonElement>('seal')
  const info = byId('mail-info')
  let card = previous(),
    stored = true
  read.hidden = !card
  let selection = card?.stamp ?? 0
  const options = designs.map(([icon, title], i) => {
    const option = document.createElement('button')
    option.setAttribute('aria-label', title + '邮票')
    option.title = title
    const shape = document.createElement('i')
    paint(shape, icon)
    option.appendChild(shape)
    keycap(option, 'Digit' + (i + 1))
    option.dataset.key = 'Digit' + (i + 1)
    picker.appendChild(option)
    option.onclick = () => choose(i)
    return option
  })
  function choose(i: number) {
    selection = i
    paint(byId('frank'), designs[i][0])
    byId('stationery').dataset.stamp = String(i)
    options.forEach((b, j) => {
      b.setAttribute('aria-pressed', String(i === j))
      b.tabIndex = i === j ? 0 : -1
    })
    if (picker.contains(document.activeElement)) options[i].focus()
  }
  function changed() {
    seal.disabled = !input.value.trim()
    byId('mail-count').textContent = input.readOnly ? '新年邮局 · 已盖章' : input.value.length + ' / 100'
  }
  input.oninput = changed
  picker.addEventListener('keydown', (e) => {
    if (e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
    const code = physicalKey(e)
    if (code === 'ArrowLeft' || code === 'ArrowRight') {
      e.preventDefault()
      choose((selection + (code === 'ArrowLeft' ? -1 : 1) + designs.length) % designs.length)
    }
  })
  function show(view: boolean) {
    input.readOnly = view
    picker.hidden = byId('compose').hidden = byId('stamp-help').hidden = view
    byId('album-back').hidden = !view
    input.value = card?.message ?? greeting
    choose(card?.stamp ?? 0)
    changed()
    info.textContent = view
      ? stored
        ? '这张贺卡收藏在本机手帐里。回到迎新小镇的邮局可以重写。'
        : '浏览器未允许保存，贺卡会保留到这次散步结束。'
      : (card ? '再次投递会替换手帐里的贺卡。' : '写几句话，选一枚喜欢的邮票。') +
        '贺卡只保存在本机，随时可以在手帐里重读。'
    open('mailbox')
  }
  read.onclick = () => show(true)
  byId('album-back').onclick = () => open('album')
  byId('leave-post').onclick = close
  seal.onclick = () => {
    const message = input.value.trim()
    if (!message || input.readOnly) return
    card = { stamp: selection, message }
    stored = save('postcard', JSON.stringify(card))
    read.hidden = false
    close()
    post(stored)
  }
  return () => show(false)
}
