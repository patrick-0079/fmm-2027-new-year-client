import * as T from 'three'
import { player } from '../.engine/src/actors.ts'
import { heart, star, model, SOFT, LIGHT, type Part } from '../.engine/src/blocks.ts'
import { isSuit, outfits, type Suit } from '../.engine/src/inventory.ts'
import { signature } from '../.engine/shared/looks.ts'
import { tint, blockMaterial, color3 } from '../.engine/src/lighting.ts'
import type { Game } from '../.engine/src/game.ts'
import type { Player } from './types.ts'

const colors = [
  0x18c5cd, 0xff6443, 0x9563fb, 0xffbf25, 0x3084fa, 0xf53681, 0x39c881, 0xad315d, 0x898ffe, 0x038397,
  0xee8937, 0x6da62e,
]
export function lookColor(look: number) {
  return '#' + colors[look % colors.length].toString(16).padStart(6, '0')
}

const hairColors = [
  0x624758, 0x594d76, 0x547a97, 0x9d72c0, 0xbb744d, 0x8d5d51, 0xedbd71, 0x66b9b4, 0x96b5ed, 0xd0c1e7,
  0xe4946c, 0xe2d5bc,
]
const eyeColors = [0x237f96, 0x9c542e, 0x783db3, 0x277256, 0x325aa0, 0xab356a, 0x975968, 0xa37116]
function hairColor(look: number) {
  if (look === signature) return 0xff91af
  return hairColors[(look * 7 + Math.floor(look / 12) * 3) % hairColors.length]
}
function eyeColor(look: number) {
  return eyeColors[(Math.floor(look / 96) + Math.floor(look / 12)) % eyeColors.length]
}

// Colour just the private head geometry after dress() rebuilds it. The single-
// player actor and the hostess keep their original palette and heterochromia.
const styled = new WeakSet<T.BufferGeometry>()
export function styleFace(rig: ReturnType<typeof player>, look: number) {
  if (look === signature) return
  const face = rig.starClip.parent
  if (!(face instanceof T.Mesh) || styled.has(face.geometry)) return
  const hair = hairColor(look)
  const iris = eyeColor(look)
  const palette = new Map<number, number[]>([
    [0xff91af, color3(hair)],
    [0xf27c9d, color3(tint(hair, 0.86))],
    [0xce5477, color3(tint(hair, 0.63))],
    ...[0xff9db7, 0xff99b2, 0xff99b3].map((n) => [n, color3(tint(hair, 1.12))] as const),
    ...[0x72a729, 0xdb2358].map((n) => [n, color3(iris)] as const),
    ...[0x455b1d, 0x9a1646].map((n) => [n, color3(tint(iris, 0.58))] as const),
    ...[0xbad83f, 0xff5783].map((n) => [n, color3(tint(iris, 1.48))] as const),
  ])
  const paint = face.geometry.getAttribute('paint')
  for (let i = 0; i < paint.count; i++) {
    const source =
      (Math.round(paint.getX(i) * 255) << 16) |
      (Math.round(paint.getY(i) * 255) << 8) |
      Math.round(paint.getZ(i) * 255)
    const color = palette.get(source)
    if (color) paint.setXYZ(i, color[0], color[1], color[2])
  }
  paint.needsUpdate = true
  styled.add(face.geometry)
}

const badges = [
  star,
  heart,
  ['..###..', '.###...', '###....', '###....', '###...#', '.#####.', '..###..'],
  ['...#...', '..###..', '.##.##.', '##...##', '.##.##.', '..###..', '...#...'],
  ['.##.##.', '#######', '.#####.', '...#...', '..###..', '..###..', '...#...'],
  ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'],
  ['...#...', '.#.#.#.', '#######', '#######', '.#####.', '.......', '.#####.'],
  ['.##.##.', '#..#..#', '#..#..#', '.#####.', '..###..', '.#...#.', '#.....#'],
]
// Scarf tails use the same weave on both sides, even under a cloak or fox tail.
const patterns = [
  ['####', '....', '....', '####'],
  ['##..', '##..', '..##', '..##'],
  ['#...', '.#..', '..#.', '...#'],
  ['#..#', '.##.', '....', '....'],
  ['#..#', '#..#', '#..#', '#..#'],
  ['.#..', '####', '.#..', '.#..'],
  ['#...', '....', '..#.', '....'],
  ['.##.', '#..#', '#..#', '.##.'],
]
function scarf(p: Part, look: number, suit: Suit) {
  const yarn = colors[look % 12]
  const weave = patterns[Math.floor(look / 12) % 8]
  const mark = badges[Math.floor(look / 96)]
  const dark = tint(yarn, 0.47)
  const snow = 0xfff7de
  p.box(0, 1.175, 0, 0.596, 0.121, 0.406, yarn, SOFT)
  p.box(0, 1.125, 0, 0.612, 0.035, 0.414, dark, SOFT)
  for (const side of [1, -1]) {
    const back = side < 0
    const z = !back ? 0.223 : suit === 'forest' ? -0.521 : suit === 'nova' ? -0.464 : -0.233
    const fox = back && suit === 'ember'
    const x = fox ? -0.18 : 0.152 * side
    p.box(x, 0.914, z, 0.152, 0.474, 0.056, yarn, SOFT)
    p.glyph([...weave, ...weave, ...weave], x, 0.917, z + side * 0.032, 0.035, 0.014, snow)
    for (let i = -1; i <= 1; i++) p.box(x + i * 0.052, 0.657, z, 0.035, 0.058, 0.046, dark)
    const size = back && !fox ? 0.246 : 0.174
    const pin = fox ? -0.18 : -0.1 * side
    const y = fox ? 0.935 : back ? 0.911 : 1.02
    if (z < -0.4) p.box(x, 1.113, (z - 0.2) / 2, 0.152, 0.074, -z - 0.2, yarn, SOFT)
    p.box(pin, y, z, size + 0.032, size + 0.032, 0.055, yarn, SOFT)
    p.box(pin, y, z + side * 0.032, size, size, 0.023, dark)
    p.glyph(mark, pin, y, z + side * 0.051, size / 8, 0.02, snow, LIGHT)
  }
}

// A single mesh per identity. The material belongs to the actor, not the scarf.
export function insignia(root: T.Object3D, material: T.Material, look: number, suit: Suit) {
  const mesh = model(material, (p) => scarf(p, look, suit))
  root.add(mesh)
  return () => {
    mesh.removeFromParent()
    mesh.geometry.dispose()
  }
}

function distantBody(p: Part, suit: Suit, look: number) {
  const { fabric, trim, hem } = outfits[suit]
  p.box(0, 1.56, 0, 0.65, 0.592, 0.55, hairColor(look), SOFT)
  p.box(0, 1.437, 0.27, 0.485, 0.318, 0.045, 0xffd5b6, SOFT)
  p.box(0, 1.82, 0, 0.682, 0.068, 0.55, 0xfff6e6)
  p.box(0, 0.957, 0, 0.467, 0.56, 0.317, fabric, SOFT)
  p.box(0, 0.7, 0, 0.53, 0.16, 0.344, hem, SOFT)
  for (const k of [-1, 1]) {
    p.box(0.119 * k, 1.456, 0.297, 0.081, 0.113, 0.041, look === signature ? 0x653448 : eyeColor(look))
    p.box(0.107 * k, 0.346, 0, 0.179, 0.614, 0.197, 0xfff6e6)
    p.box(0.107 * k, 0.083, 0.017, 0.198, 0.155, 0.234, trim)
    p.box(0.331 * k, 1.008, 0, 0.182, 0.507, 0.193, fabric, SOFT)
    if (suit === 'bunny' || suit === 'ember')
      p.box(k * 0.21, 1.931, 0, 0.164, suit === 'bunny' ? 0.714 : 0.364, 0.177, fabric)
  }
  if (suit === 'nova' || suit === 'forest') {
    p.box(0, 1.836, 0, 0.864, 0.137, 0.81, trim)
    p.box(0, 1.98, 0, 0.517, suit === 'nova' ? 0.45 : 0.2, 0.526, fabric)
  }
  scarf(p, look, suit)
}

// Keep the full animated actor only for neighbours. Its private camera is never
// attached to the real camera; first-person hands stay outside the scene.
export function visitor(g: Game, data: Player) {
  let suit: Suit = isSuit(data.suit) ? data.suit : 'berry'
  const label = document.createElement('span')
  label.className = 'player-label'
  label.dataset.player = String(data.id)
  label.textContent = data.nickname
  label.hidden = true
  label.style.cssText = 'position:fixed;pointer-events:none;transform:translate(-50%,-100%)'
  label.style.setProperty('--look', lookColor(data.look))
  document.body.append(label)
  const root = new T.Group()
  const mat = blockMaterial(g.u, true)
  g.scene.add(root)
  let far: T.Mesh | undefined
  let rig: ReturnType<typeof player> | undefined
  let unpin: (() => void) | undefined
  const anchor = new T.Vector3()
  let waveEnd = 0,
    sparkEnd = data.sparkEnd,
    strikeAt = -Infinity,
    lantern = data.lantern
  function removeRig() {
    if (!rig) return
    unpin?.()
    rig.root.removeFromParent()
    // releaseGraphics would also dispose the map's shared uniform textures.
    rig.root.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose()
    })
    rig.hand.geometry.dispose()
    rig.hand.material.dispose()
    rig = undefined
    unpin = undefined
  }
  function removeFar() {
    far?.removeFromParent()
    far?.geometry.dispose()
    far = undefined
  }
  function dress(next: string) {
    if (!isSuit(next) || next === suit) return
    suit = next
    removeFar()
    if (rig) {
      rig.dress(suit)
      styleFace(rig, data.look)
      unpin?.()
      unpin = insignia(rig.root, mat, data.look, suit)
    }
  }
  function update(
    now: number,
    dt: number,
    speed: number,
    nearby: boolean,
    air: boolean,
    crouch: number,
    seated: boolean
  ) {
    if (nearby) {
      removeFar()
      if (!rig) {
        rig = player(g.scene, new T.Camera(), g.u)
        root.add(rig.root)
        rig.wreath.visible = rig.starClip.visible = rig.flowers.visible = false
        rig.dress(suit)
        styleFace(rig, data.look)
        unpin = insignia(rig.root, mat, data.look, suit)
      }
      const age = (now - strikeAt) / 383
      rig.carry(lantern ? 'lantern' : null, lantern)
      rig.update(
        dt,
        now / 1000,
        speed,
        air,
        seated,
        false,
        1,
        -1,
        now < sparkEnd,
        Math.min(1, Math.max(0, waveEnd - now) / 500),
        g.reduced,
        crouch,
        age >= 0 && age < 1 ? age : 0
      )
    } else {
      removeRig()
      if (!far) {
        far = model(mat, (p) => distantBody(p, suit, data.look))
        root.add(far)
      }
      far.position.y = g.reduced ? 0 : Math.abs(Math.sin(now / 130)) * Math.min(0.06, speed * 0.016)
    }
  }
  let w = 20 + Array.from(data.nickname).length * 7
  function project(labels: { x: number; y: number; w: number }[]) {
    if (g.selfie || !rig || !root.visible || labels.length >= 6) {
      label.hidden = true
      return
    }
    anchor.copy(root.position)
    anchor.y += suit === 'bunny' || suit === 'nova' ? 2.68 : 2.34
    anchor.project(g.camera)
    const x = Math.round(((1 + anchor.x) * innerWidth) / 2)
    const y = Math.round(((1 - anchor.y) * innerHeight) / 2)
    label.hidden =
      Math.abs(anchor.z) >= 1 ||
      x < w ||
      x > innerWidth - w ||
      y < 96 ||
      y > innerHeight - 90 ||
      labels.some((p) => Math.abs(p.x - x) < p.w + w && Math.abs(p.y - y) < 34)
    if (!label.hidden) {
      labels.push({ x, y, w })
      label.style.left = x + 'px'
      label.style.top = y + 'px'
    }
  }
  return {
    root,
    update,
    dress,
    project,
    rename(name: string) {
      label.textContent = name
      w = 20 + Array.from(name).length * 7
    },
    wave(at: number) {
      waveEnd = at + 860
    },
    effect(item: string, at: number, light?: boolean) {
      strikeAt = at
      if (item === 'lantern') lantern = !!light
      if (item === 'sparkler') sparkEnd = at + 16_000
    },
    dispose() {
      removeRig()
      removeFar()
      mat.dispose()
      root.removeFromParent()
      label.remove()
    },
  }
}
