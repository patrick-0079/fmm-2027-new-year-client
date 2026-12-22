import { get } from './bag.ts'
import { lookColor } from './visuals.ts'
import type { Player } from './types.ts'
import type { createScene } from './scene.ts'

export function gardenMap(
  scene: ReturnType<typeof createScene>,
  players: Map<number, Player>,
  pause: (flag: boolean) => void
) {
  const dialog = get<HTMLDialogElement>('gardenMap')
  const find = get<HTMLSelectElement>('findPlayer')
  const art = get('map-art')
  const markers = new Map<number, SVGCircleElement>()
  let self = 0,
    last = 0
  function refresh() {
    if (!dialog.open) return
    const svg = art.querySelector('svg')!
    for (const marker of markers.values()) marker.remove()
    markers.clear()
    const focus = find.value
    find.replaceChildren(new Option('找到朋友…', ''))
    for (const p of players.values()) {
      if (self === p.id) continue
      const key = String(p.id)
      find.add(new Option(p.nickname, key, false, focus === key))
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
      const title = document.createElementNS(dot.namespaceURI, 'title')
      title.textContent = p.nickname
      dot.append(title)
      dot.setAttribute('fill', lookColor(p.look))
      dot.setAttribute('stroke', '#fff5e3')
      dot.setAttribute('role', 'button')
      dot.onclick = () => {
        find.value = key
        paint()
      }
      markers.set(p.id, dot)
      svg.insertBefore(dot, svg.querySelector('use[href="#you"]'))
    }
    paint()
  }
  function paint() {
    if (!dialog.open) return
    const selected = Number(find.value)
    const me = scene.locate(self)
    if (!me) return
    const you = art.querySelector('use[href="#you"]')!
    const angle = you.getAttribute('transform')!.split('rotate(')[1]
    you.setAttribute('transform', 'translate(' + me.x + ' ' + me.z + ')rotate(' + angle)
    let hint = '向南过花门去小镇，向西到月铃坡，向东过桥去勇气花园。'
    for (const [id, dot] of markers) {
      const position = scene.locate(id)
      if (!position) continue
      dot.setAttribute('cx', String(position.x))
      dot.setAttribute('cy', String(position.z))
      const focus = selected === id
      dot.setAttribute('r', focus ? '1.82' : '1.02')
      dot.setAttribute('stroke-width', focus ? '0.52' : '0.24')
      dot.style.opacity = !selected || focus ? '1' : '0.4'
      if (focus) {
        const dist = Math.round(Math.hypot(me.x - position.x, me.z - position.z))
        const floor = position.y - me.y
        hint =
          players.get(id)!.nickname +
          ' 离你约 ' +
          dist +
          ' 米' +
          (Math.abs(floor) > 3 ? (floor > 0 ? '，位置比你高' : '，位置比你低') : '') +
          '。'
      }
    }
    get('route-note').textContent = hint
  }
  find.onchange = paint
  function toggle(id: number) {
    if (dialog.open) return dialog.close()
    self = id
    pause(true)
    scene.map()
    for (const mark of art.querySelectorAll('use[href="#shard"]')) mark.remove()
    get('map-legend').textContent = '粉色箭头是你，彩色圆点是同行的朋友。'
    dialog.showModal()
    refresh()
  }
  get('closeMap').onclick = () => dialog.close()
  dialog.onclose = () => pause(false)
  return {
    get open() {
      return dialog.open
    },
    toggle,
    refresh,
    frame(now: number) {
      if (dialog.open && now - last > 230) {
        last = now
        paint()
      }
    },
  }
}
