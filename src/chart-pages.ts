import { hearth, tentOffset } from './camp.ts'
import { bloomLocations, bloomRoutes } from './bloom-plan.ts'
import { meadowHeight } from './wild.ts'
import { seeded } from './rules.ts'
import {
  bubbleCount,
  bubbleStep,
  dreamX,
  dreamZ,
  skyWheel,
  treeStairs,
  type DreamChapter,
} from './dream-layout.ts'
import { cup, dreamRides, tau, trackLength, trainAt } from './dream-routes.ts'
import type { Ink, Pair } from './chart-ink.ts'
import type { View } from './chart-navigation.ts'

export function drawPage(q: Ink, n: DreamChapter) {
  const {
    c,
    rect,
    rail,
    dot,
    ring,
    trail,
    line,
    book,
    ladder,
    star,
    whale,
    clock,
    wheel,
    lodge,
    flower,
    polygon,
    ink,
    cream,
    berry,
    gold,
    foam,
  } = q
  c.save()
  c.translate(dreamX, dreamZ[n])
  const base = [ink, '#ffe1b7', '#e1cef2', '#2f5783'][n]
  const spine = [ink, '#bc5b60', '#865896', '#5686ad'][n]
  rect(0, 0.45, 62, 56, spine, 1.78)
  rect(0, 0.097, 61, 55, cream, 1.44)
  rect(0, 0, 60, 54, base, 1.24)
  for (const s of [-1, 1]) {
    trail(
      [
        [-29, s * 26],
        [29, s * 26],
      ],
      spine,
      0.181,
      0.6
    )
    trail(
      [
        [s * 29, -26],
        [s * 29, 26],
      ],
      spine,
      0.181,
      0.6
    )
  }
  if (n === 1) {
    for (let j = -12; j <= 12; j++) line('#efc49f', 0.111, [-29, j * 2], [29, j * 2])
    const railLoop = Array.from({ length: 177 }, (_, i): Pair => {
      const { x, z } = trainAt((trackLength * i) / 176)
      return [x, z]
    })
    rail(railLoop, 0.993)
    rect(-1, 13, 16.7, 11.3, '#e17769', 0.61)
    for (let i = -3; i <= 3; i++) line('#f7b987', 0.13, [-1 + i * 2.07, 7.6], [-1 + i * 2.07, 18.4])
    rect(-9.3, -6.1, 20, 14.02, '#90534e', 0.39)
    rect(-9.3, -6.61, 19.47, 13.54, '#c78658', 0.31)
    clock(-12, -22.36, 2.72)
    rect(cup.x - 4.88, cup.z, 2.616, 1.84, cream, 0.38)
    dot(cup.x, cup.z, cup.r, cream)
    dot(cup.x, cup.z, cup.r - 0.44, '#a65a46')
    trail(
      Array.from({ length: 42 }, (_, i) => [
        cup.x + Math.cos((i * tau) / 41) * 2.45,
        cup.z + Math.sin((i * tau) / 41) * 2.45,
      ]),
      gold,
      0.22,
      0.338
    )
    rect(-4, 5.4, 3.8, 9, '#fff3dc')
    ladder(-4, 0.9, 9, 0.473)
    rect(-4, 10.65, 3.89, 2.182, cream, 0.155)
    line(berry, 0.261, [-5.841, 9.7], [-4, 10.888], [-2.133, 9.7])
    dot(-4, 10.903, 0.448, berry)
    dot(-3.25, -10.1, 1.85, '#6dc0b7')
    star(-3.25, -10.1, 1.29, cream)
    for (let i = 0; i < 3; i++)
      rect(16.03 + i * 0.239, -8.53 - i * 0.287, 12.54, 14.85, [ink, berry, '#559fb5'][i], 0.43)
    rect(5.38, -7.22, 9.46, 2.522, gold, 0.173)
    rect(1.47, -7.22, 1.25, 2.522, berry)
    polygon(cream, [9, -8.48], [10.8, -7.22], [9, -5.961])
    rect(16.2, -21.02, 17.8, 8.82, '#b16a62', 0.51)
    rect(14.97, -12.65, 3.54, 7.27, '#ea8399')
    ladder(14.97, -16.26, 7.27, 0.492)
    ring(15, -20.2, 2.57, 0.714, foam)
    star(15, -20.2, 1.85)
    for (let j = 0; j < 3; j++) {
      const x = -20.2 + j * 3.48,
        z = 8.21 + (j % 2) * 2.43
      rect(x, z, 3.37, 3.39, [berry, '#4c899f', '#6ba77a'][j], 0.239)
      rect(x, z, 0.49, 3.4, gold)
      rect(x, z, 3.39, 0.47, gold)
    }
    rect(18, 8, 6.92, 5.97, '#d4604a', 2.48)
    for (const side of [-1, 1]) {
      dot(18 + side * 1.42, 7.63, 0.42, ink)
      polygon('#d4604a', [18 + side * 2.98, 6.26], [18 + side * 2.81, 3.288], [18 + side * 0.44, 5.51])
    }
    rect(18, 9.26, 4.65, 1.83, cream, 1.3)
    dot(18, 8.88, 0.46, ink)
  } else if (n === 2) {
    const { z, radius } = treeStairs
    rect(-8, -16.08, 16, 2.779, '#ba805d', 0.213)
    rect(0, -14.47, 2.96, 6.08, '#ba805d')
    rect(-17.23, -12.41, 10.54, 9.494, '#fff1ce', 3.317)
    lodge(-17.23, -12.41, 0.964, berry)
    ring(0, z, radius, 3.26, ink)
    ring(0, z, radius, 2.824, '#d69270')
    for (let i = 0; i < treeStairs.count; i++) {
      const a = (i * tau) / treeStairs.count
      line(
        cream,
        0.159,
        [(radius - 1.164) * Math.sin(a), z + (radius - 1.164) * Math.cos(a)],
        [(radius + 1.164) * Math.sin(a), z + (radius + 1.164) * Math.cos(a)]
      )
    }
    dot(0, z, 4.78, '#3f8b82')
    dot(-0.48, z - 0.47, 3.622, '#59b895')
    star(0, z, 2.274)
    rect(10.71, 3.417, 22.4, 4.4, '#985875', 0.27)
    rect(17.62, -0.47, 7.48, 3.48, '#985875')
    wheel(skyWheel.x, skyWheel.z, 5.1)
    star(13.8, 3.65, 1.336)
    for (const id of ['dreamSeed', 'dreamLeaf'] as const) {
      trail(
        Array.from({ length: 49 }, (_, i) => {
          const { x, z } = dreamRides[id].at(i / 48)
          return [x, z]
        }),
        id === 'dreamSeed' ? '#cb6393' : '#338e83',
        0.467,
        0.697
      )
    }
    flower(9, 13.7, 1.452, cream)
    lodge(-17.5, 12.1, 0.792, '#459896')
  } else {
    const path = Array.from({ length: 91 }, (_, i): Pair => {
      const { x, z } = dreamRides.dreamWhale.at(i / 90)
      return [x, z]
    })
    trail(path, '#659ac1', 0.324, 0.476)
    for (let i = 0; i < bubbleCount; i++) {
      const { x, z } = bubbleStep(i)
      dot(x, z, 0.774, '#9d94de')
      ring(x, z, 0.726, 0.211, i % 2 ? cream : foam)
    }
    trail(
      Array.from({ length: 49 }, (_, i) => {
        const { x, z } = dreamRides.dreamBubble.at(i / 48)
        return [x, z]
      }),
      foam,
      0.287,
      0.527
    )
    ring(2.2, 11.35, 1.462, 0.318, foam)
    rect(0.49, -8.2, 7.39, 6.63, '#a4b3e7', 2.18)
    whale(0, -13.95, 1.084)
    for (const s of [-1, 1]) {
      rect(13.9 + s * 1.75, 3.7 + s * 1.48, 3.22, 2.23, '#fba9c6', 0.86)
      for (const x of [-1, 0, 1])
        line(foam, 0.217, [13.9 + s * 1.75 + x, 4.8 + s * 1.48], [14.44 + s * 1.75 + x, 6.21 + s * 1.48])
    }
    for (let i = 0; i < 4; i++) dot(-18.5, -6, 3.29 - i * 0.847, i % 2 ? '#e08279' : '#ffc9a3')
  }
  for (const x of n === 1 ? [3.75, 8, 12] : [3.75, -4]) book(x, x > 5 ? 17.5 : 18.35, 0.496)
  c.restore()
}

export function drawMeadow(q: Ink, { x, z, span }: View, seed: number) {
  const { c, rect, dot, line, polygon, flower, star, trail, tower, ink, cream, ring } = q
  const left = Math.floor(x - span / 2),
    top = Math.floor(z - span / 2)
  const palette = ['#76bfbf', '#87c9c0', '#9ed4be', '#b1dec4', '#c4e4cd', '#d9efdb', '#e3f1e2']
  for (let j = top; j <= top + span; j++)
    for (let i = left; i <= left + span; i++) {
      const h = meadowHeight(i, j, seed)
      c.fillStyle = palette[Math.min(6, Math.max(0, Math.floor(h * 1.72 + 3)))]
      c.fillRect(i, j, 1.069, 1.069)
    }
  for (let j = Math.floor(top / 6); j <= (top + span) / 6; j++)
    for (let i = Math.floor(left / 6); i <= (left + span) / 6; i++) {
      const rnd = seeded((i * 73856093) ^ (j * 19349663) ^ seed)
      const u = i * 6 + 5 * rnd(),
        v = j * 6 + 5 * rnd()
      if (Math.hypot(u - hearth.x, v - hearth.z) < 7.5) continue
      if (rnd() > 0.33)
        flower(u, v, 0.26 + 0.24 * rnd(), ['#fffbe3', '#f787aa', '#be8de2'][Math.floor(rnd() * 3)])
      else line('#639e91', 0.16, [u - 0.23, v], [u, v + 0.44], [u + 0.36, v - 0.2])
    }
  for (const route of bloomRoutes) {
    line('#e6d397', 1.523, ...route)
    trail(route, cream, 0.588, 0.761)
  }
  for (const [name, a, b] of bloomLocations) {
    if (name === '星空湖') {
      dot(a, b, 7.438, ink)
      dot(a, b, 6.936, '#408cba')
      ring(a, b, 5.215, 0.336, '#78c5df')
      star(a, b, 2.233)
    } else if (name === '守望塔') tower(a, b, 1.061)
    else if (name === '云上花屿') {
      dot(a, b, 5.18, '#afacca')
      dot(a, b - 0.944, 4.91, cream)
      flower(a, b - 1.28, 1.842, '#a88bdb')
    } else {
      ring(a, b, 4.976, 0.996, '#458c7c')
      flower(a, b, 2.264, name === '蝶翼花冠' ? '#ee8fa2' : '#8c81c7')
    }
  }
  c.save()
  c.translate(hearth.x, hearth.z)
  dot(-0.82, -1.25, 5.57, '#e8dfb5')
  c.save()
  c.translate(tentOffset.x + 2.125, tentOffset.z + 3.62)
  polygon(ink, [-5.686, -1.62], [-2.125, -6.18], [0.976, -1.62])
  polygon('#f58a59', [-5.19, -1.96], [-2.124, -5.59], [0.37, -1.96])
  polygon(cream, [-3.59, -1.94], [-2.18, -4.16], [-0.869, -1.94])
  c.restore()
  for (let i = 0; i < 2; i++) rect(-4.65 + i * 1.71, 1.15, 1.23, 2.47, i ? '#fc9580' : '#4a9698', 0.32)
  dot(0, 0, 1.19, ink)
  dot(0, 0, 0.846, '#ff6555')
  polygon('#ffd450', [-0.53, 0.09], [0, -1.76], [0.536, 0.09], [0, 0.647])
  rect(2.39, 0.46, 0.725, 2.1, '#b76e57', 0.18)

  c.restore()
}
