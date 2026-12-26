import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Charms, compassTarget } from '../src/charms.ts'
import { charmUses } from '../src/charm-plan.ts'
import { Trinkets } from '../src/trinkets.ts'
import { Passport } from '../src/core/passport.ts'
import { keepsakeItems } from '../src/keepsake-plan.ts'
import { collider } from '../src/rules.ts'
import { avatarModels } from '../src/avatar-models.ts'

function setup(reduced = false) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 16 / 9, 0.047, 165)
  camera.position.set(0, 1.53, 0)
  camera.updateMatrixWorld()
  const passport = new Passport()
  for (const id of Object.keys(charmUses)) passport.collect(id)
  const g = {
    camera,
    passport,
    hero: { root: new T.Group() },
    pos: new T.Vector3(),
    zone: 'ridge',
    speed: 2.8,
    grounded: true,
    pitch: -0.121,
    yaw: 0,
    body: avatarModels.fufu,
    terrain: () => 0,
    nearby: () => [],
    lightMode: false,
    compact: false,
    tripod: { viewing: false, lens: camera },
    pack: { hand: null },
    takingPhoto: false,
    hideActor: false,
    rides: { active: null },
    dreamBook: { riding: false },
    seated: null,
    crouchBlend: 0,
    reduced,
  }
  g.hero.root.visible = false
  const charms = new Charms(scene, {})
  const use = (id) => charms.play(g, 'keepsake' + id)
  const tick = (dt) => charms.update(g, dt)
  return { g, scene, charms, use, tick }
}
test('each first and second find has one local action, independent of page companions and saved stamps', () => {
  const expected = keepsakeItems.filter((q) => /[12]$/.test(q.id)).map((q) => q.id)
  assert.equal(expected.length, 14)
  assert.deepEqual(Object.keys(charmUses).sort(), expected.sort())
  for (const weak of [false, true]) {
    const { g, scene, charms, tick } = setup(weak)
    const saved = g.passport.save()
    tick(1)
    assert.equal(scene.children.length, 0)
    charms.play(g, 'toString')
    charms.play(g, 'keepsakeWheel3')
    assert.equal(scene.children.length, 0)
    const toys = new Trinkets(scene, {})
    toys.play(g, 'hare')
    for (const id of expected) {
      for (let taps = 0; taps < 5; taps++) {
        assert.ok(charms.play(g, id).length)
        tick(0.196)
        const root = scene.getObjectByName('charm-' + id)
        assert.ok(root?.visible)
        assert.equal(scene.children.length, 2)
        root.updateMatrixWorld(true)
        root.traverse((item) => assert.ok(item.matrixWorld.elements.every(Number.isFinite)))
        const palm = root.getObjectByName('palm')
        const trinket = scene.getObjectByName('trinket-hare')
        assert.ok(trinket.visible)
        assert.ok(palm.position.clone().project(g.camera).x > 0.24)
        assert.ok(trinket.position.clone().project(g.camera).x < -0.24)
      }
      tick(130)
      assert.equal(scene.children.length, 1)
    }
    assert.deepEqual(g.passport.save(), saved)
    assert.deepEqual(g.pos.toArray(), [0, 0, 0])
    toys.dispose()
    charms.dispose()
    charms.dispose()
    assert.equal(scene.children.length, 0)
  }
})

test('compass tracks the next remaining find with its real altitude and can be used after completing a page', () => {
  const { g, use, tick } = setup()
  const goal = compassTarget(g)
  assert.equal(goal.id, 'keepsakeWheel3')
  assert.ok(use('Jelly2').includes(goal.name))
  g.passport.collect(goal.id)
  tick(0.12)
  assert.equal(compassTarget(g), undefined)
  assert.match(use('Jelly2'), /指北/)
  g.zone = 'courage'
  assert.match(use('Jelly2'), /往下/)
  g.zone = 'hill'
  assert.match(use('Jelly2'), /往上/)
})

test('aimed casts stop at walls, stamps retain only the five latest headings, and a beacon points home', () => {
  const { g, scene, use, tick, charms } = setup()
  g.nearby = () => [collider(0, -2.17, 3, 0.35, 0, -0.2, 4)]
  use('Hare2')
  use('Hare2')
  use('Hare2')
  const plant = scene.children[0]
  const fruit = plant.children.at(-1)
  assert.ok(fruit.visible && fruit.position.z > -2)
  for (let i = 0; i < 9; i++) {
    g.yaw += 0.47
    use('Fish1')
    tick(0.1)
  }
  const leaves = scene.children[0].children.slice(-5)
  assert.equal(leaves.filter((q) => q.visible).length, 5)
  assert.equal(new Set(leaves.map((q) => q.rotation.y)).size, 5)
  g.yaw = 0
  use('Jelly1')
  g.pos.x = 27
  assert.match(use('Jelly1'), /西方约 27 米/)
  g.takingPhoto = true
  tick(0.2)
  assert.equal(scene.getObjectByName('palm').visible, false)
  g.rides.active = 'skyBoat'
  tick(0.03)
  assert.equal(scene.children[0].visible, false)
  charms.clear()
  assert.equal(scene.children.length, 0)
})

test('quick slots support the pony sprint, star timing window and extra skips without spamming the score', () => {
  const { use, tick } = setup()
  assert.match(use('Wheel1'), /五秒/)
  for (let j = 0; j < 5; j++) {
    tick(0.271)
    use('Wheel1')
  }
  tick(0.218)
  assert.match(use('Wheel1'), /红马赢了/)
  tick(1)
  use('Wheel1')
  tick(5.2)
  assert.match(use('Wheel1'), /蓝马先到/)
  use('Whale1')
  assert.match(use('Whale1'), /差一点/)
  tick(0.761)
  assert.match(use('Whale1'), /连续 1 次/)
  assert.match(use('Whale1'), /已经接住/)
  tick(1.627)
  assert.match(use('Whale1'), /连续 2 次/)
  for (const n of [3, 5, 7, 9, 9]) assert.match(use('Fish2'), new RegExp('跳 ' + n + ' 下'))
  tick(2.75)
  assert.match(use('Fish2'), /跳 3 下/)
})
