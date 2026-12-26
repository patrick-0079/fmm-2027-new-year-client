import { board, hint, waitingAfter } from './table.ts'
import { menu, result, scores, waiting } from './panels.ts'
import { TableClub, type TableAccess } from '../tables/club.ts'
import type { Table, Act } from './protocol.ts'
import './table.css'
export class MahjongClub extends TableClub<Table, Act> {
  private touch?: HTMLElement
  private pointer = ''
  private riichi = false
  private expanded = false
  constructor(access: TableAccess) {
    super(access, {
      id: 'mahjong',
      name: '花灯雀舍 · 四人麻将',
      menu,
      result,
      scores,
      waiting,
    })
    this.stage.onpointerdown = (e) => {
      this.pointer = e.pointerType
    }
    this.stage.onpointerover = (e) => this.preview(e.target)
    this.stage.addEventListener('focusin', (e) => this.preview(e.target))
    this.stage.onpointerout = (e) => {
      if (e.pointerType !== 'touch') this.preview(null)
    }
    this.stage.addEventListener('focusout', () => this.preview(null))
  }
  protected board(t: Table) {
    this.touch = undefined
    return board(t, this.riichi, this.expanded)
  }
  private showWaits(button: HTMLElement, expanded: boolean) {
    this.expanded = expanded
    button.setAttribute('aria-expanded', String(expanded))
    this.stage.querySelector<HTMLElement>('#mj-wait-info')!.hidden = !expanded
  }
  protected cancelSelection() {
    if (this.touch) {
      this.touch.classList.remove('selected')
      this.touch = undefined
      this.preview(null)
      return true
    }
    const toggle = this.stage.querySelector<HTMLElement>('[data-mj="waits"]')
    if (this.expanded && toggle && !this.riichi) {
      this.showWaits(toggle, false)
      return true
    }
    if (!this.riichi) return false
    this.riichi = false
    this.draw()
    return true
  }
  protected resetSelection() {
    this.riichi = false
    this.touch = undefined
  }
  protected changed(t: Table, prev?: Table) {
    if (t.key !== prev?.key || t.number !== prev?.number || !t.play) this.expanded = false
    if (t.play?.step !== prev?.play?.step || t.number !== prev?.number) this.resetSelection()
  }
  protected unchanged(m: Table, prev: Table) {
    // A private vote by another seat must not reset a pending touch or riichi.
    return !!(
      m.play &&
      prev.play &&
      m.play.step === prev.play.step &&
      m.number === prev.number &&
      m.play.choices.length === prev.play.choices.length &&
      m.seats.every(
        (s, i) =>
          s?.control === prev.seats[i]?.control &&
          s?.away === prev.seats[i]?.away &&
          s?.bot === prev.seats[i]?.bot &&
          s?.name === prev.seats[i]?.name
      )
    )
  }
  protected animated(_m: Table, prev?: Table) {
    this.stage.querySelector('.mj-pocket.drawn .mj-tile')?.animate(
      [
        { transform: 'translateY(-12%)', opacity: 0.38 },
        { transform: 'translateY(0)', opacity: 1 },
      ],
      { duration: 180, easing: 'ease-out' }
    )
    if (prev?.play?.claim == null)
      this.stage.querySelector('.mj-tile.last')?.animate(
        [
          { transform: 'scale(1.18)', opacity: 0.55 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        { duration: 170, easing: 'ease-out' }
      )
  }
  private preview(target: EventTarget | null) {
    if (!this.t?.play) return
    const choice =
      target instanceof Element
        ? target.closest<HTMLElement>('.mj-pocket[data-choice], .mj-call[data-choice]')
        : null
    const info = this.stage.querySelector<HTMLElement>('.mj-hint')
    if (!info) return
    info.innerHTML = choice ? hint(this.t, Number(choice.dataset.choice), true) : ''
    info.hidden = !info.innerHTML
    const face = choice?.firstElementChild?.getAttribute('data-face')
    const waits = choice ? waitingAfter(this.t.play.choices, Number(choice.dataset.choice)) : null
    const conflict = (waits ?? this.t.play.waitInfo ?? []).filter((w) => w[2] & 4).map((w) => String(w[0]))
    for (const mark of this.stage.querySelectorAll<HTMLElement>('.mj-river .mj-tile')) {
      mark.classList.toggle('match', face === mark.dataset.face)
      mark.classList.toggle('blocks-ron', !!mark.closest('.side0') && conflict.includes(mark.dataset.face!))
    }
  }

  protected onButton(el: HTMLButtonElement, t: Table) {
    const op = el.dataset.mj
    if (op === 'waits') {
      this.showWaits(el, !this.expanded)
      return true
    }
    if (op === 'riichi' || op === 'cancel-riichi') {
      this.riichi = op === 'riichi'
      this.draw()
      return true
    }
    if (el.dataset.choice === undefined || !t.play) return false
    const idx = Number(el.dataset.choice)
    if (el.classList.contains('mj-pocket') && this.pointer === 'touch' && this.touch !== el) {
      this.touch = el
      this.stage.querySelector('.mj-pocket.selected')?.classList.remove('selected')
      el.classList.add('selected')
      this.preview(el)
      return true
    }
    this.order({ op: 'act', key: t.key, hand: t.number, step: t.play.step, choice: idx })
    return true
  }
}
