import { getHost, storageKey } from '../../../src/host.ts'
import { TableClub, type TableAccess } from '../tables/club.ts'
import { menu, waiting, scores, result } from './panels.ts'
import { board, selection } from './table.ts'
import type { Act, Table } from './protocol.ts'
import './club.css'
import './table.css'

export class DoudizhuClub extends TableClub<Table, Act> {
  private picked = new Set<number>()
  private counter = false
  private nextTip = 0
  private drag?: { id: number; from: number; last: number; before: Set<number>; edges: number[] }
  constructor(access: TableAccess) {
    super(access, {
      id: 'doudizhu',
      name: '花火斗地主',
      menu,
      result,
      scores,
      waiting,
    })
    try {
      this.counter =
        localStorage.getItem(getHost() ? storageKey('winter.dd.recorder') : 'winter.dd.recorder') === 'on'
    } catch {
      /* private browsing */
    }
    this.stage.onpointerdown = (e) => {
      const p = this.t?.play
      if (this.lock || this.overlay || !e.isPrimary || e.button !== 0 || !p || p.landlord === null) return
      const el = e.target as Element
      const tile = el.closest<HTMLButtonElement>('[data-card]')
      if (!tile) {
        if (!el.closest('button')) this.cancelSelection()
        return
      }
      const list = [...this.stage.querySelectorAll<HTMLButtonElement>('[data-card]')]
      const from = list.indexOf(tile)
      if (from < 0) return
      this.drag = {
        id: e.pointerId,
        from,
        last: -1,
        before: new Set(this.picked),
        edges: list.map((c) => c.getBoundingClientRect().left),
      }
      this.stage.setPointerCapture(e.pointerId)
      this.selectTo(from)
    }
    this.stage.onpointermove = (e) => {
      const drag = this.drag
      if (!drag || e.pointerId !== drag.id) return
      let j = drag.edges.length - 1
      while (j > 0 && drag.edges[j] > e.clientX) j--
      this.selectTo(j)
    }
    this.stage.onpointerup = () => {
      this.drag = undefined
    }
    this.stage.onpointercancel = () => {
      if (this.drag) {
        this.picked = this.drag.before
        this.drag = undefined
        this.paint()
      }
    }
    this.stage.onlostpointercapture = () => {
      this.drag = undefined
    }
    this.stage.oncontextmenu = (e) => {
      e.preventDefault()
      this.cancelSelection()
    }
  }
  private selectTo(j: number) {
    const p = this.t?.play,
      drag = this.drag
    if (!drag || drag.last === j || !p) return
    drag.last = j
    this.picked = new Set(drag.before)
    const remove = this.picked.has(p.cards[drag.from])
    for (let k = Math.min(j, drag.from); k <= Math.max(j, drag.from); k++) {
      if (remove) this.picked.delete(p.cards[k])
      else this.picked.add(p.cards[k])
    }
    this.nextTip = 0
    this.paint()
  }
  protected resetSelection() {
    this.picked.clear()
    this.nextTip = 0
    this.drag = undefined
  }
  protected cancelSelection() {
    if (!this.picked.size) return false
    this.resetSelection()
    this.paint()
    return true
  }
  protected changed(t: Table, prev?: Table) {
    this.drag = undefined
    if (
      !t.play ||
      !prev?.play ||
      t.number !== prev.number ||
      t.play.deals !== prev.play.deals ||
      prev.play.cards.length !== t.play.cards.length ||
      (prev.play.turn === t.self && t.play.step !== prev.play.step)
    ) {
      this.resetSelection()
    }
    if (t.play?.step !== prev?.play?.step) this.nextTip = 0
  }
  protected board(t: Table) {
    return board(t, this.picked, this.counter)
  }
  protected onButton(el: HTMLButtonElement, t: Table, event: MouseEvent) {
    const p = t.play!,
      key = el.dataset.dd
    if (el.dataset.card !== undefined) {
      // Pointers already selected on pointerdown. WebKit synthesizes a
      // second click after a tap. Keep keyboard / accessible activation.
      if (event.detail === 0 && p.landlord !== null) {
        const c = Number(el.dataset.card)
        if (!this.picked.delete(c)) this.picked.add(c)
        this.nextTip = 0
        this.paint()
      }
      return true
    }
    if (key === 'recorder') {
      this.counter = !this.counter
      try {
        localStorage.setItem(
          getHost() ? storageKey('winter.dd.recorder') : 'winter.dd.recorder',
          this.counter ? 'on' : 'off'
        )
      } catch {
        /* session only */
      }
      this.draw()
      return true
    }
    if (!key || p.turn !== t.self) return false
    const info = { key: t.key, hand: t.number, step: p.step }
    if (key === 'hint') {
      if (p.tips.length) {
        this.picked = new Set(p.tips[this.nextTip++ % p.tips.length])
        this.paint()
      }
    } else if (key === 'clear') this.cancelSelection()
    else if (key === 'pass') this.order({ ...info, op: 'pass' })
    else if (key === 'play') {
      if (selection(p, this.picked).valid) this.order({ ...info, op: 'play', cards: [...this.picked] })
    } else if (/^[0-3]$/.test(key)) this.order({ ...info, op: 'bid', value: Number(key) })
    return true
  }
  private paint() {
    const t = this.t,
      p = t?.play
    if (!p || !t) return
    for (const card of this.stage.querySelectorAll<HTMLButtonElement>('[data-card]')) {
      card.setAttribute('aria-pressed', String(this.picked.has(Number(card.dataset.card))))
    }
    const feedback = this.stage.querySelector<HTMLElement>('.dd-preview')
    if (!feedback) return
    const { valid, text } = selection(p, this.picked)
    const mine = p.turn === t.self
    const play = this.stage.querySelector<HTMLButtonElement>('[data-dd=play]')
    if (play) play.disabled = !valid || !mine
    if (play) play.title = valid ? '打出选中的牌' : text || '请先选择要打出的牌'
    feedback.textContent = mine ? text : this.picked.size ? '已选 ' + this.picked.size + ' 张 · ' + text : ''
    feedback.classList.toggle('invalid', mine && this.picked.size > 0 && !valid)
  }
  protected animated(t: Table, prev?: Table) {
    const p = t.play!
    if (!prev?.play || prev.play.deals !== p.deals) {
      const items = this.stage.querySelectorAll<HTMLElement>('.dd-pocket .dd-face')
      items.forEach((el, i) =>
        el.animate(
          [
            { opacity: 0.12, transform: 'translate(-30%, -50%) rotate(-8deg)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 240, delay: i * 18, fill: 'backwards' }
        )
      )
    } else if (!prev.play.bottom && p.bottom) {
      this.stage.querySelectorAll<HTMLElement>('.dd-bottom .dd-card').forEach((el, i) =>
        el.animate([{ transform: 'rotateY(90deg)' }, { transform: 'none' }], {
          duration: 340,
          delay: i * 90,
          fill: 'backwards',
        })
      )
    }
    const latest = p.recent.at(-1)
    if (latest?.shape) {
      const dir = (latest.seat + 3 - t.self) % 3
      this.stage.querySelector('.dd-trick')?.animate(
        [
          {
            transform: 'translate(' + ['0, 45%', '35%, -15%', '-35%, -15%'][dir] + ') scale(.82)',
            opacity: 0.5,
          },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 240, easing: 'ease-out' }
      )
      if (['bomb', 'rocket'].includes(latest.shape.kind)) {
        this.access.cue('win')
        this.celebrate(latest.shape.kind === 'rocket', false)
      }
    }
  }
  protected afterDraw() {
    this.paint()
  }
  protected finished() {
    this.celebrate(true, true)
  }
  private celebrate(heart: boolean, finale: boolean) {
    // A pair of pixel fireworks. On the result screen keep the two
    // silhouettes outside the score panel and behind the text.
    const count = heart ? 40 : 24
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < count; i++) {
        const el = document.createElement('i')
        const a = (i * Math.PI * 2) / count
        const size = i % 2 === 0 ? 12 : 9
        const dx = heart ? 10 * Math.sin(a) ** 3 : Math.cos(a) * size
        const dy = heart
          ? -0.62 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))
          : Math.sin(a) * size
        el.className = 'dd-spark'
        const side = finale ? 13 : 25
        el.style.left = (j ? 100 - side : side) + '%'
        if (finale) {
          el.style.top = j ? '29%' : '40%'
          el.style.zIndex = '-1'
        }
        el.style.background = heart
          ? ['#ff708e', '#ffdeaf', '#ff93c5', '#fff1da'][i % 4]
          : ['#ffcb60', '#fd7fa7', '#fff5ce', '#87f9fc'][i % 4]
        this.stage.append(el)
        const frames = Array.from({ length: 10 }, (_, k) => {
          const time = k / 9,
            speed = 1 - (1 - time) ** 2
          return {
            transform:
              'translate(' +
              dx * speed +
              'vh,' +
              (dy * speed + time * time * 7) +
              'vh) scale(' +
              (1.4 - 0.7 * time) +
              ')',
            opacity: 1 - time ** 2,
          }
        })
        el.animate(frames, { duration: finale ? 1700 : 940, delay: j * 145, fill: 'backwards' }).onfinish =
          () => el.remove()
      }
    }
  }
}
