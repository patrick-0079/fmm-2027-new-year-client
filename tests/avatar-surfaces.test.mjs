import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { player, residents } from '../src/actors.ts'
import { standardBody } from '../src/avatar-models.ts'
import { Build } from '../src/blocks.ts'
import { Motion } from '../src/district.ts'
import { WhaleVisit } from '../src/dream-whale.ts'
import { panel } from '../src/textiles.ts'
import { seaLife } from '../src/tide-life.ts'
import { ensemble, faces, hairstyles, pins, suits } from '../src/wardrobe.ts'
import { starWhale } from '../src/whale.ts'

// Decode the real instance buffer, projecting each box onto its own axes.
// Only boxes with a shared orientation are compared. A positive volume
// intersection excludes adjacent voxels that just meet along a seam.
function boxes(mesh, attached = false) {
  const { offset, extent, paint } = mesh.geometry.attributes
  const scale = attached ? mesh.scale : new T.Vector3(1, 1, 1)
  const origin = attached ? mesh.position : new T.Vector3()
  return Array.from({ length: mesh.geometry.instanceCount }, (_, i) => {
    const x = origin.x + offset.getX(i) * scale.x
    const z = origin.z + offset.getZ(i) * scale.z
    const c = offset.getW(i)
    const s = extent.getW(i)
    return {
      c,
      s,
      centre: [x * c - z * s, origin.y + offset.getY(i) * scale.y, z * c + x * s],
      size: [extent.getX(i) * scale.x, extent.getY(i) * scale.y, extent.getZ(i) * scale.z],
      surface: paint.getW(i),
      label: (mesh.name || 'base') + i,
    }
  })
}

function check(parts, label) {
  const epsilon = 0.000002
  for (const [i, a] of parts.entries()) {
    for (let j = 0; j < i; j++) {
      const b = parts[j]
      if (a.c !== b.c || a.s !== b.s) continue
      let touching = false
      let axis = -1
      for (let k = 0; k < 3; k++) {
        const distance = Math.abs(a.centre[k] - b.centre[k])
        if ((a.size[k] + b.size[k]) / 2 - distance < epsilon) {
          touching = true
          break
        }
        if (Math.abs(distance - Math.abs(a.size[k] - b.size[k]) / 2) < epsilon) axis = k
      }
      if (!touching && axis >= 0)
        assert.fail(`${label}: ${a.label} and ${b.label} share a face on ${'xyz'[axis]}`)
    }
  }
}

function joint(mesh) {
  return boxes(mesh).concat(
    mesh.children.filter((o) => o.visible && o.geometry).flatMap((o) => boxes(o, true))
  )
}

test('dyed hair keeps a continuous raised highlight across the rear of the head', () => {
  const rig = player(new T.Scene(), new T.Camera(), {})
  rig.applyAppearance(standardBody, ensemble('berry'))
  const parts = boxes(rig.root.getObjectByName('hair'))
  const hair = parts.filter((p) => p.surface === panel.hair)
  const rear = (p) => p.centre[2] - p.size[2] / 2
  const base = Math.min(...hair.map(rear))
  const highlight = parts.filter((p) => p.surface === panel.light && p.centre[2] < -0.38)
  assert.ok(highlight.some((p) => p.size[0] > 0.24 && p.centre[0] === 0))
  assert.ok(highlight.every((p) => rear(p) < base - 0.005))
})

test('haircuts, headwear, expressions and outfit attachments have no shared faces', () => {
  const rig = player(new T.Scene(), new T.Camera(), {})
  const [head, body, sleeve, leg] = rig.root.children
  rig.wreath.visible = false
  rig.starClip.visible = false
  for (const suit of suits) {
    const look = ensemble(suit)
    rig.applyAppearance(standardBody, look)
    rig.update(0, 0, 0, false, true, false, 1.7, -1, 0, 0, true)
    for (const jointMesh of [head, body, sleeve, leg]) check(joint(jointMesh), suit)
  }
  const look = ensemble('berry')
  for (const style in hairstyles) {
    for (const headwear of ['none', ...suits]) {
      for (const pin in pins) {
        rig.applyAppearance(standardBody, { ...look, style, head: headwear, pin })
        rig.starClip.visible = pin === 'clip'
        check(joint(head), [style, headwear, pin].join('/'))
      }
    }
    rig.starClip.visible = false
    for (const face in faces) {
      rig.applyAppearance(standardBody, { ...look, style, face })
      check(joint(head), style + '/' + face)
    }
  }
})

test('residents, schooling fish, rays and both articulated whales keep distinct face depths', () => {
  const scene = new T.Scene()
  const b = new Build()
  const m = new Motion(b, scene)
  seaLife(m, b.root)
  m.init({})
  residents(scene, {})
  new WhaleVisit({ scene, u: {} })
  m.moving(b.root, starWhale)
  m.init({})
  scene.traverse((mesh) => {
    if (mesh.geometry) check(boxes(mesh), 'moving model')
  })
})
