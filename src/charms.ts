import * as T from 'three'
import type { Game } from './game.ts'
import { type Part, LIGHT, NEON, model, star } from './blocks.ts'
import { blockMaterial, type Uniforms } from './lighting.ts'
import { clamp, cameraLimit, ceiling, fitsHull, smooth, support } from './rules.ts'
import { drawKeepsake } from './keepsakes.ts'
import { keepsakeItems, type Keepsake } from './keepsake-plan.ts'
import { Sparks } from './trinkets.ts'
import { charmUses } from './charm-plan.ts'
import {
  berry,
  blue,
  dial,
  hatch,
  holly,
  leaf,
  mandala,
  marker,
  moon,
  needle,
  pink,
  plane,
  pony,
  raceTrack,
  snowBun,
  yellow,
} from './charm-art.ts'

const tau = 2 * Math.PI
type Point = { x: number; y: number; z: number }
const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)
const directions = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
function describe(p: Point, target: Point) {
  const x = target.x - p.x,
    z = target.z - p.z,
    h = target.y - p.y
  const direction = directions[(8 + Math.round((Math.atan2(x, -z) * 8) / tau)) % 8]
  const d = Math.round(Math.hypot(x, z))
  return (
    (d > 0 ? direction + '方约 ' + d + ' 米' : '就在附近') +
    (Math.abs(h) < 1.6 ? '' : (h > 0 ? '，往上 ' : '，往下 ') + Math.round(Math.abs(h)) + ' 米')
  )
}

export function compassTarget(g: Game) {
  let best: Keepsake | undefined
  let near = Infinity
  for (const item of keepsakeItems) {
    if (item.zone !== g.zone || g.passport.collected.has(item.id)) continue
    const d = dist(item, g.pos)
    if (d < near) {
      best = item
      near = d
    }
  }
  return best
}

// Sample walkable ground at short intervals. A cast stops at the first wall
// or drop and never deploys a marker through a door or down a mine shaft.
function cast(g: Game, limit: number, point: T.Vector3) {
  const p = g.pos,
    dx = -Math.sin(g.yaw),
    dz = -Math.cos(g.yaw)
  point.copy(p)
  const slope = Math.min(0, Math.tan(clamp(g.pitch, -1.46, 1.46)))
  for (let i = 1; i <= limit * 5; i++) {
    const d = i * 0.2,
      x = p.x + d * dx,
      z = p.z + d * dz
    const blocks = g.nearby(x, z)
    const y = support(x, z, point.y, g.terrain(x, z), blocks, 0.247, 0.14)
    if (
      Math.abs(y - point.y) > 0.396 ||
      !fitsHull(x, z, y, blocks, { radius: 0.178, height: 0.686, crouch: 0.686 })
    )
      break
    point.set(x, y, z)
    if (y > p.y + g.body.eye + d * slope) break
  }
}

const raceSeconds = 5
const foxRound = 1.629
const partSize: Record<string, number> = {
  keepsakeWheel1: 0.694,
  keepsakeWheel2: 0.754,
  keepsakeJelly2: 0.783,
  keepsakeHare1: 0.65,
  keepsakeFish1: 0.629,
}
// These acts perform in the world. When held, their physical model already
// supplies the icon. The other acts need a live dial, track or viewfinder.
const worldOnly = new Set([
  'keepsakeHare1',
  'keepsakeHare2',
  'keepsakeKite2',
  'keepsakeFish1',
  'keepsakeFish2',
  'keepsakeWhale2',
])
class Act {
  private usedWith: Game['pack']['hand'] = null
  id: string
  root = new T.Group()
  palm = new T.Group()
  icon: T.Mesh
  parts: T.Mesh[] = []
  sparks: Sparks
  target = new T.Vector3()
  origin = new T.Vector3()
  vector = new T.Vector3()
  times = [0, 0, 0, 0, 0]
  taps = 0
  age = 0
  elapsed = 0
  life = 8
  score = 0
  turn = 0
  round = -1
  phase = 0
  home = false
  zone: string
  revision = -1
  compass?: Keepsake
  constructor(g: Game, id: string, material: T.Material) {
    this.id = id
    this.zone = g.zone
    this.root.name = 'charm-' + id
    this.palm.name = 'palm'
    this.root.add(this.palm)
    this.icon = model(material, (p) => drawKeepsake(p, id))
    this.palm.add(this.icon)
    const piece = (draw: (p: Part) => void, world = false) => {
      const mesh = model(material, draw)
      this.parts.push(mesh)
      ;(world ? this.root : this.palm).add(mesh)
      return mesh
    }
    this.sparks = new Sparks(material)
    ;(worldOnly.has(id) ? this.root : this.palm).add(this.sparks.mesh)
    switch (id) {
      case 'keepsakeHare1':
        for (const col of [pink, blue, berry]) piece((p) => snowBun(p, col), true)
        this.life = 14
        break
      case 'keepsakeHare2':
        for (const k of [0, 1, 2]) piece((p) => holly(p, k), true)
        this.life = 30
        break
      case 'keepsakeKite1':
        piece(hatch)
        break
      case 'keepsakeKite2':
        piece(plane, true)
        this.life = 4.83
        break
      case 'keepsakeFish1':
        for (let i = 0; i < 5; i++) piece(leaf, true).visible = false
        this.life = 65
        break
      case 'keepsakeFish2':
        piece((p) => drawKeepsake(p, id), true)
        this.life = 3.26
        break
      case 'keepsakeComet1':
        for (let i = 0; i < 4; i++) piece((p) => moon(p, i))
        piece((p) => snowBun(p, berry))
        break
      case 'keepsakeComet2':
        this.life = 24
        break
      case 'keepsakeWheel1':
        piece(raceTrack)
        for (const color of [berry, blue]) piece((p) => pony(p, color))
        piece((p) => p.glyph(star, 0, 0, 0, 0.065, 0.093, yellow, NEON))
        this.life = 8.5
        break
      case 'keepsakeWheel2':
        for (let k = 0; k < 3; k++) piece((p) => mandala(p, k))
        this.life = 12
        break
      case 'keepsakeJelly1':
        piece(marker, true)
        piece(dial)
        piece(needle)
        this.life = 120
        break
      case 'keepsakeJelly2':
        piece(dial)
        piece(needle)
        this.life = 45
        break
      case 'keepsakeWhale1':
        piece((p) => p.glyph(star, 0, 0, 0, 0.077, 0.093, yellow, NEON))
        piece((p) => p.glyph(star, 0, 0, 0, 0.053, 0.067, blue, LIGHT))
        this.life = 21
        break
      case 'keepsakeWhale2':
        piece((p) => drawKeepsake(p, id), true)
        this.life = 3.67
        break
    }
  }
  private get won() {
    return this.score >= 6
  }
  private get ready() {
    const t = this.age % foxRound
    return this.round !== Math.floor(this.age / foxRound) && t >= 0.527 && t <= 1.267
  }
  private get stage() {
    return (this.taps - 1) % 3
  }

  play(g: Game) {
    this.usedWith = g.pack.hand
    const first = this.taps === 0
    this.taps++
    this.elapsed = 0
    switch (this.id) {
      case 'keepsakeHare1':
        if (first) cast(g, 3.8, this.target)
        this.times[(this.taps - 1) % 3] = this.age
        return ['小雪兔听见铃响，蹦过来啦。', '蓝围巾也赶来了！', '一家三口都到齐了。'][
          Math.min(2, this.taps - 1)
        ]
      case 'keepsakeHare2':
        if (this.stage === 0) cast(g, 3.4, this.target)
        return [
          '冒出新芽了。再点一下浇水。',
          '花开了。再点一下结出冬青莓。',
          '冬青结满了红果。下次可以换个地方种。',
        ][this.stage]
      case 'keepsakeKite1':
        return this.taps % 2 ? '可颂暖起来了，快再捂一下。' : '面包鸟破壳啦！它正扇着奶油翅膀。'
      case 'keepsakeKite2':
        this.origin.copy(g.pos)
        cast(g, 9.4, this.target)
        return '蓝羽纸飞机出发！试试转身跑，它会飞回来找你。'
      case 'keepsakeFish1': {
        const i = (this.taps - 1) % 5
        const stamp = this.parts[i]
        stamp.visible = true
        cast(g, 3.21, stamp.position)
        stamp.position.y += 0.071
        stamp.rotation.y = g.yaw + Math.PI
        this.times[i] = this.age
        return '叶印朝向前方，已留下 ' + Math.min(5, this.taps) + ' / 5 枚。'
      }
      case 'keepsakeFish2':
        if (first || this.age >= 2.66) {
          this.age = 0
          this.score = 3
          this.origin.copy(g.pos)
          cast(g, 10.61, this.target)
        } else this.score = Math.min(9, this.score + 2)
        return (
          '这次能跳 ' +
          this.score +
          ' 下。' +
          (this.score < 9 ? '趁星光还在，再点一次！' : '打出一整串星星！')
        )
      case 'keepsakeComet1':
        return ['弯弯的月牙。', '上弦月，刚好一半。', '月亮快圆了！', '满月！月兔跳出来吃糕了。'][
          (this.taps - 1) % 4
        ]
      case 'keepsakeComet2':
        this.turn = Math.min(13, this.turn + 5.8)
        return first ? '出发吧！跑起来时，胸针会迎风旋转。' : '又吹来一阵风，风车转得更快了！'
      case 'keepsakeWheel1':
        if (first || this.age >= raceSeconds + 0.799) {
          this.age = this.score = 0
          return '你是红马！五秒内再点六次，抢先冲线。'
        }
        if (this.won) return '红马先到！稍等片刻可以再赛。'
        if (this.age >= raceSeconds) return '蓝马先到，再来一场吧。'
        this.score++
        if (this.won) {
          const time = this.age.toFixed(2)
          this.age = raceSeconds
          return '红马赢了！用时 ' + time + ' 秒。'
        }
        return '加速！还差 ' + (6 - this.score) + ' 下。'
      case 'keepsakeWheel2':
        return ['六瓣樱花镜', '八角雪花镜', '十二芒星镜'][this.stage] + '，再点切换花纹。'
      case 'keepsakeJelly1': {
        if (first || dist(this.target, g.pos) < 2.31) {
          this.home = false
          cast(g, 3.21, this.target)
          return '回航灯点好了。走远后再点一下，红针会指回来。'
        }
        this.home = true
        return '回航灯在' + describe(g.pos, this.target) + '。'
      }
      case 'keepsakeJelly2':
        this.compass = compassTarget(g)
        this.revision = g.passport.revision
        this.zone = g.zone
        return this.compass
          ? this.compass.name + '在' + describe(g.pos, this.compass) + '。'
          : '这片区域没有漏掉的藏品，红针指北。'
      case 'keepsakeWhale1':
        if (first) return '看狐狸头顶，亮起金星时点一下。'
        if (this.ready) {
          this.round = Math.floor(this.age / foxRound)
          this.score++
          return '接住金星！连续 ' + this.score + ' 次。'
        }
        if (this.round === Math.floor(this.age / foxRound)) return '这颗星已经接住了，等下一颗。'
        this.score = 0
        return '差一点！等蓝星变成金星再点。'
      case 'keepsakeWhale2':
        cast(g, 5.4, this.target)
        this.turn = clamp(
          g.body.eye + Math.tan(clamp(g.pitch, -0.84, 0.84)) * dist(g.pos, this.target) * 0.741,
          1.217,
          4.72
        )
        return ['放飞四瓣风车！', '绽开六角雪晶！', '点亮双层星环！'][this.stage]
    }
    return ''
  }

  private project(g: Game) {
    // Opposite the larger wearable toys. Both the coin-sized tool and its
    // active controls use ordinary world depth, with no overlay in photos.
    const camera = g.camera
    this.palm.visible = !(
      g.takingPhoto ||
      g.tripod.viewing ||
      g.hideActor ||
      g.pack.hand === 'camera' ||
      g.pack.hand !== this.usedWith ||
      (this.usedWith === this.id && worldOnly.has(this.id))
    )
    if (!this.palm.visible) return
    const fov = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom
    const axis = this.vector.set(Math.min(0.494, fov * camera.aspect * 0.59), fov * 0.179, -1)
    axis.applyQuaternion(camera.quaternion).normalize()
    const { x, y, z } = camera.position
    const d = 0.663 * cameraLimit(x, y, z, axis.x, axis.y, axis.z, 1.61, g.nearby(x, z), 'aim')
    if (d < 0.126) {
      this.palm.visible = false
      return
    }
    this.palm.position.copy(camera.position).addScaledVector(axis, d)
    this.palm.quaternion.copy(camera.quaternion)
    this.palm.scale.setScalar((partSize[this.id] ?? 0.868) * d * fov * Math.min(0.736, camera.aspect * 0.578))
  }
  update(g: Game, dt: number) {
    this.age += dt
    this.elapsed += dt
    if (this.elapsed > this.life) return false
    const root = this.root,
      icon = this.icon
    root.visible = !(g.seated || g.rides.active || g.dreamBook.riding || g.hideActor)
    if (!root.visible) return true
    this.project(g)
    const slow = g.reduced
    const t = slow ? 0 : this.age
    const parts = this.parts
    const [a, b, c] = parts
    const h = this.elapsed
    const s = this.sparks
    const pulse = slow ? 0 : Math.sin(Math.min(1, h * 3.32) * Math.PI)
    const compact = g.lightMode || g.compact
    const n = compact ? 18 : 42
    const angle = (this.stage * tau) / 3
    icon.scale.setScalar(1 + 0.139 * pulse)
    icon.rotation.set(0, 0.22 * Math.sin(t * 2.04), 0)
    icon.position.set(0, 0.056 * Math.sin(t * 2.166), 0)
    icon.visible = true
    switch (this.id) {
      case 'keepsakeHare1': {
        const yaw = g.yaw
        icon.rotation.z = 0.552 * pulse
        for (let i = 0; i < 3; i++) {
          const q = parts[i]
          q.visible = i < this.taps
          if (!q.visible) continue
          const f = slow ? 1 : smooth(0, 1.158, this.age - this.times[i])
          const side = [0, -0.734, 0.734][i]
          q.position.copy(this.target)
          q.position.x += side * Math.cos(yaw) - Math.sin(yaw) * (1 - f)
          q.position.z -= side * Math.sin(yaw) + Math.cos(yaw) * (1 - f)
          q.position.y += 0.115 + 0.439 * Math.sin(f * Math.PI) + 0.127 * Math.abs(Math.sin(t * 3.829 + i))
          q.rotation.y = yaw + 0.337 * Math.sin(t * 2.672 + i)
          q.scale.setScalar((i === 0 ? 1.223 : 0.877) * (0.191 + f * 0.809))
          if (!slow)
            for (let k = 0; k < 4; k++) {
              const u = (k * 0.217 + t) % 1
              s.add(
                q.position.x + 0.213 * Math.sin(k),
                q.position.y + 0.571 + u * 0.485,
                q.position.z,
                0.046 * (1 - u)
              )
            }
        }
        break
      }
      case 'keepsakeHare2': {
        for (let i = 0; i < 3; i++) {
          const q = parts[i]
          q.position.copy(this.target)
          q.position.y += 0.099
          q.visible = i === 0 || i === this.stage
          q.scale.setScalar(1.21 * (i !== this.stage || slow ? 1 : 0.237 + 0.763 * smooth(0, 0.523, h)))
        }
        if (!slow && h < 1.57)
          for (let i = 0; i < n; i++) {
            const f = h / 1.57
            s.add(
              this.target.x + 0.39 * Math.cos(i),
              this.target.y + 0.19 + f * (0.786 + 0.136 * (i % 4)),
              this.target.z + 0.39 * Math.sin(i),
              0.046 * (1 - f)
            )
          }
        break
      }
      case 'keepsakeKite1':
        a.visible = this.taps % 2 === 0
        icon.position.y += 0.119 * Math.sin(t * 4.4)
        a.position.copy(icon.position)
        a.rotation.z = 0.075 * Math.sin(t * 7.6)
        icon.rotation.z = a.rotation.z
        if (!slow)
          for (let i = 0; i < n / 3; i++) {
            const f = (i * 0.125 + t) % 1
            s.add(Math.sin(i * 1.89) * 0.229, 0.213 + f * 0.317, -0.089, 0.046 * (1 - f))
          }
        break
      case 'keepsakeKite2': {
        const f = slow ? 0.28 : Math.min(1, h / 4.67)
        const u = f < 0.5 ? smooth(0, 0.5, f) : 1 - smooth(0.5, 1, f)
        const p = f < 0.5 ? this.origin : g.pos
        a.position.copy(p).lerp(this.target, u)
        a.position.x += 0.601 * Math.sin(f * tau)
        const y = ceiling(
          a.position.x,
          a.position.z,
          a.position.y,
          g.nearby(a.position.x, a.position.z),
          0.346
        )
        a.position.y = Math.min(y - 0.21, a.position.y + 1.067 + 1.151 * Math.sin(f * Math.PI))
        a.rotation.set(
          -0.167 * Math.cos(f * tau),
          Math.atan2(this.target.x - p.x, this.target.z - p.z) + Math.PI * smooth(0.429, 0.587, f),
          0.32 * Math.sin(f * tau),
          'YXZ'
        )
        a.scale.setScalar(slow ? 0.623 : 0.079 + 0.773 * Math.min(1, f * 7, (1 - f) * 7))
        if (!slow)
          for (let i = 0; i < 9; i++) {
            const t = (i * 0.115 + h) % 1
            s.add(
              a.position.x - 0.85 * t * Math.sin(a.rotation.y),
              a.position.y - 0.227 * t,
              a.position.z - 0.85 * t * Math.cos(a.rotation.y),
              0.073 * (1 - t)
            )
          }
        break
      }
      case 'keepsakeFish1':
        icon.rotation.z = -0.639 * pulse
        for (let j = 0; j < 5; j++)
          if (parts[j].visible) {
            parts[j].scale.setScalar(slow ? 1 : 1 + 0.24 * (1 - smooth(0, 0.41, this.age - this.times[j])))
          }
        break
      case 'keepsakeFish2': {
        const f = slow ? 0.593 : Math.min(1, this.age / 2.66)
        a.position.copy(this.origin).lerp(this.target, f)
        const bounce = Math.abs(Math.sin(f * this.score * Math.PI))
        a.position.y += 0.178 + 0.771 * (1 - f) * bounce
        a.rotation.set(f * 11, f * 13, 0)
        a.scale.setScalar(0.49 + 0.278 * bounce)
        const r = 0.14 + 0.591 * bounce
        for (let j = 0; j < n; j++) {
          const t = (j * tau) / n
          s.add(
            a.position.x + Math.cos(t) * r,
            a.position.y - 0.116 + Math.sin(t * 5) * 0.063,
            a.position.z + Math.sin(t) * r,
            0.064
          )
        }
        break
      }
      case 'keepsakeComet1': {
        const k = (this.taps - 1) % 4
        icon.visible = false
        for (let j = 0; j < 4; j++) parts[j].visible = k === j
        parts[4].visible = k === 3
        parts[4].position.set(0, -0.369 + 0.059 * Math.abs(Math.sin(t * 3.26)), 0.322)
        parts[4].scale.setScalar(0.842)
        break
      }
      case 'keepsakeComet2': {
        this.turn *= Math.exp(-1.343 * dt)
        const wind = Math.min(16, 1.117 + g.speed * 1.319 + this.turn)
        if (!slow) this.phase = (this.phase + wind * dt) % tau
        icon.rotation.z = slow ? this.taps * 0.785 : this.phase
        if (!slow)
          for (let j = 0; j < (compact ? 6 : 12); j++) {
            const q = (j * 0.093 + t * 1.3) % 1
            s.add(0.291 - 0.719 * q, 0.073 * ((j % 7) - 3), -0.134, 0.026 * wind * (1 - q), 0.019, 0.027)
          }
        break
      }
      case 'keepsakeWheel1': {
        icon.visible = false
        const progress = Math.min(1, this.score / 6)
        const other = this.won ? 0.852 : Math.min(1, this.age / raceSeconds)
        b.position.set(-0.568 + 1.131 * progress, 0.162 + 0.076 * pulse, 0.124)
        c.position.set(-0.568 + 1.131 * other, -0.263 + 0.062 * Math.abs(Math.sin(t * 7)), 0.124)
        b.scale.setScalar(0.818)
        c.scale.setScalar(0.818)
        parts[3].visible = this.won || this.age >= raceSeconds
        parts[3].position.set(0.526, this.won ? 0.176 : -0.237, 0.257)
        break
      }
      case 'keepsakeWheel2':
        icon.visible = false
        for (let k = 0; k < 3; k++) {
          parts[k].visible = k === this.stage
          parts[k].rotation.z = t * (k % 2 ? -1.101 : 0.893)
        }
        break
      case 'keepsakeJelly1':
      case 'keepsakeJelly2': {
        const lamp = this.id === 'keepsakeJelly1'
        const face = lamp ? b : a,
          arrow = lamp ? c : b
        if (lamp) {
          a.position.copy(this.target)
          a.scale.setScalar(0.727)
          a.rotation.y = g.yaw
        } else if (this.zone !== g.zone || this.revision !== g.passport.revision) {
          this.compass = compassTarget(g)
          this.zone = g.zone
          this.revision = g.passport.revision
        }
        const point = lamp ? this.target : this.compass
        const dx = point ? point.x - g.pos.x : 0,
          dz = point ? point.z - g.pos.z : -1
        face.visible = arrow.visible = !lamp || this.home
        icon.visible = !face.visible
        arrow.position.z = 0.096
        arrow.rotation.z = -Math.atan2(dx, -dz) - g.yaw
        if (face.visible && point && Math.abs(point.y - g.pos.y) > 1.6) {
          const sign = Math.sign(point.y - g.pos.y)
          for (let j = -2; j <= 2; j++) s.add(j * 0.063, sign * (0.713 - 0.051 * Math.abs(j)), 0.03, 0.074)
        }
        break
      }
      case 'keepsakeWhale1':
        if (this.score > 0 && this.round + 1 < Math.floor(this.age / foxRound)) this.score = 0
        a.visible = this.ready
        b.visible = !this.ready
        a.position.set(0, 0.532, 0.066)
        b.position.copy(a.position)
        if (this.ready) icon.scale.setScalar(1.161)
        for (let j = 0; j < Math.min(this.score, 8); j++) s.add((j - 3.5) * 0.081, -0.447, 0.077, 0.052)
        break
      case 'keepsakeWhale2': {
        const f = slow ? 0.39 : Math.min(1, h / 3.61)
        const cap = ceiling(
          this.target.x,
          this.target.z,
          this.target.y,
          g.nearby(this.target.x, this.target.z),
          0.41
        )
        const lift = Math.min(this.turn, cap - this.target.y - 0.67)
        a.position.copy(this.target)
        a.position.y += 0.247 + lift * smooth(0, 0.276, f)
        a.rotation.z = angle + f * 12
        a.visible = f < 0.341
        icon.rotation.z = t * 2.124
        const q = smooth(0.213, 0.939, f)
        const arms = [4, 6, 8][this.stage]
        const petals = compact ? 24 : 48
        for (let j = 0; j < petals; j++) {
          const h = ((j % arms) * tau) / arms
          const k = (Math.floor(j / arms) + 1) / Math.ceil(petals / arms)
          const r = k * Math.sqrt(q) * Math.min(1.85, lift * 1.24)
          const theta = h + q * 4.22 + k * (this.stage === 1 ? 0 : 0.938)
          const y = r * Math.sin(theta) - 0.409 * q * q
          s.add(
            a.position.x + Math.cos(theta) * r * Math.cos(g.yaw),
            a.position.y + y,
            a.position.z - Math.cos(theta) * r * Math.sin(g.yaw),
            0.166 * (1 - q),
            0.168 * (1 - q),
            0.132,
            theta
          )
        }
        break
      }
    }
    s.draw()
    return true
  }
  dispose() {
    this.root.removeFromParent()
    this.root.traverse((node) => {
      if (node instanceof T.Mesh) node.geometry.dispose()
    })
  }
}

// A charm is a transient local performance. It neither equips a page reward
// nor mutates the passport, seats, world colliders or shared scene timeline.
export class Charms {
  private scene: T.Scene
  private uniforms: Uniforms
  private material?: T.ShaderMaterial
  private act?: Act
  constructor(scene: T.Scene, u: Uniforms) {
    this.scene = scene
    this.uniforms = u
  }
  play(g: Game, id: string): string {
    if (!Object.hasOwn(charmUses, id) || !g.passport.collected.has(id)) return '先在地图上找到这件藏品。'
    if (g.seated || g.rides.active || g.dreamBook.riding) return '先离开座位，再试试这件藏品。'
    if (!this.act || this.act.id !== id) {
      this.clear()
      this.material ??= blockMaterial(this.uniforms, true)
      this.act = new Act(g, id, this.material)
      this.scene.add(this.act.root)
    }
    const hint = this.act.play(g)
    this.act.update(g, 0)
    return hint
  }
  update(g: Game, dt: number) {
    if (this.act && !this.act.update(g, dt)) this.clear()
  }
  clear() {
    this.act?.dispose()
    this.act = undefined
  }
  dispose() {
    this.clear()
    this.material?.dispose()
    this.material = undefined
  }
}
