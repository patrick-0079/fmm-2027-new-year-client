import { command, isRebinding, keyName, onBindings, textInput } from '../../../src/bindings.ts'
import { onlineTitle } from '../online.ts'
import { icon } from '../tables/panels.ts'
import type { TableAccess } from '../tables/club.ts'
import { available, type Game, type GameId, type GameList } from './catalog.ts'
import { gameIcon } from './icon.ts'
import { content } from './view.ts'
import plaza from './town-plaza.webp'
import market from './town-teahouse.webp'
import dusk from './town-dusk.webp'
import morning from './town-morning.webp'
import './town.css'
import tiles from './tiles.webp'
import aces from './aces.webp'
import frost from './frost.webp'
import estate from './estate.webp'
import './hall.css'

type Access = Pick<TableAccess, 'enter' | 'busy' | 'notify' | 'sound' | 'toggleSound'>

// CSS backgrounds in a closed dialog are normally fetched only on the first
// visible frame. Warm the enabled games after login without delaying play.
const art = { mahjong: tiles, doudizhu: aces, snow: frost, property: estate }
const scenery = { mahjong: market, doudizhu: dusk, property: morning }
function warmArtwork(urls: string[]) {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return
  for (const url of urls) {
    const img = new Image()
    img.fetchPriority = 'low'
    img.src = url
    void img.decode().catch(() => {}) // CSS can retry the network request on open.
  }
}

// The room owns one launcher for the lifetime of an authenticated connection.
// Each game still owns its own lobby, room actions, reconnection and controls.
export class GameHall {
  private button = document.createElement('button')
  private menu = document.createElement('dialog')
  private stop = new AbortController()
  private choices: Game[]
  private cards: HTMLButtonElement[]
  private sound: HTMLButtonElement
  private release?: () => void
  private last?: GameId

  constructor(
    private access: Access,
    private clubs: GameList
  ) {
    const { button, menu } = this
    this.choices = available(clubs)
    button.id = 'games-open'
    button.className = 'glass icon'
    button.type = 'button'
    button.dataset.priority = '3'
    button.innerHTML = gameIcon
    button.setAttribute('aria-haspopup', 'dialog')
    button.setAttribute('aria-controls', 'games-menu')
    button.onclick = () => this.open()
    menu.id = 'games-menu'
    menu.dataset.count = String(this.choices.length)
    menu.setAttribute('aria-labelledby', 'games-title')
    menu.setAttribute('closedby', 'none')
    menu.oncancel = (e) => e.preventDefault()
    menu.innerHTML = content(this.choices)
    const back = menu.querySelector<HTMLButtonElement>('[data-games=back]')!
    this.sound = menu.querySelector<HTMLButtonElement>('[data-games=sound]')!
    this.sound.onclick = () => this.toggleSound()
    back.onclick = () => this.dismiss()
    this.cards = Array.from(menu.querySelectorAll<HTMLButtonElement>('[data-game]'))
    this.cards.forEach((card, i) => {
      const game = this.choices[i]
      card.onclick = () => this.select(game)
      // The three larger backdrops are only needed if the player opens a game.
      const id = game.id
      if (id !== 'snow') {
        const warm = () => {
          card.removeEventListener('pointerenter', warm)
          card.removeEventListener('focus', warm)
          warmArtwork([scenery[id]])
        }
        card.addEventListener('pointerenter', warm)
        card.addEventListener('focus', warm)
      }
    })
    const refresh = () => {
      onlineTitle(button, '小游戏', 'KeyN')
      onlineTitle(back, '返回', 'KeyX')
      this.paintSound()
      this.cards.forEach((card, i) => {
        const g = this.choices[i]
        onlineTitle(card, g.name + ' · ' + g.seats + ' · ' + g.genre, g.shortcut)
        card.querySelector('kbd')!.textContent = keyName(g.shortcut)
      })
    }
    refresh()
    const { signal } = this.stop
    signal.addEventListener('abort', onBindings(refresh), { once: true })
    window.addEventListener('keydown', this.key, { signal, capture: true })
    document.body.append(menu)
    document.getElementById('hud-tools')!.append(button)
    warmArtwork([plaza, ...this.choices.map((g) => art[g.id])])
  }
  get active() {
    return this.menu.open
  }
  private key = (event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      textInput(event) ||
      isRebinding()
    )
      return
    const open = this.menu.open
    if (
      !open &&
      (document.body.matches('.at-door,.at-rink,.at-mahjong,.at-doudizhu,.at-property') ||
        document.querySelector('dialog[open]'))
    )
      return
    const key = command(event)
    const choice = this.choices.find((g) => g.shortcut === key)
    if (open && ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(event.code)) {
      const i = this.cards.findIndex((c) => c === document.activeElement)
      const d = event.code === 'ArrowLeft' || event.code === 'ArrowUp' ? -1 : 1
      const n = this.cards.length
      this.cards[i < 0 ? (d < 0 ? n - 1 : 0) : (i + d + n) % n].focus()
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    if (!choice && key !== 'KeyN' && !(open && (key === 'KeyX' || key === 'KeyM'))) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.repeat) return
    if (choice) this.select(choice)
    else if (!open) this.open()
    else if (key === 'KeyM') this.toggleSound()
    else this.dismiss()
  }
  private open(fromGame = false) {
    if (this.menu.open || this.stop.signal.aborted) return
    if (!fromGame && this.access.busy()) {
      this.access.notify('请先起身、退出拍摄或结束当前互动')
      return
    }
    this.release = this.access.enter()
    this.paintSound()
    this.menu.showModal()
    const i = this.choices.findIndex((g) => g.id === this.last)
    this.cards[Math.max(i, 0)].focus({ preventScroll: true })
  }
  private select(game: Game) {
    const club = this.clubs[game.id]
    if (!club) return
    this.last = game.id
    if (!this.menu.open) {
      club.show()
      return
    }
    // Acquire the child's input suspension before releasing ours. Otherwise
    // pointer lock can be reacquired for a frame between two menus.
    this.menu.close()
    try {
      club.show(() => this.open(true))
    } finally {
      this.release?.()
      this.release = undefined
    }
  }
  private paintSound() {
    const enabled = this.access.sound()
    this.sound.innerHTML = icon(enabled ? 'sound' : 'mute')
    this.sound.setAttribute('aria-pressed', String(enabled))
    onlineTitle(this.sound, enabled ? '关闭声音' : '开启声音', 'KeyM')
  }
  private toggleSound() {
    this.access.toggleSound()
    this.paintSound()
  }
  dismiss() {
    if (!this.menu.open) return
    this.menu.close()
    this.release?.()
    this.release = undefined
    document.getElementById('world')?.focus({ preventScroll: true })
  }
  dispose() {
    this.stop.abort()
    this.dismiss()
    this.button.remove()
    this.menu.remove()
  }
}
