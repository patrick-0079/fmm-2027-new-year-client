import * as T from 'three'
import { GardenSound } from '../.engine/src/audio.ts'
import { Game, neutral } from '../.engine/src/game.ts'
import { sights } from './sights.ts'
import { touchPad } from './pad.ts'
import { drawMap } from '../.engine/src/atlas.ts'
import { seating } from './seated.ts'
import { MIDNIGHT, clamp, zoneAt } from '../.engine/src/rules.ts'
import { isRocket, isSuit, isSupply, type ObjectId } from '../.engine/src/inventory.ts'
import type { Toys } from '../.engine/src/toys.ts'
import { makeShell, shellHeight } from '../.engine/src/shells.ts'
import { photo } from './photo.ts'
import { releaseGraphics } from '../.engine/src/world.ts'
import type { Effect, Player, Pose, Stock, Welcome } from './types.ts'
import { insignia, styleFace, visitor } from './visuals.ts'

// Interpolate remote avatars only. Local physics and the camera run on
// the same frame as the player's inputs, even on a slow connection.
function track(p: Player, at: number) {
  const samples: { pose: Pose; at: number }[] = [{ pose: p, at }]
  const position = new T.Vector3(p.x, p.y, p.z)
  let crouch = Number(p.crouching),
    air = !p.grounded
  let heading = p.yaw + Math.PI,
    speed = 0
  return {
    position,
    get air() {
      return air
    },
    get crouch() {
      return crouch
    },
    get speed() {
      return speed
    },
    get heading() {
      return heading
    },
    add(pose: Pose, at: number) {
      if (at < samples[samples.length - 1].at) return
      samples.push({ pose, at })
      if (samples.length > 6) samples.shift()
    },
    update(now: number, dt: number) {
      const at = now - 110
      while (samples.length > 1 && samples[1].at <= at) samples.shift()
      const a = samples[0],
        b = samples[1] ?? a
      const k = clamp((at - a.at) / Math.max(1, b.at - a.at), 0, 1)
      crouch = Number(a.pose.crouching) * (1 - k) + Number(b.pose.crouching) * k
      air = !(k > 0.5 ? b : a).pose.grounded
      const x = a.pose.x + (b.pose.x - a.pose.x) * k
      const z = a.pose.z + (b.pose.z - a.pose.z) * k
      const dx = x - position.x,
        dz = z - position.z
      const moving = Math.hypot(dx, dz) / Math.max(dt, 0.001)
      const target = moving > 0.04 ? Math.atan2(dx, dz) : a.pose.yaw + Math.PI
      const ease = 1 - Math.exp(-18 * dt)
      heading += Math.atan2(Math.sin(target - heading), Math.cos(target - heading)) * ease
      speed += (Math.min(moving, 6.1) - speed) * ease
      position.set(x, a.pose.y + (b.pose.y - a.pose.y) * k, z)
    },
  }
}

function bindInput(canvas: HTMLCanvasElement, g: Game, signal: AbortSignal) {
  const keys = new Set<string>()
  const allowed = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'Space',
    'KeyC',
    'ShiftLeft',
    'ShiftRight',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
  ])
  let disabled = true,
    jump = false
  const pad = touchPad(
    signal,
    () => !disabled,
    () => {
      jump = true
    }
  )
  let drag: { id: number; x: number; y: number } | null = null
  function clear() {
    pad.clear()
    keys.clear()
    jump = false
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id)
    drag = null
  }
  window.addEventListener('blur', clear, { signal })
  document.addEventListener('visibilitychange', clear, { signal })
  window.addEventListener(
    'keydown',
    (e) => {
      if (disabled || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || !allowed.has(e.code)) return
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,[contenteditable=true]')) return
      e.preventDefault()
      if (e.code === 'Space' && !e.repeat) jump = true
      keys.add(e.code)
    },
    { signal }
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code), { signal })
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (disabled || e.button !== 0 || drag) return
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    },
    { signal }
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || drag.id !== e.pointerId) return
      turn((drag.x - e.clientX) * 0.005, (drag.y - e.clientY) * 0.004)
      drag.x = e.clientX
      drag.y = e.clientY
    },
    { signal }
  )
  canvas.addEventListener(
    'lostpointercapture',
    (e) => {
      if (drag?.id === e.pointerId) drag = null
    },
    { signal }
  )
  function turn(dx: number, dy: number) {
    const yaw = g.yaw + dx
    g.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    g.pitch = clamp(g.pitch + dy, -1.29, 1.374)
  }
  const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b))
  return {
    controls() {
      const touch = pad.read()
      const pressed = jump
      jump = false
      return {
        jump: pressed,
        crouch: keys.has('KeyC') || touch.crouching,
        lookX: 0,
        lookY: 0,
        forward: axis('KeyW', 'KeyS') || touch.forward,
        right: axis('KeyD', 'KeyA') || touch.right,
        sprint: touch.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight'),
      }
    },
    paused(flag: boolean) {
      disabled = flag
      clear()
    },
    update(dt: number) {
      if (!disabled)
        turn(axis('ArrowLeft', 'ArrowRight') * 2.21 * dt, axis('ArrowUp', 'ArrowDown') * 1.53 * dt)
    },
  }
}

export function createScene(
  canvas: HTMLCanvasElement,
  ui: {
    send: (value: string | null) => boolean
    signal: (target: string) => boolean
    tip: (msg: string) => void
  }
) {
  const g = new Game(canvas)
  g.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  g.hideActor = true
  g.teleport(0, 5.45, 0.235, 0.122)
  const life = new AbortController()
  const { signal } = life
  const input = bindInput(canvas, g, signal)
  const seats = seating(g, ui)
  const idle = neutral()
  let lost = false,
    last = performance.now()
  let own: { id: number; look: number } | undefined
  let unpin: (() => void) | undefined
  const guests = new Map<
    number,
    { id: number; actor: ReturnType<typeof visitor>; motion: ReturnType<typeof track> }
  >()
  // Isolate local placement checks, cooldowns and dummy colliders while
  // sharing the renderer’s model cache and recycled fuse buffers.
  const launcher: Toys = Object.assign(Object.create(g.toys), {
    active: [],
    blocks: [],
    onHit: undefined,
    onSound: undefined,
  })
  const audio = new GardenSound()
  const actions = sights(g, audio, ui)
  const photos = photo(canvas, g, ui.tip, () => audio.action('shutter'), input.paused, signal)
  document.addEventListener('visibilitychange', () => audio.focus(!document.hidden), { signal })
  g.toys.onSound = (cue, pan, volume) => audio.toy(cue, pan, volume)
  const starts = new WeakMap<object, number>()
  let sparkEnd = 0,
    snapshotTime = 0

  const hero = g.hero
  window.addEventListener('resize', () => g.resize(), { signal })
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      lost = true
      g.sunlight.release(g.u)
      releaseGraphics(g.scene)
    },
    { signal }
  )
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      g.sunlight.invalidate()
      g.resize()
      lost = false
    },
    { signal }
  )

  function dress(id: number, suit: string) {
    if (!isSuit(suit)) return
    if (id === own?.id) {
      g.pack.suit = suit
      hero.dress(suit)
      styleFace(hero, own.look)
      unpin?.()
      unpin = insignia(hero.root, hero.hand.material, own.look, suit)
    } else guests.get(id)?.actor.dress(suit)
  }
  function leave(id: number) {
    seats.update(id, null)
    guests.get(id)?.actor.dispose()
    guests.delete(id)
  }
  function join(p: Player) {
    if (p.id === own?.id) return
    leave(p.id)
    guests.set(p.id, { id: p.id, actor: visitor(g, p), motion: track(p, snapshotTime) })
    if (p.presence) seats.update(p.id, p.presence)
  }
  let stock: Stock
  let held: ObjectId | null = null
  function select(item: ObjectId | null) {
    held = item
    // The online belt controls one hand. It never mutates solo saves.
    g.pack.select(0)
    g.pack.slots[0] = isSupply(item) && !stock[item] ? null : item
    if (item !== 'camera') photos.reset()
  }
  function setStock(value: Stock) {
    stock = value
    select(held)
  }
  function reset(w: Welcome) {
    for (const id of guests.keys()) leave(id)
    const self = w.players.find((p) => p.id === w.id)
    if (!self) throw new Error('未收到自身角色信息')
    snapshotTime = w.now
    own = { id: self.id, look: self.look }
    g.addDistrict(zoneAt(self.x, self.z))
    g.hideActor = false
    g.teleport(self.x, self.z, self.yaw, -0.106, self.y)
    seats.reset(self.id, w.players)
    g.toys.clear()
    g.spark = 0
    sparkEnd = self.sparkEnd
    g.lamp = self.lantern
    g.festival.rehearsal = w.showAt
    setStock(w.stock)
    dress(w.id, self.suit)
    for (const p of w.players) join(p)
  }
  function snapshot(at: number, states: Pose[]) {
    if (at < snapshotTime) return
    snapshotTime = at
    for (const pose of states) {
      const actor = guests.get(pose.id)
      actor?.motion.add(pose, at)
    }
  }
  function plan(item: string) {
    if (item === 'lantern') return {}
    if (seats.busy) return '先起身再使用吧'
    if (item !== 'snowball' && !isSupply(item)) return '没有这件道具'
    if (item === 'sparkler') return {}
    // Validate against this client's current camera, terrain and colliders.
    // Only draw once the inventory transaction is acknowledged.
    launcher.clear()
    const blocked = launcher.launch(g, item)
    if (blocked) return blocked
    const prop = launcher.active[0]
    const flight = {
      pos: prop.pos.toArray(),
      yaw: prop.yaw,
      velocity: item === 'snowball' ? prop.velocity.toArray() : undefined,
    }
    launcher.clear()
    return { flight, first: g.first, pitch: g.pitch }
  }
  function effect(e: Effect) {
    const { id, item, at, x, y, z, yaw } = e
    if (id === own?.id) {
      g.swing()
      if (item === 'sparkler') {
        // Newer single-player builds also track which hand lit the sparkler.
        if ('ignite' in g && typeof g.ignite === 'function') g.ignite()
        sparkEnd = at + 16_000
      }
      if (item === 'lantern') g.lamp = !!e.lantern
    } else guests.get(id)?.actor.effect(item, at, e.lantern)
    if (item !== 'snowball' && (!isSupply(item) || item === 'sparkler')) return
    // The particle buffer is finite. During bursts reserve room for local
    // effects and bound the work each spectator performs for other players.
    if (id !== own?.id && (g.toys.active.length >= (g.lightMode ? 8 : 14) || document.hidden)) return
    // The stock deduction succeeded. Reuse the original shape, trajectory
    // and particles at the shooter's pose, without sharing single-player cooldowns
    // or introducing a solid collider into anybody else's path.
    const source: Game = Object.assign(Object.create(g), {
      pos: new T.Vector3(x, y, z),
      yaw,
      pitch: e.pitch,
      first: e.first,
      distance: 5.17,
      grounded: true,
      seated: null,
      crouchBlend: Number(e.crouching),
    })
    launcher.clear()
    if (launcher.launch(source, item)) return
    const prop = launcher.active.pop()!
    prop.solid = undefined
    const flight = e.flight
    if (flight) {
      prop.pos.fromArray(flight.pos)
      prop.mesh.position.copy(prop.pos)
      if (isRocket(item)) prop.mesh.position.y += shellHeight(0)
      if (flight.velocity) prop.velocity.fromArray(flight.velocity)
      prop.mesh.rotation.y = prop.yaw = flight.yaw
    }
    const distance = g.pos.distanceTo(prop.pos)
    if (distance < 24)
      audio.toy(item === 'snowball' ? 'throw' : 'fuse', 0, Math.min(1, 3 / Math.max(1, distance)))
    prop.seed = (at + id * 191) >>> 0
    if (isRocket(item)) prop.shell = makeShell(item, prop.yaw, prop.seed, g.reduced, g.lightMode)
    starts.set(prop, at)
    // Toys processes entries in reverse order.
    if (id === own?.id) g.toys.active.push(prop)
    else g.toys.active.unshift(prop)
  }
  function frame(now: number) {
    if (lost || document.hidden || signal.aborted) return
    const t = performance.now(),
      delta = Math.max(0, (t - last) / 1000)
    last = t
    const dt = Math.min(0.086, delta)
    g.adapt(delta)
    if (!own) {
      // The title screen is a separate loop and never changes live room time.
      g.step(dt, idle, MIDNIGHT + 1150 + ((g.time * 1000) % 29_000))
      return
    }
    input.update(dt)
    const controls = input.controls()
    if (seats.busy && (Math.hypot(controls.forward, controls.right) > 0.025 || controls.jump)) seats.release()
    g.spark = Math.max(0, (sparkEnd - now) / 1000)
    const nearest = [...guests.values()]
    for (const { motion } of nearest) motion.update(now, dt)
    nearest.sort(
      (a, b) => a.motion.position.distanceToSquared(g.pos) - b.motion.position.distanceToSquared(g.pos)
    )
    // Keep the path from player to camera clear without moving either one.
    const s = Math.sin(g.yaw),
      c = Math.cos(g.yaw)
    let detailed = 0
    nearest.forEach(({ id, actor, motion }) => {
      const seat = seats.get(id)
      const d2 = seat ? g.pos.distanceToSquared(seat) : motion.position.distanceToSquared(g.pos)
      const dx = motion.position.x - g.pos.x,
        dz = motion.position.z - g.pos.z
      const back = dx * s + dz * c,
        side = Math.abs(dx * c - dz * s)
      const blocksView =
        !g.eyeMode &&
        back > 0.42 &&
        back < g.distance + 1 &&
        Math.abs(motion.position.y - g.pos.y) < 2.1 &&
        side < 1.05 + back * 0.22
      if (seat) actor.root.position.set(seat.x, seat.y - 0.58, seat.z)
      else actor.root.position.copy(motion.position)
      actor.root.rotation.y = seat?.heading ?? motion.heading
      actor.root.visible = d2 < 60 ** 2 && (seat !== undefined || d2 > 0.12) && (!blocksView || !!seat)
      if (actor.root.visible)
        actor.update(
          now,
          dt,
          seat ? 0 : motion.speed,
          (!!seat && d2 < 11 ** 2) || (d2 < 20 ** 2 && detailed++ < (g.lightMode ? 8 : 16)),
          !seat && motion.air,
          seat ? 0 : motion.crouch,
          !!seat
        )
    })
    for (const prop of g.toys.active) {
      const at = starts.get(prop)
      if (at != null && prop.id !== 'snowball') prop.age = Math.max(0, (now - at) / 1000 - dt)
    }
    const festival = g.step(dt, controls, now)
    photos.finishFrame()
    seats.refresh()
    actions.refresh()
    audio.frame(g, festival.seconds, dt)
    const labels: { x: number; y: number; w: number }[] = []
    for (const { actor } of nearest) actor.project(labels)
  }
  return {
    join,
    leave,
    reset,
    snapshot,
    effect,
    dress,
    frame,
    setStock,
    rename(id: number, name: string) {
      guests.get(id)?.actor.rename(name)
    },
    wave(id: number, at: number) {
      if (id === own?.id) g.wave = 0.86
      else guests.get(id)?.actor.wave(at)
    },
    paused: input.paused,
    plan,
    map() {
      drawMap(g)
    },
    locate(id: number) {
      return seats.get(id) ?? (own?.id === id ? g.pos : guests.get(id)?.motion.position)
    },
    interact() {
      if (document.getElementById('sit')?.hidden) actions.activate()
      else seats.interact()
    },
    gesture: actions.receive,
    presence: seats.update,
    controls() {
      // Leave the last standing point in the relay. A disconnect releases the
      // seat, so reconnecting cannot put someone inside the furniture collider.
      const p = g.seated ? g.standAt : g.pos
      return {
        x: +p.x.toFixed(3),
        y: +p.y.toFixed(3),
        z: +p.z.toFixed(3),
        yaw: +g.yaw.toFixed(5),
        grounded: g.grounded,
        crouching: g.crouching,
      }
    },
    toggleSound: () => audio.toggle(),
    camera() {
      g.first = !g.first
    },
    show(showAt: number) {
      g.festival.rehearsal = showAt
    },
    select,
    photos,
    dispose() {
      input.paused(true)
      life.abort()
      if (audio.enabled) audio.toggle()
      for (const id of guests.keys()) leave(id)
      unpin?.()
      g.sunlight.release(g.u)
      releaseGraphics(g.scene)
      g.renderer.dispose()
    },
  }
}
