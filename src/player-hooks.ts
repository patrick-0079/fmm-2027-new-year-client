import type { Game } from './game.ts'
import type { Collection } from './core/collection.ts'
import { bodyFor } from './avatar-models.ts'
import { emptyCarry, publicDress, readCommand, type Player } from './core/events.ts'
import type { HooksBus } from './core/hooks.ts'
import { updatePlayer, type ActorUpdate } from './core/players.ts'
import { readProfile, type Profile, type Stock } from './core/profile.ts'
import { withinReach } from './core/seats.ts'

// Registrations apply to game actions only. A snapshot does not replay rewards,
// sounds, dialogue, receipts or outbound commands.
export function playerHooks(g: Game, bus: HooksBus, onProfileChange?: () => void, onProgress?: () => void) {
  const state = g.session
  const me = () => state.roster.get(state.actor)!
  function current(): Player {
    return { ...me(), hand: g.pack.hand, dress: publicDress(g.wardrobe.worn()) }
  }
  function canSit(key: string, position = g.play.pose()) {
    if (!position || !position.grounded) return false
    const seat = g.play.seat(key)
    return !!seat && !state.occupied(key) && withinReach(seat, position, g.away, 0.1)
  }
  bus.canApply = (candidate) => {
    if (candidate.type === 'sit') return canSit(candidate.key)
    if (candidate.type !== 'dress') return true
    const e = readCommand(candidate)
    return (
      e?.type === 'dress' &&
      e.dress.badge === g.wardrobe.badge &&
      g.wardrobe.permits(e.dress.look) &&
      (g.wardrobe.permissions?.canDress(e.dress) ?? true) &&
      !g.modelProblem(e.dress.form)
    )
  }
  const propose = (next: typeof g.wardrobe.state) => {
    // Wearing an outfit is an account change even in the private meadow.
    // The request carries no camera, map or position data.
    return state.dispatch({ type: 'dress', dress: g.wardrobe.worn(next) })
  }
  function refresh() {
    g.wardrobe.propose = bus.handles('dress') ? propose : undefined
    g.cancelSeat = bus.handles('sit') ? () => bus.cancelPending('sit') : undefined
  }
  const handle: HooksBus['handle'] = (name, fn) => {
    const stop = bus.handle(name, fn)
    refresh()
    return () => {
      stop()
      refresh()
    }
  }
  function setSelf(patch: Omit<ActorUpdate, 'tripod' | 'visible'>) {
    if (g.away) return false
    if (!patch || typeof patch !== 'object' || 'tripod' in patch || 'visible' in patch) return false
    const prev = current()
    const next = updatePlayer(state.actor, prev, patch, state.time)
    if (!next?.visible || !next.dress) return false
    const pose = patch.pose
    if (pose && !g.acceptsPose(pose, bodyFor(next.dress.form))) return false
    if (!pose && g.modelProblem(next.dress.form)) return false
    if (
      next.dress.badge !== g.wardrobe.badge ||
      !g.wardrobe.permits(next.dress.look) ||
      (g.wardrobe.permissions && !g.wardrobe.permissions.canDress(next.dress))
    )
      return false
    const seat = next.seat && g.play.catalog.seats.get(next.seat)
    if (
      next.seat &&
      (!seat ||
        (next.seat !== prev.seat && state.occupied(next.seat)) ||
        !withinReach(seat, pose ?? g.play.pose()!, false, 0.15))
    )
      return false
    if (!g.pack.hold(next.hand)) return false
    if (patch.dress) bus.cancelPending('dress')
    if (pose || patch.seat !== undefined) bus.cancelPending('sit')
    const resit = !!pose || prev.seat !== next.seat || !!patch.dress
    if (resit) g.leaveSeat()
    if (patch.dress) g.wardrobe.commit({ ...g.wardrobe.state, ...next.dress }, true)
    if (pose) g.correctPose(pose)
    if (resit && seat) g.sit(seat)
    state.replacePlayer(next)
    g.play.adopt(next.carry)
    return true
  }
  function resetPlayer() {
    bus.cancelPending()
    g.leaveSeat()
    g.tripod.clear()
    g.toys.clear()
    g.wonders.clear(true)
    g.play.resetTrials()
    g.halt()
    onProfileChange?.()
  }
  function useProfile(profile: Profile) {
    const next = readProfile(profile)
    if (!next || g.away || g.modelProblem(next.dress.form))
      throw Error('Invalid or obstructed player profile')
    const previous = current()
    const release = g.pack.mount(profile, g.pieces)
    if (!release) throw Error('A temporary profile is already in use')
    const before = g.play.pose()!
    resetPlayer()
    state.replacePlayer({ ...current(), seat: null, tripod: null, carry: emptyCarry() })
    g.play.adopt(me().carry, true)
    let active = true
    return () => {
      if (!active) return
      active = false
      if (g.away) g.travel()
      release()
      resetPlayer()
      if (!g.correctPose(before)) g.home()
      const seat = previous.seat && g.play.catalog.seats.get(previous.seat)
      const restored = seat && !state.occupied(seat.key) && withinReach(seat, g.pos) ? seat : undefined
      if (restored) g.sit(restored)
      state.replacePlayer({ ...previous, tripod: null, seat: restored?.key ?? null })
      g.play.adopt(previous.carry, true)
    }
  }
  return {
    handle,
    setSelf,
    useProfile,
    guardDress(fn: () => string) {
      g.wardrobe.wearProblem = fn
      return () => {
        if (g.wardrobe.wearProblem === fn) g.wardrobe.wearProblem = undefined
      }
    },
    readCollection: () => g.pack.readCollection(g.pieces),
    restoreCollection: (value: Partial<Collection>) => {
      if (!g.pack.temporary || !g.pack.restoreCollection(value, g.pieces)) return false
      onProgress?.()
      return true
    },
    setStock: (stock: Stock) => g.pack.setStock(stock),
    readStock: () => g.pack.readStock(),
    wave: () => !g.privateMeadow && !g.play.inputBlocked && state.dispatch({ type: 'gesture', kind: 'wave' }),
    // An optional host can ask for a particular seat after a contested claim.
    requestSeat: (key: string | null) => {
      if (g.privateMeadow || g.play.inputBlocked) return false
      if (key === null) {
        bus.cancelPending('sit')
        g.stand()
        return true
      }
      return !g.seated && canSit(key) && state.dispatch({ type: 'sit', key })
    },
  }
}
