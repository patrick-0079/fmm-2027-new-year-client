import * as T from 'three'
import type { Ball, Impact, Point } from './protocol.ts'
import { arc, solid } from './motion.ts'
import { rink, teams, randomSource } from './rink.ts'
type Chip = Point & { v: Point; age: number; life: number; color: number }
type Trail = { p: Point; v: Point; age: number; team: number }
const pool = (size: number, geo: T.BufferGeometry) => {
  const group = new T.InstancedMesh(geo, new T.MeshBasicMaterial(), size)
  group.frustumCulled = false
  group.count = 0
  group.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return group
}
const model = new T.Object3D(),
  tint = new T.Color()
function dot(pool: T.InstancedMesh, p: Point, size: number, c: number, rotation = 0) {
  if (pool.count >= pool.instanceMatrix.count) return
  model.position.set(p.x, p.y, p.z)
  model.scale.setScalar(size)
  model.rotation.set(rotation * 0.5, rotation, rotation * 0.7)
  model.updateMatrix()
  pool.setMatrixAt(pool.count, model.matrix)
  pool.setColorAt(pool.count++, tint.setHex(c))
}
export class Effects {
  private particles: Chip[] = []
  private rnd = randomSource(953)
  private shot = pool(48, new T.IcosahedronGeometry(1, 1))
  private specks = pool(520, new T.BoxGeometry(1, 1, 1))
  private tails = pool(350, new T.IcosahedronGeometry(1, 0))
  private guide = pool(36, new T.BoxGeometry(1, 1, 1))
  private bands = pool(48, new T.IcosahedronGeometry(1, 1))
  constructor(scene: T.Scene) {
    // A translucent coloured rim keeps white snowballs visible over snow.
    const mat = this.bands.material as T.MeshBasicMaterial
    mat.transparent = true
    mat.opacity = 0.75
    mat.side = T.BackSide
    mat.depthWrite = false
    scene.add(this.shot, this.specks, this.tails, this.guide, this.bands)
  }
  impact(q: Impact, low: boolean, reduced: boolean) {
    if (reduced) return
    const n = low ? 6 : q.kind === 3 ? 55 : 21
    for (let i = 0; i < n && this.particles.length < 500; i++) {
      const a = this.rnd() * Math.PI * 2,
        s = 0.5 + this.rnd() * 3.4
      const v = { x: Math.sin(a) * s, y: this.rnd() * 4.1 + 0.75, z: Math.cos(a) * s }
      this.particles.push({
        x: q.x,
        y: q.y,
        z: q.z,
        age: 0,
        life: 0.27 + this.rnd() * 0.38,
        color: i % 3 ? 0xffffff : ([0x94d4f8, 0x70ffff, 0xff9db2, 0xffd367][q.kind] ?? 0xffffff),
        v,
      })
    }
  }
  draw(
    dt: number,
    low: boolean,
    reduced: boolean,
    balls: Ball[],
    team: (id: number) => number,
    age: number,
    forecast?: Trail,
    preview?: Trail
  ) {
    const pools = [this.shot, this.bands, this.tails, this.specks, this.guide]
    for (const g of pools) g.count = 0
    if (!reduced) {
      let live = 0
      for (const q of this.particles) {
        q.age += dt
        if (q.age > q.life) continue
        this.particles[live++] = q
        if (low && live > 96) continue
        const pos = arc(q, q.v, q.age)
        if (pos.y >= 0) dot(this.specks, pos, 0.095 * (1 - q.age / q.life), q.color, q.age * 11)
      }
      this.particles.length = live
    }
    const ball = (p: Point, v: Point, t: number, side: number) => {
      let pt = arc(p, v, t)
      if (solid(pt, rink.ball) && t > 0) pt = p
      dot(this.shot, pt, 0.147, 0xffffff)
      dot(this.bands, pt, 0.18, side === 0 ? 0x8162c6 : teams[side])
      if (!reduced)
        for (let i = 1; i <= (low ? 1 : 5); i++)
          dot(this.tails, arc(p, v, t - i * 0.014), 0.1 - 0.012 * i, i % 2 ? teams[side] : 0xffffff)
    }
    for (const b of balls) ball(b, b.v, age, team(b.owner))
    if (forecast) ball(forecast.p, forecast.v, forecast.age, forecast.team)
    if (preview) {
      for (let j = 1; j <= 80; j++) {
        const p = arc(preview.p, preview.v, 0.0175 * j)
        if (solid(p, rink.ball)) {
          dot(this.guide, p, 0.079, 0xffd566, 0.66)
          break
        }
        if (j > 4 && j % 4 === 0) dot(this.guide, p, 0.034 + j * 0.00054, 0xffffff, 0.77)
      }
    }
    for (const g of pools) {
      g.instanceMatrix.needsUpdate = true
      if (g.instanceColor) g.instanceColor.needsUpdate = true
    }
  }
}
