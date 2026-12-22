import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Build } from '../src/blocks.ts'
import { towerFirs } from '../src/town.ts'
import { construct } from '../src/world.ts'

// The axis-aligned envelope is conservative for the angled bakery and florist.
function bounds(b) {
  const c = Math.abs(Math.cos(b.angle)),
    s = Math.abs(Math.sin(b.angle))
  const dx = (c * b.w + s * b.d) / 2,
    dz = (s * b.w + c * b.d) / 2
  return {
    left: b.x - dx,
    right: b.x + dx,
    back: b.z - dz,
    front: b.z + dz,
    lo: b.y - b.h / 2,
    hi: b.y + b.h / 2,
  }
}
function gap(a, b) {
  return Math.max(
    a.left - b.right,
    b.left - a.right,
    a.back - b.front,
    b.back - a.front,
    a.lo - b.hi,
    b.lo - a.hi
  )
}
test('both snow firs clear the clocktower, windows, shops and street planters', (t) => {
  const group = new Build()
  towerFirs(group.root)
  const town = construct('town').build
  const tag = (b) => JSON.stringify(b)
  const tags = new Set(group.bricks.map(tag))
  const near = town.bricks.filter((b) => Math.abs(b.x) < 19 && b.z < -10 && b.y + b.h / 2 > 0.035)
  const trees = near.filter((b) => tags.has(tag(b)))
  assert.equal(trees.length, group.bricks.length)
  const walls = near.filter((b) => !tags.has(tag(b))).map(bounds)
  for (const side of [-1, 1]) {
    const crown = trees.filter((b) => Math.sign(b.x) === side).map(bounds)
    assert.ok(crown.length > 40)
    let margin = Infinity
    for (const piece of crown) for (const wall of walls) margin = Math.min(margin, gap(piece, wall))
    t.diagnostic('tree ' + side + ' minimum gap ' + margin.toFixed(3))
    assert.ok(margin > 0.18)
  }
})
