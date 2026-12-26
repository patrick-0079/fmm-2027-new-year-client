import { BRIDGE, TOWER, TOWN, HOUSE_Z, inPlaza, ground, local, origins, zoneAt } from './rules.ts'
import { hearth, tentOffset } from './bloom-plan.ts'
import { inGorge, inPines, pineStream } from './valley-plan.ts'
import { dreamChapter, dreamX, dreamZ } from './dream-layout.ts'
import { bayDeck, bayPaving } from './bay-plan.ts'

// The same path tests place the paving and select footfalls and snow prints.
// Shop positions are local to town, whose +z points north on the main map.
export const SHOP = { width: 14.64, depth: 12, height: 5.24, doorHalf: 1.69, counterZ: -2.21 }
const storefront = <T extends string>(
  x: number,
  z: number,
  facing: number,
  color: number,
  label: string,
  id: T
) => [-x, origins.town.z - z, facing - Math.PI, color, label, id] as const
export const shopData = [
  storefront(-22, 29.4, -0.089, 0xd87432, '栗栗烘焙屋', 'baker'),
  storefront(-45, 33, Math.PI / 2, 0x448875, '青芽花店', 'florist'),
  storefront(16.6, 27.4, 0.038, 0xce4065, '新年邮局', 'post'),
  storefront(47, 72, -Math.PI / 2 + 0.055, 0x9863be, '星饰工坊', 'craft'),
  storefront(-24, 50, Math.PI / 2, 0x317d86, '相册书屋', 'books'),
  storefront(18.24, 44.8, Math.PI, 0x4760a5, '晚安电台', 'radio'),
  storefront(47, 53.7, -Math.PI / 2, 0xd44b47, '焰火铺', 'pyro'),
  storefront(-44, 53, Math.PI / 2, 0x4b838d, '初雪衣坊', 'tailor'),
] as const
export function shopAt(x: number, z: number) {
  return shopData.find(([sx, sz, angle]) => {
    if (Math.abs(x - sx) > 10 || Math.abs(z - sz) > 10) return false
    const p = local(x, z, { x: sx, z: sz, angle })
    return Math.abs(p.x) < SHOP.width / 2 && Math.abs(p.z) < SHOP.depth / 2
  })
}

export function townPath(x: number, z: number) {
  return bayPaving(-x, origins.town.z - z)
}
export function couragePath(x: number, z: number) {
  const r = Math.hypot(x + 6, z + 2)
  return (
    (r > 5.331 && r < 7.325) ||
    (x < -10 && x > -18.9 && Math.abs(z + 8.858 - (x + 12) * 0.613) < 1.12) ||
    (x < 1.72 && x > -17 && Math.abs(z - BRIDGE) < 1.35) ||
    (z > -9 && z < 11.9 && Math.abs(x + 15 + 0.616 * Math.sin(z * 0.457)) < 1.174) ||
    (x < -6 && x > -15 && Math.abs(z - 6.768) < 1.133) ||
    (x + 8) ** 2 + (z - 5.712) ** 2 < 6.748 ||
    (x > 10.4 && x < 16.9 && Math.abs(z - 11.675) < 1.355) ||
    (x > 8.346 && x < 14 && Math.abs(z + 9.167) < 1.174) ||
    Math.abs(x - 0.75 + 0.27 * Math.sin(z * 0.452)) < 1.45 ||
    (x > 1 && Math.abs(z - 1) < 1.348) ||
    Math.abs(x - 12.11 + 0.29 * Math.sin(z * 0.523)) < 1.38 ||
    (x > 11 && x < 16.95 && Math.abs(z - 5.435) < 1.412) ||
    (z < -8 && Math.abs(x - 1) < 3.149)
  )
}

export function hillPath(x: number, z: number) {
  return (
    Math.abs(x - 0.55 * Math.sin(z * 0.43)) < 1.395 ||
    (Math.abs(z - 5) < 1.392 && x > -7.115) ||
    (Math.abs(z + 1) < 1.365 && x < 1 && x > -6) ||
    (Math.abs(x + 6.6) < 1.324 && z > -1 && z < 5)
  )
}
const center = (a: number) => Math.floor(a / 0.6) * 0.6 + 0.3
const tentFloor = { x: hearth.x + tentOffset.x, z: hearth.z + tentOffset.z, angle: tentOffset.angle }
export function surface(x: number, z: number, away = false, y = 0) {
  if (away) {
    if (Math.abs(x - tentFloor.x) < 4 && Math.abs(z - tentFloor.z) < 4) {
      const pt = local(x, z, tentFloor)
      if (Math.abs(pt.x) < 2.738 && Math.abs(pt.z) < 2.343) return 'rug'
    }
    if ((Math.abs(x - 5) < 1.9 && z < -11 && z > -23) || (Math.abs(x + 12) < 3 && z > 23 && z < 36))
      return 'wood'
    if (Math.hypot(x - 29, z - 1) < 5.85) return 'stone'
    return 'snow'
  }
  if ((Math.abs(x) >= TOWN.width && z >= 17 && z <= 29.2) || (x <= -17 && x >= -23 && Math.abs(z - 5) < 2.2))
    return 'wood'
  const zone = zoneAt(x, z),
    o = origins[zone]
  const u = (x - o.x) * o.d,
    v = (z - o.z) * o.d
  const a = center(u),
    b = center(v)
  // Stacked levels share ground coordinates. Snow upstairs should never
  // leave prints in the pantry, on a glass tunnel or below the waterfall.
  if (zone === 'dream') {
    if (dreamChapter(z) === 1 && Math.hypot(x - dreamX, z - dreamZ[1]) < 7.9 && y < 0.4) return 'rug'
    return dreamChapter(z) === 3 ? 'stone' : 'wood'
  }
  if (zone === 'tide') return y < -0.3 || (x < -29 && z < 137) ? 'stone' : 'wood'
  if (zone === 'ridge') {
    if (x >= 78 && z <= 55.5 && y < 8.6) return 'stone'
    if (z >= 64) return x < 74 && z > 90 ? 'wood' : 'stone'
    if (y > 7 && x > 87 && x < 100 && z > 55.5) return 'wood'
    return 'snow'
  }
  if (zone === 'town') {
    if (shopAt(u, v) || bayDeck(x, z) || (Math.abs(u) < 5.224 && Math.abs(v - TOWER.z) < 5.214)) return 'wood'
    return townPath(a, b) ? 'stone' : 'snow'
  }
  if (zone === 'hill') {
    if (x < -58 && y > 7.9 && z < -0.45) return 'wood'
    if (Math.hypot(u, v + 10.683) < 3.677) return 'wood'
    return hillPath(a, b) || (Math.abs(x + 34) < 1.34 && z > 13.36) ? 'stone' : 'snow'
  }
  if (zone === 'courage') {
    if (inGorge(x, z)) {
      if (y < -0.15 || z < -17) return 'stone'
      if (y > 0.26) return 'wood'
    }
    if (x >= 49 && x <= 55 && Math.abs(z - 1) < 1.91) return 'stone'
    if ((x <= 33.39 && Math.abs(z - BRIDGE) < 1.34) || (Math.abs(x - 34) < 1.34 && z > 8.1)) return 'stone'
    return couragePath(a, b) ? 'stone' : 'snow'
  }
  if (inPines(x, z)) {
    if (y < -0.12 || (x > 0 && z < -54)) return 'stone'
    if (Math.abs(z - pineStream) < 2.24 || (x < -5 && z < -56)) return 'wood'
  }
  if (y > 13 && y < 17) return 'wood'
  if (Math.abs(x) < 7.8 && z <= HOUSE_Z + 1.7 && z >= HOUSE_Z - 12.96) {
    if (Math.hypot(x * 0.81, z - HOUSE_Z + 5) < 2.77) return 'rug'
    return 'wood'
  }
  if (
    (x >= 15.3 && x <= 21.6 && Math.abs(z - BRIDGE) < 1.6) ||
    (x >= 20.6 && x < 22.15 && Math.abs(z - 1) < 6.46)
  )
    return 'wood'
  if (
    (((x > 7.91 && x < 15.31) || x > 21.5) && Math.abs(z - BRIDGE) < 1.35) ||
    (x >= -17 && x < 0 && Math.abs(z - 5) < 1.35)
  )
    return 'stone'
  if (x > 23.5 && Math.abs(z - BRIDGE) < 2.1) return 'stone'
  if (x > 5 && x < 16 && ground(x, z) > 0) return 'wood'
  if (inPlaza(x, z) || Math.abs(x) < 2.21 || Math.hypot(x, z - 1) < 5.54) return 'stone'
  return 'snow'
}
