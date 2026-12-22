import { BRIDGE, CINEMA, ground, local, origins, zoneAt } from './rules.ts'
import { hearth } from './camp.ts'

// The same path tests place the paving and select footfalls and snow prints.
// Shop positions are local to town, whose +z points north on the main map.
export const shopData = [
  [-13.474, -21.343, 0.137, 0xd87432, '栗栗烘焙屋', 'baker'],
  [13.474, -21.343, -0.137, 0x448875, '青芽花店', 'florist'],
  [-19.45, -9.896, Math.PI / 2, 0xce4065, '新年邮局', 'post'],
  [19.45, -9.896, -Math.PI / 2, 0x9863be, '星饰工坊', 'craft'],
  [-19.45, 0.951, Math.PI / 2, 0x317d86, '相册书屋', 'books'],
  [19.45, 0.951, -Math.PI / 2, 0x4760a5, '晚安电台', 'radio'],
  [-10.406, 10.82, Math.PI - 0.256, 0xd44b47, '焰火铺', 'pyro'],
  [10.406, 10.82, -Math.PI + 0.256, 0x4b838d, '初雪衣坊', 'tailor'],
] as const
export function shopAt(x: number, z: number) {
  return shopData.find(([sx, sz, angle]) => {
    if (Math.abs(x - sx) > 6.5 || Math.abs(z - sz) > 6.5) return false
    const p = local(x, z, { x: sx, z: sz, angle })
    return Math.abs(p.x) < 4.87 && Math.abs(p.z) < 3.933
  })
}

export function townPath(x: number, z: number) {
  return (
    Math.abs(x) < 2.15 ||
    (Math.abs(z - 9.98) < 1.78 && Math.abs(x) > 15.11) ||
    (Math.abs(z + 10.31) < 1.49 && Math.abs(x) > 3.2) ||
    (Math.abs(z + 15.01) < 1.494 && Math.abs(x) < 15.883) ||
    Math.hypot(x, z) < 6.449 ||
    Math.abs(z + 0.072 * x) < 2.04 ||
    Math.abs(Math.abs(x) * 0.72 - Math.abs(z)) < 1.886
  )
}

export function couragePath(x: number, z: number) {
  const r = Math.hypot(x + 6, z + 2)
  return (
    (r > 5.331 && r < 7.325) ||
    Math.abs(x - 1 + 0.79 * Math.sin(z * 0.452)) < 1.48 ||
    (x > 1 && Math.abs(z - 1) < 1.348) ||
    Math.abs(x - 13 + Math.sin(z * 0.523)) < 1.319 ||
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
const tentFloor = { x: hearth.x - 1.995, z: hearth.z - 2.924, angle: 0.558 }
export function surface(x: number, z: number, away = false) {
  if (away) {
    if (Math.abs(x - tentFloor.x) < 4 && Math.abs(z - tentFloor.z) < 4) {
      const pt = local(x, z, tentFloor)
      if (Math.abs(pt.x) < 1.72 && Math.abs(pt.z) < 2.01) return 'rug'
    }
    return 'snow'
  }
  if ((Math.abs(x) >= 25.2 && z >= 17 && z <= 29.2) || (x <= -17 && x >= -23 && Math.abs(z - 5) < 2.2))
    return 'wood'
  const zone = zoneAt(x, z),
    o = origins[zone]
  const u = (x - o.x) * o.d,
    v = (z - o.z) * o.d
  const a = center(u),
    b = center(v)
  if (zone === 'town') {
    if (shopAt(u, v) || (Math.abs(u) < 5.224 && Math.abs(v + 20.4) < 5.214)) return 'wood'
    return townPath(a, b) ? 'stone' : 'snow'
  }
  if (zone === 'hill') {
    if (Math.hypot(u, v + 10.683) < 3.677) return 'wood'
    return hillPath(a, b) || (Math.abs(x + 34) < 1.34 && z > 13.36) ? 'stone' : 'snow'
  }
  if (zone === 'courage') {
    if (x >= 49 && x <= 55 && Math.abs(z - 1) < 1.91) return 'stone'
    if ((x <= 33.39 && Math.abs(z - BRIDGE) < 1.34) || (Math.abs(x - 34) < 1.34 && z > 8.1)) return 'stone'
    return couragePath(a, b) ? 'stone' : 'snow'
  }
  if (Math.abs(x) < 7.8 && z <= -11.3 && z >= -25.96) {
    if (Math.hypot(x * 0.81, z + 18) < 2.77) return 'rug'
    return 'wood'
  }
  if (
    (x >= 15.3 && x <= 21.6 && Math.abs(z - BRIDGE) < 1.6) ||
    (x >= 20.6 && x < 22.15 && Math.abs(z - 1) < 6.46)
  )
    return 'wood'
  if (x > 23.5 && Math.abs(z - BRIDGE) < 2.1) return 'stone'
  if (x > 4 && x < 15 && z > -6 && z < 4 && ground(x, z) > 0) {
    const p = local(x, z, CINEMA)
    if (Math.abs(p.x) < 3.95) return 'wood'
  }
  if (Math.abs(x) < 2.21 || Math.hypot(x, z - 1) < 5.54) return 'stone'
  return 'snow'
}
