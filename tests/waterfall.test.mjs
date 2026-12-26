import assert from 'node:assert/strict'
import test from 'node:test'
import { bodyFor, preset } from '../src/avatar-models.ts'
import { CASCADE } from '../src/blocks.ts'
import { CollisionGrid, heightAt, stride } from '../src/rules.ts'
import { construct } from '../src/world.ts'

const { build } = construct('ridge')
const local = build.bricks.filter((b) => Math.abs(b.x - 94) < 5 && Math.abs(b.z - 55) < 7)
const top = (b) => b.y + b.h / 2
const bottom = (b) => b.y - b.h / 2
const pools = local.filter((b) => b.color === 0x4897ab || b.color === 0x477893)

function covers(b, x, z) {
  const c = Math.cos(b.angle)
  const s = Math.sin(b.angle)
  return (
    Math.abs((x - b.x) * c - (z - b.z) * s) <= b.w / 2 && Math.abs((x - b.x) * s + (z - b.z) * c) <= b.d / 2
  )
}

test('snowy stones and falling water cover both pond rims, including all four corners', () => {
  assert.equal(pools.length, 2)
  for (const pool of pools) {
    const banks = local.filter((b) => bottom(b) < top(pool) && top(b) > top(pool) + 0.008)
    const check = (x, z) => {
      assert.ok(
        banks.some((b) => covers(b, x, z)),
        'exposed pond rim at ' + [x, z]
      )
    }
    for (const side of [-1, 1]) {
      for (let i = -128; i <= 128; i++) {
        check(pool.x + (i * pool.w) / 256, pool.z + (side * pool.d) / 2)
        check(pool.x + (side * pool.w) / 2, pool.z + (i * pool.d) / 256)
      }
    }
  }
})

test('each spray and ripple enters the water, with no white streaks beyond the banks', () => {
  const streaks = local.filter((b) => [0x76c5db, 0xc1e8ef, 0x77c6d6].includes(b.color))
  const spray = local.filter((b) => b.kind === CASCADE && b.y < 1)
  assert.ok(streaks.length && spray.length)
  for (const b of [...spray, ...streaks]) {
    const pool = pools.find((p) => covers(p, b.x, b.z))
    assert.ok(pool && bottom(b) < top(pool) && top(b) > top(pool))
    for (const s of [-1, 1]) {
      assert.ok(covers(pool, b.x + (s * b.w) / 2, b.z + (s * b.d) / 2))
    }
  }
  for (const b of spray) {
    assert.ok(local.some((a) => a.kind === CASCADE && a.h > 8 && covers(a, b.x, b.z - b.d / 2)))
  }
})

test('both shallows and the suspended crossing remain traversable at full avatar width', () => {
  const body = bodyFor({ ...preset('lumi'), stature: 105, breadth: 108, head: 107 })
  const grid = new CollisionGrid()
  for (const [from, to, z, y] of [
    [90.6, 97.6, 52.5, 8.8],
    [90, 98, 58, 0],
    [86.5, 100, 58, 8.8],
  ]) {
    const p = { x: from, y, z }
    for (let i = 0; i < (to - from) * 10; i++) {
      const blocks = grid.near(build.blocks, p.x, p.z)
      const floor = stride(p, 0.1, 0, true, false, blocks, heightAt, false, body)
      assert.ok(Math.abs(p.y - floor) < 0.001)
    }
    assert.ok(Math.abs(p.x - to) < 0.001 && Math.abs(p.z - z) < 0.001 && Math.abs(p.y - y) < 0.001)
  }
})
