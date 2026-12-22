import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contact, contacts, makeSpace } from '../src/contacts.ts'

const body = { x: 0, y: 0, z: 0, radius: 0.3, height: 1.7 }
test('swept snowballs intersect the nearest body or a head with no tunnelling', () => {
  const time = contact(body, { x: 0, y: 1, z: 4 }, { x: 0, y: 0, z: -45 }, 0.2, 0.1)
  assert(time > 0.07 && time < 0.08)
  assert.equal(contact(body, { x: 0, y: 2, z: 0 }, { x: 0, y: -2, z: 0 }, 1, 0.1).toFixed(3), '0.100')
  assert.equal(contact(body, { x: 0, y: 2, z: 4 }, { x: 0, y: 0, z: -45 }, 0.2, 0.1), undefined)
  assert.equal(contact(body, { x: 0, y: 1, z: 4 }, { x: 0, y: 0, z: -45 }, 0.05, 0.1), undefined)
})
test('only present neighbours block, and a throw cannot hit its originator', () => {
  let frame,
    trace,
    prepare,
    off = 0
  const bodies = new Map([
    [1, body],
    [2, { ...body, z: 4 }],
    [null, { ...body, z: 2 }],
  ])
  const dispose = contacts(
    {
      peers: () => [1, 2],
      readBody: (id) => bodies.get(id),
      on: (_, cb) => {
        frame = cb
        return () => off++
      },
      trace: (cb) => {
        trace = cb
        return () => off++
      },
      contacts: (cb) => {
        prepare = cb
        return () => off++
      },
    },
    3
  )
  frame()
  const v = { x: 0, y: 0, z: 1 }
  assert(trace({ x: 0, y: 1, z: 0 }, v, 6, 0.1, 1) > 1)
  assert(trace({ x: 0, y: 1, z: 2 }, v, 6, 0.1, null) > 1)
  assert.equal(typeof prepare({ x: 0, y: 0, z: 2 }), 'function')
  bodies.delete(null)
  frame()
  assert.equal(trace({ x: 0, y: 1, z: 0 }, v, 6, 0.1, 1), undefined)
  assert.equal(prepare({ x: 0, y: 0, z: 2 }), undefined)
  dispose()
  assert.equal(off, 3)
})
test('spawns skip occupied spots and walls on the same floor', () => {
  const tried = []
  const api = {
    readPose: () => body,
    correctPose: (p) => {
      tried.push(p)
      return tried.length === 2
    },
  }
  makeSpace(api, [{ ...body, y: 4 }])
  assert.equal(tried.length, 0)
  makeSpace(api, [body])
  assert.equal(tried.length, 2)
  for (const p of tried) assert(Math.hypot(p.x, p.z) > 1)
})
