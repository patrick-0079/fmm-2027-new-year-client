import { greeting } from './greeting.ts'
import {
  greetings,
  greetingTime,
  type Feature,
  features,
  stations,
  linkBase,
  linkStep,
  linkPitch,
  links,
  type Station,
} from './core/new-year.ts'
import type { Uniforms } from './lighting.ts'
import { seeded, smooth, SHOW, samePage, type Point } from './rules.ts'
import { drawShell, makeShell, type Shell } from './shells.ts'
import { Sparks, sun, pearl, rose, mint, aqua, scarlet, amber, tau, type Dot } from './spark-art.ts'

function salute(site: Station, t: number, dot: Dot, low: boolean, reduced: boolean, weight: number) {
  const { x, z, s, c } = site
  const step = t / linkStep
  const start = Math.max(0, Math.floor(step - 3.45))
  for (let i = start; i <= step && i < links; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const y = site.y + linkBase + i * linkPitch,
      u = x + 0.078 * side * c - 0.046 * s,
      v = z - 0.078 * side * s - 0.046 * c
    const age = t - i * linkStep
    const rng = seeded(site.seed + i)
    const fade = weight * (1 - smooth(0.064, 0.476, age))
    if (age < 0.149) dot(u, y, v, (reduced ? 0.18 : 0.459) * (1 - age * 4.43), pearl, fade * 0.66)
    for (let k = 0; k < (reduced ? 3 : low ? 6 : 14); k++) {
      const a = tau * rng(),
        d = (0.44 + rng() * 1.47) * age
      const h = y + (0.59 + rng() * 1.32 - 5 * age) * age
      if (h < site.y + 0.012) continue
      dot(
        u + Math.sin(a) * d,
        h,
        v + Math.cos(a) * d,
        0.069 + rng() * 0.058,
        k % 4 === 0 ? scarlet : k % 3 ? sun : pearl,
        fade
      )
    }
  }
}
const colors = [sun, aqua, rose, mint]
function fountain(
  q: Station,
  age: number,
  pass: number,
  dot: Dot,
  low: boolean,
  reduced: boolean,
  weight: number
) {
  const last = pass === q.sprays.length - 1
  const span = last ? 4.13 : 3.249
  if (age < 0 || age > span + 1.36) return
  const { x, z, s, c } = q
  const rng = seeded(q.seed + pass)
  const tint = colors[(pass + q.seed) % 4],
    n = reduced ? 29 : low ? 55 : 115
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1
    const life = rng() * 0.631 + 0.698
    const dt = (age + life * rng()) % life
    const born = age - dt
    const speed = rng(),
      angle = rng() * tau,
      spread = 0.16 + 0.36 * rng(),
      size = 0.054 + rng() * 0.075
    if (born < 0 || born > span) continue
    const open = smooth(0, 0.231, born) * (1 - smooth(span - 0.388, span, born))
    const h = (4.78 + 3.11 * speed + (last ? 1.68 : pass === 2 ? 1.13 : 0.48)) * open
    const lean =
      pass === 2
        ? 0.235 + 0.22 * Math.cos(born * 8)
        : pass === 1
          ? 1.19 + 0.54 * Math.sin(6.45 * born)
          : pass === 3
            ? 1.343 - 0.631 * Math.sin(4 * born)
            : 0.742
    const vx = side * lean + Math.cos(angle) * spread,
      vz = Math.sin(angle) * spread
    const col = pass === 3 && i % 2 ? tint : i % 4 === 0 ? tint : i % 3 === 0 ? amber : i % 2 ? pearl : sun
    const fade = weight * (1 - smooth(0.43, 1, dt / life))
    const trails = low || reduced || speed < 0.49 ? 1 : 3
    for (let j = 0; j < trails; j++) {
      const t = dt - j * 0.018
      if (t < 0) break
      const y = q.y + 0.41 + t * (h - 5.72 * t)
      if (y < q.y + 0.09) break
      const u = 0.245 * side + t * vx,
        v = 0.09 + t * vz
      dot(x + c * u + s * v, y, z + c * v - s * u, size * (1 - j * 0.214), col, fade * (1 - 0.256 * j))
    }
  }
}

export function midnight(u: Uniforms, dot: Dot) {
  const cache = new Map<Feature, Shell>()
  let detail = -1
  return (time: number, low: boolean, reduced: boolean, view: Point = u.uHero.value) => {
    const meadow = !!u.uMeadow.value,
      px = meadow ? 0 : view.x,
      pz = meadow ? 0 : view.z
    const quality = reduced ? 0 : low ? 1 : 2
    if (detail !== quality) {
      detail = quality
      cache.clear()
    }
    // Reconstruct from the wall clock, even on slow frames and late join.
    // The main pictures have priority in the shared, bounded particle pool.
    const message = time - greetingTime
    if (message >= -0.84 && message < 8.29) {
      // Prevent the adjacent district's lettering from doubling up at the
      // edge of the frame. Fade through boundary crossings on foot.
      let closest = Infinity
      for (const mark of greetings)
        if (meadow || samePage(view, mark))
          closest = Math.min(closest, Math.hypot(px - mark.px, pz - mark.pz))
      for (const mark of greetings) {
        if (!meadow && !samePage(view, mark)) continue
        const { x, y, z, scale } = mark
        const gain =
          (1 - smooth(65, 95, Math.hypot(px - x, pz - z))) *
          (1 - smooth(0.6, 12, Math.hypot(px - mark.px, pz - mark.pz) - closest))
        if (gain < 0.012) continue
        const dx = mark.px - x,
          dz = mark.pz - z
        const tilt = Math.atan2(y - 2 - (mark.py ?? 0), Math.hypot(dx, dz))
        greeting(
          new Sparks(dot, x, y, z, Math.atan2(dx, dz), tilt, scale, low ? 0.529 : 1, reduced, gain),
          message
        )
      }
    }
    for (const plan of features) {
      const age = time - plan.t
      if (age < -0.918) break
      if (age > 8.7) {
        cache.delete(plan)
        continue
      }
      const { id, x, y, z, scale, yaw, tilt, seed } = plan
      if (!meadow && !samePage(view, plan)) continue
      const distance = Math.hypot(x - px, z - pz)
      const gain = (1 - smooth(54, 81, distance)) * (1 - smooth(SHOW - 1.4, SHOW, time))
      if (gain < 0.012) continue
      let shell = cache.get(plan)
      if (!shell) {
        shell = makeShell(id, yaw, seed, reduced, low, tilt)
        cache.set(plan, shell)
      }
      if (age > shell.end) continue
      if (age < 0) {
        for (let j = 0; j < 24; j++) {
          const phase = 1 + (age - j * 0.014) / 0.918
          if (phase <= 0) break
          dot(
            x,
            1.8 + (y - 1.8) * phase,
            z,
            1.34 - 0.042 * j,
            j % 3 ? shell.tone : pearl,
            gain * (1 - j / 24)
          )
        }
        continue
      }
      const light = u.uFlash.value,
        flash = gain * 0.37 * Math.exp(-age * 3.86)
      light.x += shell.tone[0] * flash
      light.y += shell.tone[1] * flash
      light.z += shell.tone[2] * flash
      drawShell(dot, shell, x, y, z, age, reduced ? 820 : low ? 1610 : 3290, low, reduced, scale, gain)
    }
    if (meadow) return
    for (const q of stations) {
      if (!samePage(view, q)) continue
      const distance = Math.hypot(q.x - px, q.z - pz)
      if (distance > 36) continue
      const weight = 1 - smooth(14, 36, distance)
      const sparse = low || distance > 17
      const t = time - q.t
      if (t >= 0 && t < links * linkStep + 0.47) salute(q, t, dot, sparse, reduced, weight)
      for (let i = 0; i < q.sprays.length; i++)
        fountain(q, time - q.sprays[i], i, dot, sparse, reduced, weight)
    }
  }
}
