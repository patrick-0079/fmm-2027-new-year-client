import type { Game } from '../.engine/src/game.ts'
import type { Player, Presence } from './types.ts'
import { Seats } from './seats.ts'

type Hooks = { send: (value: string | null) => boolean; tip: (message: string) => void }

export function seating(game: Game, ui: Hooks) {
  const seats = new Seats()
  const button = document.getElementById('sit') as HTMLButtonElement
  const label = document.getElementById('seatLabel')!
  const meter = document.getElementById('seatCount')!
  let self = 0
  let wanted: string | null = null
  function release() {
    if (!wanted && !game.seated) return
    wanted = null
    game.stand()
    seats.update(self, null)
    ui.send(null)
  }
  function take(key: string) {
    if (ui.send(key)) wanted = key
  }
  function interact() {
    if (!self) return
    if (wanted || game.seated) return release()
    const choice = seats.near(game.pos, game.yaw)
    if (!choice) return
    if (!game.grounded) return ui.tip('落地后再坐吧')
    if (!choice.slot) return ui.tip('这里已经坐满啦')
    take(choice.slot.key)
  }
  function update(id: number, presence: Presence) {
    seats.update(id, presence)
    if (id !== self || !presence || presence.value !== wanted) return
    const seat = seats.get(self)
    const choice = seats.choose(wanted, game.pos)
    if (!choice || !game.grounded) return release()
    if (seat) {
      if (!game.seated) game.sit(seat)
      return
    }
    // A different user chose the same slot while this packet was in flight.
    // Retry a free neighbour on this piece of furniture only, never a queue.
    if (choice.slot) return take(choice.slot.key)
    release()
    ui.tip('这里已经坐满啦')
  }
  function refresh() {
    const selected = game.seated ? seats.get(self) : null
    const choice = selected ? seats.choose(selected.key, game.standAt) : seats.near(game.pos, game.yaw)
    button.hidden = !choice
    if (!choice) return
    const full = !choice.slot && !selected && !wanted
    const title = selected ? '起身' : wanted ? '取消入座' : full ? '已坐满' : choice.anchor.title
    const count = choice.used + '/' + choice.total
    if (label.textContent !== title) label.textContent = title
    if (meter.textContent !== count) meter.textContent = count
    button.disabled = full
    if (button.dataset.target !== choice.anchor.id) button.dataset.target = choice.anchor.id
    if (button.dataset.state !== title) button.dataset.state = title
  }
  return {
    get: (id: number) => seats.get(id),
    update,
    interact,
    refresh,
    release,
    reset(id: number, players: Player[]) {
      self = id
      wanted = null
      game.stand()
      seats.reset(players)
      refresh()
    },
    get busy() {
      return !!wanted || !!game.seated
    },
  }
}
