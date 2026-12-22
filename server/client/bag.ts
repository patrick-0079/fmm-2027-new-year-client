import { isSupply, isSuit, objects, outfits, type Suit, type ObjectId } from '../.engine/src/inventory.ts'
import { paintItem } from '../.engine/src/icons.ts'
import type { Stock } from './types.ts'

export const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export function bag(ui: {
  pause: (value: boolean) => void
  select: (id: ObjectId) => void
  photo: () => void
  command: (body: object) => boolean
  tip: (msg: string) => void
}) {
  const dialog = get<HTMLDialogElement>('backpack')
  const options = [
    'sakura',
    'comet',
    'fountain',
    'crackers',
    'sparkler',
    'lantern',
    'snowball',
    'willow',
    'frost',
    'peony',
    'rosette',
    'thunder',
    'wheel',
    'camera',
  ] as const
  const pageSize = 7
  const page = () => Math.floor(selected / pageSize)
  const nextPage = () => select((selected + pageSize) % options.length)
  const equipCamera = () => select(options.indexOf('camera'))
  const buttons = new Map<string, HTMLButtonElement>()
  const belt: HTMLButtonElement[] = []
  let selected = 0
  let stock: Stock
  function build(parent: string, id: Suit | (typeof options)[number], onClick: () => void) {
    const button = document.createElement('button')
    button.dataset.item = id
    const icon = document.createElement('i')
    paintItem(icon, id)
    button.append(icon)
    button.title = isSuit(id) ? outfits[id].name : objects[id][0]
    button.setAttribute('aria-label', button.title)
    button.onclick = onClick
    get(parent).append(button)
    return button
  }
  function select(i: number) {
    if (!options[i]) return
    selected = i
    get('crosshair').hidden = options[i] !== 'snowball'
    ui.select(options[i])
    const camera = options[i] === 'camera'
    get('selfie').hidden = !camera
    get('labelUse').textContent = camera ? '拍照' : '使用'
    get('keyUse').textContent = camera ? 'P' : 'R'
    get('pageNo').textContent = page() + 1 + '/2'
    for (const [idx, id] of options.entries()) {
      const chosen = idx === i
      belt[idx].hidden = Math.floor(idx / pageSize) !== page()
      belt[idx].setAttribute('aria-pressed', String(chosen))
      buttons.get(id)!.setAttribute('aria-pressed', String(chosen))
    }
    get('selected').textContent = objects[options[i]][0]
  }
  function use() {
    const item = options[selected]
    if (item === 'camera') return ui.photo()
    if (isSupply(item) && !stock[item]) return ui.tip('这件道具已用完。可试试雪球或提灯。')
    ui.command({ type: 'use', item })
  }
  function wardrobe(owned: Suit[]) {
    get('suits').replaceChildren()
    get('outfitHint').textContent = owned.length > 1 ? '点击换装，大家都能看到' : '入园时随机分配，随账号保留'
    for (const id of buttons.keys()) if (isSuit(id)) buttons.delete(id)
    for (const id of owned) {
      if (!isSuit(id)) continue
      const b = build('suits', id, () => ui.command({ type: 'dress', suit: id }))
      b.append(b.title)
      b.disabled = owned.length === 1
      buttons.set(id, b)
    }
  }
  options.forEach((id, i) => {
    const button = build('belt', id, () => select(i))
    button.className = 'slot'
    button.oncontextmenu = (e) => {
      e.preventDefault()
      select(i)
      use()
    }
    const number = document.createElement('small')
    number.textContent = String((i % pageSize) + 1)
    button.append(number, document.createElement('b'))
    belt.push(button)
    const b = build('items', id, () => {
      select(i)
      dialog.close()
    })
    b.append(document.createElement('span'))
    buttons.set(id, b)
  })
  const toggle = () => {
    if (dialog.open) return dialog.close()
    ui.pause(true)
    dialog.showModal()
  }
  get('bag').onclick = toggle
  get('closeBag').onclick = () => dialog.close()
  dialog.onclose = () => ui.pause(false)
  get('use').onclick = use
  get('more').onclick = nextPage
  return {
    select,
    nextPage,
    selectSlot: (slot: number) => select(page() * pageSize + slot),
    camera() {
      if (options[selected] === 'camera') return ui.photo()
      equipCamera()
      ui.tip('按 P 或右键拍照，按 T 切换自拍')
    },
    outfits: wardrobe,
    toggle,
    use,
    get index() {
      return selected
    },
    get open() {
      return dialog.open
    },
    setStock(data: Stock) {
      stock = data
      options.forEach((id, i) => {
        const count = isSupply(id) ? String(stock[id]) : '∞'
        belt[i].querySelector('b')!.textContent = count
        buttons.get(id)!.querySelector('span')!.textContent = objects[id][0] + ' × ' + count
      })
    },
    wear(suit: string) {
      for (const [id, button] of buttons)
        if (isSuit(id)) button.setAttribute('aria-pressed', String(id === suit))
    },
  }
}
