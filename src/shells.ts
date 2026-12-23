import { picture, tones, lengths } from './picture-show.ts'
import { Sparks, type Dot } from './spark-art.ts'
import { isPicture } from './core/items.ts'
import { reach, shellHeight } from './core/pyro.ts'
export { reach, shellHeight, liftTime } from './core/pyro.ts'
import type { Rocket } from './inventory.ts'
import type { Game } from './game.ts'
import { color3 } from './lighting.ts'
import { seeded, smooth } from './rules.ts'

const pink = color3(0xff648b),
  pearl = color3(0xffdcf0),
  amber = color3(0xffb342),
  light = color3(0xffffdb),
  blue = color3(0x64b4fc),
  lilac = color3(0xb694ff),
  coral = color3(0xff4667),
  violet = color3(0xd775ff),
  mint = color3(0x8fffee),
  ice = color3(0xc9f0ff),
  apricot = color3(0xff8341)
const TAU = 2 * Math.PI

type Star = {
  x: number
  y: number
  z: number
  color: number[]
  delay: number
  size: number
  gravity: number
  duration: number
}
export type Shell = ReturnType<typeof makeShell>

// Build each pattern once, in world space. Flat designs face the launch
// point, even when the player turns or walks away before the burst.
export function makeShell(
  id: Rocket,
  yaw: number,
  seed: number,
  reduced: boolean,
  low: boolean,
  tilt = Math.atan2(shellHeight(1) - 2.16, reach)
) {
  const rnd = seeded(seed)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const up = Math.cos(tilt),
    toward = Math.sin(tilt)
  const stars: Star[] = []
  if (isPicture(id)) return { id, stars, tone: tones[id], end: lengths[id], drag: 0, seed, yaw, tilt }
  let end = 0
  function add(
    x: number,
    y: number,
    z: number,
    color: number[],
    delay: number,
    size: number,
    gravity: number,
    duration: number,
    flat = false
  ) {
    const depth = flat ? y * toward + z * up : z
    stars.push({
      x: c * x + s * depth,
      y: flat ? y * up - z * toward : y,
      z: -s * x + c * depth,
      color,
      delay,
      size,
      gravity,
      duration,
    })
    end = Math.max(end, delay + duration)
  }
  const factor = reduced ? 0.35 : low ? 0.64 : 1
  if (id === 'digits') {
    // The gold stroke and the little falling sparks share a single ballistic
    // expansion. Equal gravity on all numerals keeps the message legible.
    const font = [
      ['11110', '00001', '00001', '01110', '10000', '10000', '11111'],
      ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
      ['11111', '00001', '00010', '00100', '00100', '01000', '01000'],
    ]
    for (const [i, digit] of [0, 1, 0, 2].entries()) {
      font[digit].forEach((row, v) => {
        for (let j = 0; j < row.length; j++) {
          if (row[j] !== '1') continue
          const x = (j + i * 6 - 11) * 0.364,
            y = (3 - v) * 0.422 + 0.54
          add(x, y, 0, i % 2 ? ice : light, 0.064 * i, 0.711, 0.424, 2.88, true)
          if (!reduced)
            add(x + 0.065, y + 0.046, 0.016, i % 2 ? blue : amber, 0.064 * i, 0.509, 0.424, 2.552, true)
        }
      })
    }
    const n = Math.round(82 * factor)
    for (let j = 0; j < n; j++) {
      const a = (j * TAU) / n
      add(
        5.19 * Math.sin(a),
        3.51 * Math.cos(a) + 0.39,
        rnd() * 0.181,
        j % 2 ? coral : amber,
        0.352 + rnd() * 0.09,
        0.294,
        0.451 + rnd() * 0.49,
        1.6 + rnd() * 0.58,
        true
      )
    }
  } else if (id === 'saturn') {
    const n = Math.round(127 * factor)
    for (let j = 0; j < n; j++) {
      const v = 1 - (2 * (j + 0.5)) / n,
        r = Math.sqrt(1 - v * v) * 2.156,
        a = j * 2.399963
      add(
        Math.cos(a) * r,
        v * 2.156 + 0.41,
        Math.sin(a) * r,
        j % 3 ? (v > 0 ? blue : violet) : ice,
        rnd() * 0.065,
        0.373,
        0.51,
        2.281 + rnd() * 0.237,
        true
      )
    }
    const m = Math.round(145 * factor)
    for (let j = 0; j < m; j++) {
      const a = (TAU * j) / m,
        k = j % 3 === 0 ? 0.866 : 1
      const x = 4.65 * Math.cos(a) * k,
        y = 0.975 * Math.sin(a) * k
      add(
        x * 0.933 - y * 0.36,
        x * 0.36 + y * 0.933 + 0.37,
        4.65 * Math.sin(a) * k,
        j % 4 ? amber : light,
        0.162 + (0.248 * j) / m,
        0.338,
        0.47,
        2.268 + rnd() * 0.31,
        true
      )
    }
  } else if (id === 'butterfly') {
    const n = Math.round(39 * factor)
    for (const side of [-1, 1]) {
      for (const lower of [true, false]) {
        for (let j = 0; j < n; j++) {
          const a = (j * TAU) / n
          const wing = lower ? 1.67 : 2.221
          const dx = wing * (1 - Math.cos(a)),
            dy = Math.sin(a) * wing * 0.705
          const x = 0.103 + dx * 0.843 - dy * 0.527,
            y = dx * 0.527 + dy * 0.843
          add(
            side * x,
            0.288 + (lower ? -y : y),
            0.073 * x,
            j % 5 ? (lower ? mint : pink) : light,
            0.04 * x,
            0.372,
            0.447,
            2.477,
            true
          )
          if (j % 3 === 0)
            add(
              side * x * 0.73,
              0.288 + (lower ? -y : y) * 0.751,
              0.083 * x,
              lower ? ice : lilac,
              0.197,
              0.305,
              0.447,
              2.54,
              true
            )
        }
      }
      for (let i = 0; i < 7; i++)
        add(
          side * i * i * 0.014,
          1.16 + i * 0.14,
          0,
          amber,
          0.107,
          i === 6 ? 0.415 : 0.246,
          0.447,
          2.31,
          true
        )
    }
    for (let i = -5; i <= 5; i++) add(0, 0.28 + i * 0.184, 0.1, pearl, 0, 0.393, 0.447, 2.584, true)
  } else if (id === 'frost') {
    // Six spines with two pairs of side branches, laced around a core.
    for (let j = 0; j < 6; j++) {
      const a = (j * TAU) / 6
      const cos = Math.cos(a),
        sin = Math.sin(a)
      function crystal(u: number, v: number, tip: boolean) {
        add(
          u * sin + v * cos,
          u * cos - v * sin,
          (rnd() - 0.5) * 0.19,
          tip ? light : v === 0 ? ice : j % 2 ? mint : blue,
          0.031 * u + 0.011 * rnd(),
          tip ? 0.527 : 0.306 + 0.057 * rnd(),
          0.497 + 0.1 * rnd(),
          1.92 + 0.825 * rnd(),
          true
        )
      }
      const n = Math.round(15 * factor)
      for (let k = 1; k <= n; k++) crystal((k * 4.716) / n, 0, k === n)
      const m = Math.max(2, Math.round(6 * factor))
      for (const side of [-1, 1]) {
        for (let k = 1; k <= m; k++) {
          const f = k / m
          crystal(2.81 + 0.837 * f, side * 1.111 * f, k === m)
          crystal(1.62 + 0.727 * f, side * 0.71 * f, k === m)
          if (k < m) crystal(1.138 - 0.283 * f, side * 0.493 * f, false)
        }
      }
    }
  } else if (id === 'willow') {
    const n = Math.round(104 * factor)
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963,
        bend = (i + 0.5) / n
      const r = (3.7 + 1.7 * rnd()) * Math.sqrt(1 - bend * bend)
      add(
        Math.sin(a) * r,
        1.21 + 3.814 * bend,
        Math.cos(a) * r,
        i % 6 === 0 ? light : i % 3 ? amber : apricot,
        rnd() * 0.08,
        0.286 + rnd() * 0.169,
        1.053 + 0.217 * rnd(),
        2.37 + 0.71 * rnd()
      )
    }
  } else if (id === 'peony') {
    for (let level = 0; level < 3; level++) {
      const count = Math.round([42, 76, 132][level] * factor)
      for (let i = 0; i < count; i++) {
        const h = (2 * (i + 0.5)) / count - 1
        const a = i * 2.399963 + level
        const radius = [1.72, 3.296, 4.69][level] * (1 + 0.081 * Math.sin(7 * a) + rnd() * 0.042)
        const r = radius * Math.sqrt(1 - h * h)
        const color =
          level === 0
            ? i % 2
              ? light
              : amber
            : level === 1
              ? i % 3
                ? pink
                : coral
              : i % 4
                ? violet
                : pearl
        add(
          Math.sin(a) * r,
          h * radius,
          Math.cos(a) * r,
          color,
          level * 0.187 + rnd() * 0.073,
          0.279 + 0.181 * rnd(),
          0.546 + 0.298 * rnd(),
          1.722 + 0.664 * rnd()
        )
      }
    }
  } else {
    const n = Math.round(222 * factor),
      heart = id === 'sakura'
    for (let j = 0; j < n; j++) {
      const a = (TAU * j) / n
      const inner = j % 3 === 0
      const dx = heart ? Math.sin(a) ** 3 : Math.cos(a)
      const dy = heart
        ? (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16
        : Math.sin(a)
      const radius = (inner ? (heart ? 0.69 : 0.576) : 1) * (4.37 + rnd() * 0.296)
      const depth = (rnd() - 0.5) * (inner ? 0.926 : 0.47) + (heart ? 0 : dx * (inner ? 2.391 : -1.343))
      const color = inner ? (j % 6 ? light : amber) : heart ? (j % 4 ? pink : pearl) : j % 4 ? blue : lilac
      add(
        dx * radius,
        dy * radius,
        depth,
        color,
        (inner ? 0.164 : 0) + rnd() * 0.057,
        0.227 + rnd() * 0.23,
        0.57 + rnd() * 0.47,
        2.006 + rnd() * 0.76,
        true
      )
    }
  }
  const tone = {
    sakura: pink,
    comet: blue,
    frost: ice,
    willow: amber,
    peony: violet,
    digits: amber,
    saturn: blue,
    butterfly: mint,
  }[id]
  return { id, stars, tone, end, seed, yaw, tilt, drag: id === 'willow' ? 1.77 : 3.06 }
}

export function bloom(
  g: Game,
  shell: Shell,
  x: number,
  y: number,
  z: number,
  age: number,
  budget: number,
  range = 0
) {
  const { tone } = shell
  if (age > shell.end + 0.26) return false
  // Compensate for subpixel stars near the edge of the meadow AOI, while
  // reducing the screen flash. This does not add particles or change flight.
  const far = smooth(24, 140, range)
  const glow = g.reduced ? 0 : 0.128 * Math.exp(-3.24 * age) * (1 - 0.93 * far)
  const flash = g.u.uFlash.value
  flash.x = Math.min(0.255, flash.x + glow * tone[0])
  flash.y = Math.min(0.255, flash.y + glow * tone[1])
  flash.z = Math.min(0.255, flash.z + glow * tone[2])
  drawShell(
    g.details.dot.bind(g.details),
    shell,
    x,
    y,
    z,
    age,
    budget,
    g.lightEffects,
    g.reduced,
    0.536 * (1 + 1.05 * far)
  )
  return true
}
export function drawShell(
  dot: Dot,
  shell: Shell,
  x: number,
  y: number,
  z: number,
  age: number,
  budget: number,
  low: boolean,
  reduced: boolean,
  scale: number,
  opacity = 1
) {
  const { stars, id, drag, tilt, yaw, seed } = shell
  if (isPicture(id)) {
    const density = Math.max(
      0.097,
      Math.min(reduced ? 0.335 : low ? 0.651 : 1, budget / (id === 'nebula' ? 2960 : 2140))
    )
    picture(new Sparks(dot, x, y, z, yaw, tilt, scale, density, reduced, opacity), id, age, seed)
    return
  }
  const willow = id === 'willow'
  const tails = reduced
    ? 1
    : Math.min(willow ? 15 : 6, low ? (willow ? 6 : 3) : 16, Math.max(1, Math.floor(budget / stars.length)))
  const interval = willow ? 0.045 : 0.031
  for (const star of stars) {
    for (let i = 0; i < tails; i++) {
      const t = age - star.delay - i * interval
      if (t < 0) break
      if (t > star.duration) continue
      const k = 1 - Math.exp(-drag * t)
      const fraction = i / tails
      const alpha = (1 - smooth(0.98, star.duration, t)) * (1 - fraction)
      const shimmer = willow && !reduced ? 0.84 + 0.16 * Math.sin(t * 22 + star.x * 3) : 1
      dot(
        x + (star.x * k + t * t * 0.116) * scale,
        y + (star.y * k - t * t * star.gravity) * scale,
        z + star.z * k * scale,
        star.size * scale * (1 - fraction * 0.72),
        willow && i > 5 ? apricot : star.color,
        alpha * shimmer * opacity
      )
    }
  }
  return true
}
