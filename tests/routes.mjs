import { standardBody } from '../src/avatar-models.ts'
import { Build } from '../src/blocks.ts'
import { construct, connect } from '../src/world.ts'
import {
  landZones,
  move,
  heightAt,
  onMap,
  globalPoint,
  CollisionGrid,
  stride,
  ceiling,
} from '../src/rules.ts'
import { marks } from '../src/landmarks.ts'
import { Game } from '../src/game.ts'

export function loadWorld() {
  const world = new Build()
  for (const zone of landZones) connect(world, zone, construct(zone, true).build)
  return world
}

// Flood ground and all upper storeys from the garden, using the actual step
// solver. A single x/z may have several reachable floors with different heights.
export function survey(world, step = 0.2, body = standardBody) {
  const w = Math.ceil(140 / step) + 1,
    h = Math.ceil(146 / step) + 1
  const at = (x, z) => Math.round((x + 70) / step) + Math.round((z + 44) / step) * w
  const point = (i) => ({ x: (i % w) * step - 70, z: Math.floor(i / w) * step - 44 })
  const grid = new CollisionGrid()
  const q = [{ i: at(0, 11), y: 0 }]
  const visited = new Map()
  const paths = new Map(),
    missed = new Map(),
    leaks = []
  const test = Object.assign(Object.create(Game.prototype), { land: world, seated: null })
  function target(p) {
    test.pos = p
    for (const a of world.actions) {
      if (paths.has(a.id)) continue
      const dx = a.x - p.x,
        dz = a.z - p.z
      if (Math.abs(dx) > a.range || Math.abs(dz) > a.range) continue
      const r = Math.hypot(dx, dz)
      if (r > a.range || r < 0.35) continue
      test.yaw = Math.atan2(-dx, -dz)
      test.watchAction = ''
      if (test.near()?.id === a.id) paths.set(a.id, { ...p, yaw: test.yaw })
    }
  }
  const hasLevel = (i, y) => visited.get(i)?.some((level) => Math.abs(level - y) < 0.27)
  for (let k = 0; k < q.length; k++) {
    const { i, y } = q[k],
      { x, z } = point(i)
    if (!onMap(x, z)) leaks.push({ x, z })
    if (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1) break
    target({ x, z, y })
    for (const next of [i + 1, i - 1, i + w, i - w]) {
      if (hasLevel(next, y)) continue
      const to = point(next)
      const near = grid.near(world.blocks, to.x, to.z)
      const p = { x, z, y }
      const floor = stride(p, to.x - x, to.z - z, true, false, near, heightAt, true, body)
      if (
        Math.abs(p.x - to.x) + Math.abs(p.z - to.z) > 0.0001 ||
        Math.abs(floor - y) > 0.41 ||
        ceiling(p.x, p.z, floor, near, body.radius) < floor + body.height - 0.0001 ||
        hasLevel(next, floor)
      )
        continue
      const levels = visited.get(next)
      if (levels) levels.push(floor)
      else visited.set(next, [floor])
      q.push({ i: next, y: floor })
    }
  }
  for (const [name, zone, x, z, , , level] of marks) {
    const p = globalPoint(zone, x, z)
    const y = level ?? heightAt(p.x, p.z)
    const original = { ...p }
    move(p, 0, 0, y, grid.near(world.blocks, p.x, p.z), body.height, 0.002, body.radius)
    if (
      !hasLevel(at(original.x, original.z), y) ||
      !onMap(p.x, p.z) ||
      Math.hypot(p.x - original.x, p.z - original.z) > 0.001
    )
      missed.set(name, { original, y, adjusted: p, levels: visited.get(at(original.x, original.z)) })
  }
  const inaccessible = world.actions.filter((a) => !paths.has(a.id)).map((a) => a.id)
  return {
    leaks,
    count: q.length,
    inaccessible,
    missed,
    paths,
    accessible: (x, z, y = heightAt(x, z)) => !!hasLevel(at(x, z), y),
  }
}
