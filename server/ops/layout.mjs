// Extract the same furniture transforms and clear spawn positions the solo
// engine uses. Only the browser needs the furniture. The runtime relay doesn't
// import Three.js, build a scene, or calculate collisions.
import { writeFileSync } from 'node:fs'
import { Scene } from 'three'
import { Build } from '../.engine/src/blocks.ts'
import { connect, construct } from '../.engine/src/world.ts'
import { landZones, CollisionGrid, heightAt, move, onMap, inHouse } from '../.engine/src/rules.ts'
import { Toys } from '../.engine/src/toys.ts'

const world = new Build()
for (const zone of landZones) connect(world, zone, construct(zone, true).build)
const furniture = world.actions.filter(
  (a) => a.id === 'bed' || a.id.startsWith('seat') || a.id.startsWith('bench')
)
if (!furniture.some((a) => a.id === 'bed') || new Set(furniture.map((a) => a.id)).size !== furniture.length)
  throw Error('请核对家具互动点，必须有床且编号唯一')
const grid = new CollisionGrid()
const launcher = new Toys(new Scene(), {})
const starts = []
for (let row = -20; row <= 3; row++) {
  for (let column = -15; column <= 15; column++) {
    const x = column * 0.85,
      z = 11.09 + row * 0.85,
      y = heightAt(x, z)
    const p = { x, y, z }
    const blocks = grid.near(world.blocks, x, z)
    move(p, 0, 0, y, blocks)
    if (!onMap(x, z) || inHouse(x, z) || Math.hypot(x - p.x, z - p.z) >= 0.01) continue
    // Keep starting spots clear for the first shared launch.
    const path = world.blocks.filter(
      (b) => Math.abs(b.x - x) <= 1.5 + b.w + b.d && Math.abs(b.z - z + 8.5) <= 10 + b.w + b.d
    )
    const error = launcher.launch(
      {
        pos: p,
        yaw: 0,
        grounded: true,
        crouchBlend: 0,
        zone: 'garden',
        indoors: false,
        first: false,
        distance: 5.17,
        time: 0,
        build: { blocks: path },
      },
      'sakura'
    )
    launcher.clear()
    if (!error) starts.push({ x: +x.toFixed(3), y, z: +z.toFixed(3) })
  }
}
const priority = (p) => (p.z === 11.09 && Math.abs(p.x) === 1.7 ? 0.5 : Math.hypot(p.x, p.z - 11.09))
starts.sort((a, b) => priority(a) - priority(b))
if (starts.length < 100) throw Error('出生点不足 100 个')
for (const [key, value] of Object.entries({ starts, furniture })) {
  writeFileSync(
    new URL('../.engine/src/' + key + '.ts', import.meta.url),
    'export const ' + key + ' = ' + JSON.stringify(value) + '\n'
  )
}
console.log('已同步', starts.length, '个出生点和', furniture.length, '处座位')
