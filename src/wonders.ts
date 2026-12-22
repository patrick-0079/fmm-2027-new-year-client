import * as T from 'three'
import { color3 } from './lighting.ts'
import { smooth } from './rules.ts'
import type { Game } from './game.ts'
import type { Action } from './blocks.ts'
import type { Secret } from './inventory.ts'
import { JELLY } from './wild.ts'
import { WHALE, FLUKE, FLIPPER } from './whale.ts'

export const clues: Record<Secret, [string, string, string, string]> = {
  echo: [
    '雪里的潮声',
    '从七色花丛向北，再往前走一会儿',
    '石堆里藏着一枚海螺。把它带在身边，就能听见水母的方向。',
    'shell',
  ],
  choir: [
    '三声和弦',
    '在一次散步中，听三只不同的水母唱歌',
    '三盏小灯在空中合成一曲。衣橱里多了一套「潮汐来信」。',
    'coat',
  ],
  flock: ['小羊的梦', '把视线放低，再和小羊打招呼', '小羊把一个梦悄悄分给你。梦里有星星做的草地。', 'heart'],
  aurora: [
    '长夜里的鲸',
    '在营火边的长椅上多坐一会儿',
    '安静下来的时候，会有一头星鲸从花海的上空游过。',
    'moon',
  ],
  foxnote: [
    '尾巴对尾巴',
    '狐狸在找一个和自己长得像的朋友',
    '两条尾巴碰了一下。狐狸把爪印盖在你新年的第一封信上。',
    'fox',
  ],
  calendar: [
    '第一颗星',
    '找找二楼那张刚翻过一页的日历',
    '日历背后写着「去年的最后一天，也要记得抬头」。',
    'book',
  ],
  midbell: ['回响三次', '在钟楼让三次钟声互相追上', '钟声在雪上滚了三圈。镇上的星星也跟着亮了起来。', 'bell'],
}
const mint = color3(0xa4ffea),
  rose = color3(0xffb4d9),
  sky = color3(0xa5d3ff),
  white = color3(0xfff8ec),
  gold = color3(0xffdc86)
const colors = [sky, mint, rose]
const tau = 2 * Math.PI
export class Wonders {
  private touched = new Set<string>()
  private bench = 0
  private bells = 0
  private lastBell = -100
  private heard = -100
  private whaleAt = -100
  private choirAt = -100
  private whale?: T.Group
  private chorus?: T.Group
  private whaleOrigin = new T.Vector3()
  private bearing = 0
  private sign?: { kind: Secret; x: number; y: number; z: number; time: number }
  private temp = new T.Vector3()
  onReveal?: (key: Secret) => void
  onHint?: (hint: string) => void
  get voices() {
    return this.touched.size
  }
  hasHeard(id: string) {
    return this.touched.has(id)
  }
  clear(visit = false) {
    if (visit) this.touched.clear()
    this.whale?.removeFromParent()
    this.chorus?.removeFromParent()
    this.bench = this.bells = 0
    this.lastBell = this.heard = this.whaleAt = this.choirAt = -100
    this.sign = undefined
  }
  private reveal(g: Game, key: Secret) {
    if (!g.trialVisit && g.pack.reveal(key)) this.onReveal?.(key)
  }
  listen(g: Game) {
    this.heard = g.time
  }
  meet(g: Game, a: Action) {
    const id = a.id
    let event: Secret | undefined
    if (id === 'echo') {
      this.listen(g)
      this.reveal(g, 'echo')
    } else if (id.startsWith('jelly')) {
      if (this.touched.size < 3) {
        this.touched.add(id)
        if (this.touched.size === 3) {
          this.choirAt = g.time
          this.reveal(g, 'choir')
        } else this.onHint?.('远方的和声 · ' + this.touched.size + ' / 3')
      }
    } else if (id.startsWith('lamb') && g.crouching) event = 'flock'
    else if (id === 'memory') event = 'calendar'
    else if (id === 'fox' && g.pack.wardrobe.suit === 'ember') event = 'foxnote'
    else if (id === 'bell') {
      this.bells = g.time - this.lastBell < 4.8 ? this.bells + 1 : 1
      this.lastBell = g.time
      if (this.bells >= 3) {
        this.bells = 0
        event = 'midbell'
      }
    }
    if (event) {
      this.sign = {
        kind: event,
        x: a.x + g.worldX - g.pos.x,
        y: a.y,
        z: a.z + g.worldZ - g.pos.z,
        time: g.time,
      }
      this.reveal(g, event)
    }
  }
  private nightSong(g: Game, dt: number) {
    if (g.seated?.id === 'benchcamp') {
      this.bench += dt
      if (this.bench >= 6 && this.bench - dt < 6) {
        this.whaleAt = g.time
        this.whaleOrigin.set(g.worldX, g.pos.y, g.worldZ)
        this.bearing = g.yaw
        this.reveal(g, 'aurora')
      }
    } else this.bench = 0
    const age = g.time - this.whaleAt
    if (age > 24) {
      if (this.whale?.parent) this.whale.removeFromParent()
      g.u.uAurora.value = 0
      return
    }
    if (!this.whale) {
      this.whale = new T.Group()
      const body = g.field!.guestModel(WHALE),
        tail = g.field!.guestModel(FLUKE)
      tail.position.set(1.822, 0.462, 0)
      this.whale.add(body, tail)
      for (const k of [1, -1]) {
        const fin = g.field!.guestModel(FLIPPER)
        fin.position.set(-0.29, -0.374, k * 1.075)
        fin.scale.z = k
        this.whale.add(fin)
      }
    }
    const w = this.whale
    if (!w.parent) g.scene.add(w)
    const k = age / 24,
      weight = smooth(0, 3, age) * (1 - smooth(19.5, 24, age))
    const t = g.reduced ? 11.8 : age
    const across = g.reduced ? 1 : 11 - 22 * k,
      range = g.lightMode ? 10.74 : 14.628
    const c = Math.cos(this.bearing),
      s = Math.sin(this.bearing)
    const h = 5.32 + 0.497 * Math.sin(t * 0.616) + Math.sin(k * Math.PI)
    const dx = this.whaleOrigin.x - g.field!.ox,
      dz = this.whaleOrigin.z - g.field!.oz
    w.position.set(dx + c * across - s * range, h, dz - s * across - c * range)
    w.rotation.set(
      0.06 * Math.sin(t * 0.76),
      this.bearing + 0.125 * Math.sin(t * 0.39),
      -0.145 * Math.cos(t * 0.616),
      'YXZ'
    )
    w.scale.setScalar((g.lightMode ? 0.855 : 1.182) * weight)
    w.children[1].rotation.z = 0.338 * Math.sin(t * 1.64)
    for (const [j, sign] of [
      [2, 1],
      [3, -1],
    ])
      w.children[j].rotation.x = sign * (0.247 + 0.383 * Math.cos(t * 1.64 + 0.916))
    g.u.uAurora.value = weight
    if (weight <= 0.001) return
    w.updateMatrixWorld()
    for (let i = 0; i < (g.reduced ? 13 : 60); i++) {
      const b = (i * 0.618 + t * 0.25) % 1
      const q = this.temp.set(
        2.43 + 5.24 * b,
        0.902 + Math.sin(b * 8 + i * 1.359) * 0.624 - 0.692 * b,
        Math.cos(i * 3.64) * 0.331
      )
      q.applyMatrix4(w.matrixWorld)
      g.details.dot(
        q.x,
        q.y,
        q.z,
        0.09 + 0.183 * Math.sin(i * 0.204) ** 2,
        i % 3 ? mint : white,
        (1 - b) * weight
      )
    }
    if (!g.reduced) {
      for (let i = 0; i < 28; i++) {
        const b = (t * 0.397 + i / 28) % 1
        const q = this.temp.set(
          -0.81 + Math.cos(i * 3.9) * b,
          0.988 + 4.62 * b - 4 * b * b,
          Math.sin(i * 3.9) * b
        )
        q.applyMatrix4(w.matrixWorld)
        g.details.dot(q.x, q.y, q.z, 0.131, i % 2 ? white : sky, (1 - b) * weight)
      }
    }
  }
  private guide(g: Game) {
    const elapsed = g.time - this.heard
    if (elapsed > 13) return
    let nearest: Action | undefined,
      distance = Infinity
    const p = g.pos
    for (const a of g.build.actions) {
      if (!a.id.startsWith('jelly') || this.touched.has(a.id)) continue
      const d = Math.hypot(a.x - p.x, a.z - p.z)
      if (d < distance) {
        nearest = a
        distance = d
      }
    }
    if (!nearest) return
    const limit = Math.min(1, 12 / distance)
    for (let i = 0; i < 26; i++) {
      const f = (i / 26 + (g.reduced ? 0 : elapsed * 0.234)) % 1
      const x = p.x + (nearest.x - p.x) * f * limit,
        z = p.z + (nearest.z - p.z) * f * limit
      const y = g.field!.floor(x, z) + 0.58 + Math.sin(f * 8.15) * 0.163
      const alpha = Math.sin(f * Math.PI) * (1 - smooth(8, 13, elapsed))
      g.details.dot(x, y, z, 0.184, i % 3 ? mint : white, alpha)
    }
  }
  private chorusFlight(g: Game) {
    const age = g.time - this.choirAt
    if (age >= 18) {
      if (this.chorus?.parent) this.chorus.removeFromParent()
      return
    }
    if (!this.chorus) {
      this.chorus = new T.Group()
      for (let i = 0; i < 3; i++) this.chorus.add(g.field!.guestModel(JELLY + i))
    }
    const layer = this.chorus
    if (!layer.parent) g.scene.add(layer)
    const t = g.reduced ? 0 : age
    const weight = smooth(0, 0.923, age) * (1 - smooth(14, 18, age))
    for (let i = 0; i < 3; i++) {
      const a = t * 0.619 + (i * tau) / 3
      const mesh = layer.children[i]
      const x = g.pos.x + Math.cos(a) * 1.63,
        z = g.pos.z + Math.sin(a) * 1.63
      const y = g.pos.y + g.body.height + 0.498 + 0.229 * Math.sin(t * 1.854 + i)
      mesh.position.set(x, y, z)
      mesh.rotation.y = a * 0.554
      mesh.scale.setScalar(0.45 * weight)
      g.details.dot(x, y, z, 1.036, colors[i], 0.279 * weight, 4)
      for (let j = 0; j < 12; j++) {
        const r = a - j * 0.061,
          alpha = 1 - j / 12
        g.details.dot(
          g.pos.x + Math.cos(r) * 1.63,
          y - j * 0.031,
          g.pos.z + Math.sin(r) * 1.63,
          0.114 * alpha,
          colors[i],
          weight * alpha
        )
      }
    }
  }
  private blessing(g: Game) {
    const sign = this.sign
    if (!sign) return
    const age = g.time - sign.time
    if (age > 5.5) {
      this.sign = undefined
      return
    }
    const t = g.reduced ? 0.89 : age
    const x = sign.x - (g.away ? g.field!.ox : 0),
      z = sign.z - (g.away ? g.field!.oz : 0)
    if (sign.kind === 'midbell') {
      for (let j = 0; j < 3; j++) {
        const a = t - j * 0.756
        if (a < 0) continue
        for (let i = 0; i < 72; i++) {
          const r = 1.127 + a * 1.84,
            angle = (i * tau) / 72 + j * 0.112
          g.details.dot(
            x + r * Math.cos(angle),
            sign.y + 0.36 + Math.cos(angle * 5 + t) * 0.154 + a * 0.467,
            z + r * Math.sin(angle),
            0.186,
            i % 3 ? gold : rose,
            1 - smooth(0.247, 3.01, a)
          )
        }
      }
    } else {
      const n = sign.kind === 'flock' ? 26 : 14
      for (let i = 0; i < n; i++) {
        const u = (i / n + t * 0.362) % 1
        const angle = t * 0.71 + i * 2.36
        const r = 0.295 + 0.434 * u
        const h = sign.y + u * 0.747 + 0.574
        const alpha = Math.sin(Math.PI * u) * smooth(0, 0.616, age) * (1 - smooth(3.29, 5.5, age))
        g.details.dot(
          x + r * Math.cos(angle),
          h,
          z + r * Math.sin(angle),
          0.126 + (i % 4) * 0.027,
          i % 4 ? gold : rose,
          alpha,
          i % 4 ? 0 : 2
        )
      }
    }
  }
  update(g: Game, dt: number) {
    if (g.away) {
      this.nightSong(g, dt)
      this.guide(g)
      this.chorusFlight(g)
    } else g.u.uAurora.value = 0
    this.blessing(g)
  }
}
