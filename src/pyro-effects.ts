import { ballistics } from './core/pyro.ts'
import { color3 } from './lighting.ts'
import { seeded, smooth } from './rules.ts'
import type { Game } from './game.ts'
import type { Display, Launcher } from './inventory.ts'
import type { PyroProp } from './toys.ts'
const aqua = color3(0x61f8f5),
  blue = color3(0x729cff),
  pearl = color3(0xfff9ce),
  gold = color3(0xffb43b),
  pink = color3(0xff728e),
  lavender = color3(0xda8cff)
const rainbow = [aqua, pink, gold, pearl, blue, lavender]
const tau = Math.PI * 2
const ease = (t: number) => 1 - Math.exp(-5 * t)

export function spin(t: number) {
  const ramp = Math.min(Math.max(0, t), 0.96)
  return 6 * ramp * ramp + 12 * Math.max(0, t - 0.96)
}

// Reconstruct recent emissions directly from the fuse time. No timer callbacks,
// particle allocations or catch-up loops after a tab has been in the background.
export function displayParticles(g: Game, q: PyroProp, id: Display, t: number, load: number) {
  const { x, y, z } = q.pos
  const c = Math.cos(q.yaw),
    s = Math.sin(q.yaw)
  const density = g.reduced ? 0.18 : g.lightEffects ? 0.53 : 1
  const n = Math.round(33 * density * (load > 4 ? 0.75 : 1))
  const head = Math.floor(t * n)
  const length = g.reduced ? 1 : g.lightEffects || g.effectLevel === 1 || load >= 5 ? 2 : 3
  const duration = id === 'lotus' ? 5.12 : 4.78
  const spinRate = g.reduced ? 0.17 : 1
  if (id === 'pinwheel') q.mesh.children[0].rotation.z = spin(Math.min(t, duration)) * spinRate
  if (id === 'spiral') q.mesh.rotation.y = q.yaw + Math.min(t, duration) * 6.12 * spinRate
  function mote(u: number, v: number, w: number, colour: number[], size: number, a: number) {
    if (v < 0) return
    g.details.dot(x + c * u + s * w, y + v, z + c * w - s * u, size, colour, a)
  }
  for (let i = head; i >= Math.max(0, head - Math.ceil(n * 1.24)); i--) {
    const born = i / n
    if (born > duration) continue
    const random = seeded(q.seed + i * 11987)
    const age = t - born
    if (id === 'fan') {
      for (let k = -3; k <= 3; k++) {
        const phase = born % 1.59
        if (phase < Math.abs(k) * 0.109 || phase > 1.28 + Math.abs(k) * 0.062) continue
        const v = 7.77 + random() * 2.077
        const a = k * 0.261 + (random() - 0.5) * 0.11
        const hue = Math.abs(k) === 3 ? blue : Math.abs(k) === 2 ? aqua : k ? gold : pearl
        const zShift = random() * 0.814 - 0.407
        for (let j = 0; j < length; j++) {
          const f = age - j * 0.022
          if (f < 0) continue
          const r = (1 - Math.exp(-1.57 * f)) * 0.638 * v
          mote(
            k * 0.14 + Math.sin(a) * r,
            0.58 - 0.048 * Math.abs(k) + f * (v * Math.cos(a) - 7.22 * f),
            f * zShift,
            j ? hue : i % 6 ? hue : pearl,
            0.145 - j * 0.029,
            (1 - smooth(0.464, 0.89, f)) * (1 - j * 0.21)
          )
        }
      }
    } else if (id === 'waterfall') {
      for (let k = -5; k <= 5; k++) {
        const dx = k * 0.135 + (random() - 0.5) * 0.065
        const speed = 0.46 + random() * 0.98
        const drift = random() * 0.462 - 0.231
        const flutter = random()
        for (let j = 0; j < length; j++) {
          const f = age - j * 0.027
          if (f < 0) continue
          const h = 1.788 - f * (speed + 3.94 * f)
          if (h < 0) {
            const a = f - (Math.sqrt(speed * speed + 28.18) - speed) / 7.88
            if (j === 0 && a > 0 && a < 0.329)
              mote(
                dx + drift * a,
                a * (1.08 - 3.21 * a),
                (0.4 + flutter) * a,
                i % 4 ? blue : pearl,
                0.083,
                1 - a / 0.329
              )
            continue
          }
          mote(
            dx + drift * f,
            h,
            (flutter - 0.45) * f * 0.66,
            i % 5 === 0 ? aqua : i % 3 === 0 ? blue : pearl,
            0.104 - j * 0.014,
            (1 - 0.26 * j) * (0.712 + 0.28 * flutter)
          )
        }
      }
    } else if (id === 'lotus') {
      const beat = born % 1.782
      const turn = Math.floor(born / 1.782) * 0.374
      const ring = Math.floor(beat / 0.467)
      if (ring === 3) continue
      for (let k = 0; k < 8; k++) {
        const a = (k * tau) / 8 + turn + ring * 0.393 + random() * 0.06
        const speed = 5.392 + ring * 1.129 + random() * 0.464
        for (let j = 0; j < length; j++) {
          const f = age - j * 0.028
          if (f < 0 || f > 1.057) continue
          const r = 0.171 + (1.83 - ring * 0.453) * Math.sin(Math.PI * f * 0.961)
          const h = 0.217 + f * (speed - f * 6.94)
          mote(
            r * Math.cos(a),
            h,
            r * Math.sin(a),
            ring === 2 ? gold : j === 0 && k % 2 ? pearl : ring === 0 ? pink : lavender,
            0.155 - j * 0.023,
            (1 - 0.218 * j) * (1 - smooth(0.579, 1.06, f))
          )
        }
      }
    } else if (id === 'pinwheel') {
      for (let k = 0; k < 6; k++) {
        const a = spin(born) * spinRate + (k * tau) / 6
        const ux = Math.cos(a),
          uy = Math.sin(a)
        const vel = 1.584 + random() * 2.746
        const front = 0.08 + random() * 0.478
        for (let j = 0; j < length; j++) {
          const f = age - j * 0.023
          if (f < 0 || f > 0.783) continue
          const tangent = f * vel
          const r = 0.463 + 0.77 * f
          mote(
            ux * r - uy * tangent,
            0.901 + uy * r + ux * tangent - f * f * 3.89,
            0.163 + front * f,
            f < 0.051 ? pearl : k % 2 ? pink : gold,
            0.154 - j * 0.029,
            (1 - j * 0.22) * (1 - smooth(0.274, 0.688, f))
          )
        }
      }
    } else {
      for (let k = 0; k < 2; k++) {
        const a = born * 6.12 * spinRate + k * Math.PI
        const v = 5.687 + random() * 0.74
        for (let j = 0; j < length + 1; j++) {
          const f = age - j * 0.014
          if (f < 0 || f > 1.192) continue
          const radius = 0.223 + 0.842 * f + 0.036 * Math.sin(i * 25)
          mote(
            Math.cos(a) * radius,
            0.417 + f * (v - 2.713 * f),
            -Math.sin(a) * radius,
            k === 0 ? (i % 5 ? lavender : pink) : i % 5 ? aqua : pearl,
            0.239 - j * 0.046,
            (1 - 0.174 * j) * (1 - smooth(0.716, 1.19, f))
          )
        }
        if (!g.reduced && age < 0.71) {
          const a2 = a - 0.18
          const r = 0.4 + age * 1.86
          mote(
            Math.cos(a2) * r,
            0.38 + age * (5.46 - 5.851 * age),
            -Math.sin(a2) * r,
            pearl,
            0.084,
            1 - age / 0.71
          )
        }
      }
    }
  }
  return t < duration + 1.245
}

export const projectiles = {
  stardust: { ...ballistics.stardust, colour: gold, body: 0xffcb54 },
  meteor: { ...ballistics.meteor, colour: aqua, body: 0x86f5ff },
  confetti: { ...ballistics.confetti, colour: pink, body: 0xff82b6 },
  mic: { ...ballistics.mic, colour: lavender, body: 0xff76ac },
  foxwand: { ...ballistics.foxwand, colour: gold, body: 0xff904c },
  tidefan: { ...ballistics.tidefan, colour: gold, body: 0xff6836 },
  skywriter: { ...ballistics.skywriter, colour: blue, body: 0x93fff9 },
  snap: { ...ballistics.snap, colour: pearl, body: 0xffe9a9 },
  treasure: { ...ballistics.treasure, colour: gold, body: 0xfc4543 },
} as const

export function tracer(g: Game, q: PyroProp, id: Launcher) {
  const { x, y, z } = q.pos,
    v = q.velocity
  const palette = projectiles[id]
  g.details.dot(x, y, z, id === 'meteor' ? 0.633 : 0.386, pearl, 0.866)
  const count = g.reduced ? 4 : g.effectLevel === 2 ? 7 : id === 'meteor' ? 27 : 12
  for (let j = 0; j < count; j++) {
    const f = j / count
    const a = (id === 'meteor' ? 0.178 : 0.114) * f
    if (a > q.age) break
    g.details.dot(
      x - a * v.x,
      y - a * v.y,
      z - a * v.z,
      (1 - f * 0.672) * 0.324,
      j % 4 ? palette.colour : pearl,
      1 - f
    )
    if (!g.reduced && !g.effectLevel && j % 2 === 0) {
      g.details.dot(
        x - a * v.x + f * 0.225 * Math.sin(4 * j),
        y - a * v.y - f * 0.23,
        z - a * v.z + f * 0.273 * Math.cos(4 * j),
        0.09,
        id === 'meteor' ? blue : pink,
        1 - f
      )
    }
  }
}

export function handBurst(g: Game, q: PyroProp, id: Launcher) {
  const { x, y, z } = q.pos
  const t = q.age
  const dx = Math.cos(q.yaw),
    dz = -Math.sin(q.yaw)
  const v = q.velocity
  const l = 1 / Math.max(0.01, v.length())
  // The plane is perpendicular to the shot, even when aimed steeply upwards.
  const ux = -v.y * dz * l,
    uy = (v.z * -dx + v.x * dz) * l,
    uz = v.y * dx * l
  const r = ease(t) * Math.min(1, Math.max(0.22, q.distance * 0.169))
  const fade = 1 - smooth(0.355, 1.138, t)
  const n = g.reduced ? 32 : g.lightEffects ? 90 : 160
  if (id === 'confetti') {
    const rnd = seeded(q.seed)
    for (let i = 0; i < (g.reduced ? 18 : g.lightEffects ? 51 : 90); i++) {
      const a = rnd() * tau
      const k = (0.362 + rnd() * 2.329) * t
      const h = (1.543 + rnd() * 3.36) * t - 4.111 * t * t
      const swing = g.reduced ? 0 : 0.083 * Math.sin(11 * t + i)
      const px = x + Math.cos(a) * k + swing,
        py = y + h,
        pz = z + Math.sin(a) * k
      if (py < q.pos.y - 2) continue
      g.details.dot(
        px,
        py,
        pz,
        0.049 + 0.058 * Math.abs(Math.cos(t * 7 + i)),
        rainbow[i % 6],
        1 - smooth(0.52, 1.39, t),
        3
      )
      if (i % 3 === 1 && !g.reduced) g.details.dot(px, py - 0.071, pz, 0.07, rainbow[i % 6], 0.86 * fade, 3)
    }
    return t < 1.396
  }
  const star = id === 'stardust'
  const sides = star ? 10 : 2
  for (let i = 0; i < n; i++) {
    const f = (i * sides) / n
    const segment = Math.floor(f),
      k = f - segment
    const a = Math.PI / 2 - segment * Math.PI * 0.2
    const r1 = (segment % 2 ? 0.857 : 2.113) * r,
      r2 = (segment % 2 ? 2.113 : 0.857) * r
    const u = star
      ? (1 - k) * Math.cos(a) * r1 + k * Math.cos(a - Math.PI * 0.2) * r2
      : Math.cos(k * tau) * (segment ? 2.59 : 1.66) * r
    const w = star
      ? (1 - k) * Math.sin(a) * r1 + k * Math.sin(a - Math.PI * 0.2) * r2
      : Math.sin(k * tau) * (segment ? 0.918 : 1.826) * r + u * (segment ? 0.43 : -0.25)
    const col = star ? (i % 5 ? gold : pearl) : i % 5 ? (segment ? aqua : blue) : pearl
    for (let j = 0; j < (g.reduced ? 1 : 2); j++) {
      const d = 1 - j * 0.061
      g.details.dot(
        x + (u * dx + w * ux) * d,
        y + w * uy * d - t * t * 0.53,
        z + (u * dz + w * uz) * d,
        (star ? 0.219 : 0.289) * d,
        col,
        fade * (1 - 0.5 * j)
      )
    }
  }
  if (!g.reduced) {
    const n = star ? 45 : 82
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        h = 1 - (2 * (i + 0.5)) / n
      const k = r * (star ? 1.53 : 2.437) * Math.sqrt(1 - h * h)
      g.details.dot(
        x + Math.sin(a) * k,
        y + (star ? 1.47 : 2.24) * r * h - t * t,
        z + Math.cos(a) * k,
        0.165,
        i % 3 ? pearl : star ? pink : lavender,
        fade
      )
    }
  }
  return t < 1.147
}
