import * as T from 'three'
import { Landscape } from './landscape.ts'
import { Token } from './tokens.ts'
import type { ActivityHost } from '../../../src/start.ts'
import type { Dress } from '../../../src/hooks.ts'
import { title, type Table, type Board, type Piece } from './protocol.ts'
import { square } from './tiles.ts'

type XY = { x: number; y: number }
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const plane = new T.Plane(new T.Vector3(0, 1, 0), -0.24)
const pair = (a: XY, b: XY) => ({
  d: Math.hypot(a.x - b.x, a.y - b.y),
  angle: Math.atan2(b.y - a.y, b.x - a.x),
})
export function span(b: Board, width: number, height: number, yaw: number, pitch: number) {
  const w = Math.max(...b.tiles.map((t) => Math.abs(t.x))) * 0.436 + 3.18
  const h = Math.max(...b.tiles.map((t) => Math.abs(t.z))) * 0.436 + 3.18
  const x = Math.abs(Math.cos(yaw)),
    y = Math.abs(Math.sin(yaw))
  return Math.max(
    ((w * x + h * y) * height) / width / (width < 800 ? 0.716 : 0.73),
    ((h * x + w * y) * Math.sin(pitch) + 0.85) / 0.766
  )
}
export class EstateStage {
  private view: Landscape
  private camera = new T.OrthographicCamera(-18, 18, 12, -12, 0.12, 145)
  private pieces: Token[] = []
  private identities: string[] = []
  private t?: Table
  private elapsed = 0
  private focus = -1
  private free = false
  private yaw = -0.146
  private elevation = 0.886
  private zoom = 1
  private target = 1.016
  private center = new T.Vector3()
  private ray = new T.Raycaster()
  private pointers = new Map<number, XY>()
  private start?: XY
  private moved = false
  private rotate = false
  private hover = document.createElement('span')
  private stop = new AbortController()
  private awarded = false
  private order: number[] = []
  private winner = new Set<number>()
  private prepared = false
  constructor(
    private g: ActivityHost['graphics'],
    private board: Board,
    private layer: HTMLElement,
    private inspect: (i: number) => void
  ) {
    this.view = new Landscape(board)
    this.hover.hidden = true
    this.hover.className = 'st-hover'
    layer.append(this.hover)
    const { signal } = this.stop
    layer.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    layer.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.target = clamp(
          this.target * Math.exp(-clamp(e.deltaY * (e.deltaMode === 1 ? 15 : 1), -200, 200) * 0.0015),
          0.78,
          4.2
        )
      },
      { signal, passive: false }
    )
    layer.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0 && e.button !== 2) return
        this.hideHover()
        layer.setPointerCapture(e.pointerId)
        this.pointers.set(e.pointerId, e)
        this.start = e
        this.moved = this.pointers.size > 1
        this.rotate = e.button === 2
      },
      { signal }
    )
    layer.addEventListener('pointermove', this.move, { signal })
    layer.addEventListener(
      'pointerup',
      (e) => {
        const seen = this.pointers.delete(e.pointerId)
        if (seen && e.button === 0 && !this.moved && this.pointers.size === 0) {
          const tile = this.hit(e)
          if (tile >= 0) this.inspect(tile)
        }
      },
      { signal }
    )
    layer.addEventListener('lostpointercapture', (e) => this.pointers.delete(e.pointerId), { signal })
    layer.addEventListener('pointerleave', () => this.hideHover(), { signal })
  }
  private ground(pt: XY) {
    this.ray.setFromCamera(
      new T.Vector2((pt.x / innerWidth) * 2 - 1, 1 - (pt.y / innerHeight) * 2),
      this.camera
    )
    return this.ray.ray.intersectPlane(plane, new T.Vector3())
  }
  private hit(pt: XY) {
    const where = this.ground(pt)
    if (!where || !this.t?.play) return -1
    // Project roofs as volumes, not only their ground footprints.
    let first = Infinity,
      index = -1
    for (const [k, , level] of this.t.play.plots) {
      const tile = square(this.board.tiles[k])
      const h = [0.6, 1.69, 2.34, 3.05][level]
      const box = new T.Box3().setFromCenterAndSize(
        tile.add(new T.Vector3(0, h / 2, 0)),
        new T.Vector3(1.18, h, 1.16)
      )
      const hit = this.ray.ray.intersectBox(box, new T.Vector3())
      if (hit) {
        const d = hit.distanceToSquared(this.ray.ray.origin)
        if (d < first) {
          first = d
          index = k
        }
      }
    }
    if (index >= 0) return index
    return this.board.tiles.findIndex((t) => {
      const d = square(t)
      return Math.max(Math.abs(d.x - where.x), Math.abs(d.z - where.z)) <= 1.055
    })
  }
  private hideHover() {
    this.hover.hidden = true
    this.view.highlight(-1)
  }
  private move = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId)
    if (!prev) {
      if (e.pointerType === 'mouse' && !this.pointers.size) {
        const i = this.hit(e)
        this.view.highlight(i)
        this.hover.hidden = i < 0
        if (i >= 0) {
          const tile = this.board.tiles[i]
          this.hover.textContent = i + 1 + ' 号 · ' + title(tile, this.board.map)
          this.hover.style.transform = `translate3d(${Math.min(e.x + 13, innerWidth - 155)}px,${Math.max(3, e.y - 39)}px,0)`
        }
      }
      return
    }
    if (this.start && Math.hypot(this.start.x - e.x, this.start.y - e.y) > 5) this.moved = true
    if (this.pointers.size >= 2) {
      const other = [...this.pointers.entries()].find(([k]) => k !== e.pointerId)![1]
      const a = pair(other, prev),
        b = pair(other, e)
      this.target = clamp((this.target * b.d) / Math.max(1, a.d), 0.78, 4.2)
      this.yaw += b.angle - a.angle
      this.moved = true
    } else if (this.moved) {
      if (this.rotate) {
        this.yaw -= (e.x - prev.x) * 0.008
        this.elevation = clamp(this.elevation + (e.y - prev.y) * 0.005, 0.34, 1.48)
      } else {
        const a = this.ground(prev),
          b = this.ground(e)
        if (a && b) {
          this.free = true
          this.center.add(a.sub(b))
          this.center.x = clamp(this.center.x, -14, 14)
          this.center.z = clamp(this.center.z, -12, 12)
        }
      }
    }
    this.pointers.set(e.pointerId, e)
  }
  overview() {
    this.free = true
    this.yaw = -0.06
    this.elevation = 1.1
    this.target = 0.98
    this.center.set(0, 0, 0)
  }
  follow(i: number) {
    this.focus = i
    this.target = 2.55
    this.elevation = 0.72
    this.free = false
  }
  markers(slot = -1, focus = -1) {
    if (this.t?.play) this.view.markers(this.t.play, slot, focus)
  }
  sync(t: Table, people: (Piece | null)[], pinned?: number) {
    if (t.play) {
      const p = t.play
      if (t.watch) this.focus = pinned ?? p.actor
      else if (!this.t?.play || this.t.play.turn !== p.turn) this.focus = p.turn
      for (let i = 0; i < t.seats.length; i++) {
        const s = t.seats[i]!
        const id = (people[i]?.id ?? 0) + ' ' + s.name
        if (id !== this.identities[i]) {
          this.pieces[i]?.dispose()
          this.pieces[i] = new Token(i, this.view.scene, this.layer, this.g, people[i], s.name)
          this.identities[i] = id
        } else if (s.piece) this.pieces[i].wear(s.piece.dress)
      }
      this.view.update(p.plots, p.traps)
      this.view.markers(p)
    } else if (t.report && !this.awarded) {
      this.awarded = true
      const r = t.report
      this.winner = new Set(r.winners)
      this.order = r.points
        .map((_, i) => i)
        .sort((a, b) => Number(this.winner.has(b)) - Number(this.winner.has(a)) || r.points[b] - r.points[a])
      this.view.award(this.order.length)
    }
    this.t = t
  }
  repaint(i: number, dress: Dress) {
    this.pieces[i]?.wear(dress)
  }
  draw(dt: number, now: number) {
    const t = this.t
    if (!t) return
    this.elapsed += dt
    const w = innerWidth,
      h = innerHeight,
      low = this.g.lightEffects || this.g.effectLevel > 0,
      reduced = this.g.reduced
    const p = t.play,
      cam = this.camera,
      anim = reduced ? 1 : 1 - Math.exp(-dt * 6)
    this.view.draw(dt, now, p, this.awarded, low, reduced)
    this.pieces.forEach((m, i) => {
      if (p) m.place(p, this.board, now, dt, reduced)
      else m.podium(this.order.indexOf(i), this.winner.has(i))
    })
    if (this.awarded) {
      this.elevation = 0.216
      this.yaw = -0.024
    } else if (!this.free && this.pieces[this.focus]) {
      const amt = clamp(0.085 + (this.zoom - 1) * 1.27, 0.06, 1)
      const q = this.pieces[this.focus].position
      this.center.lerp(
        new T.Vector3(q.x * amt, clamp(this.zoom - 1, 0, 1) * 0.76, q.z * amt),
        this.prepared ? anim : 1
      )
    }
    this.zoom += (this.target - this.zoom) * anim
    const size = this.awarded
      ? Math.max(8.35, (17.25 * h) / w)
      : span(this.board, w, h, this.yaw, this.elevation) / this.zoom
    const width = (size * w) / h
    if (this.awarded) this.center.set(width * 0.187, 2.24, 2.42)
    const y = this.awarded ? 0 : 0.026 * size
    cam.top = size / 2 - y
    cam.bottom = -size / 2 - y
    cam.left = -width / 2
    cam.right = width / 2
    cam.updateProjectionMatrix()
    // Orthographic scale is independent of the distance to the board.
    const dist = 35
    cam.position
      .set(
        Math.sin(this.yaw) * Math.cos(this.elevation),
        Math.sin(this.elevation),
        Math.cos(this.yaw) * Math.cos(this.elevation)
      )
      .multiplyScalar(dist)
      .add(this.center)
    cam.lookAt(this.center)
    cam.updateMatrixWorld()
    this.pieces.forEach((m, i) => {
      const player = p?.players[i]
      m.draw(
        cam,
        this.elapsed,
        dt,
        !!player?.bust,
        p ? p.turn === i : this.winner.has(i),
        this.winner.has(i),
        this.zoom > 1.88 && !this.awarded && p?.players.filter((q) => q.pos === player?.pos).length === 1,
        reduced
      )
    })
    this.g.renderer.render(this.view.scene, cam)
    this.prepared = true
  }
  dispose() {
    this.stop.abort()
    this.pieces.forEach((p) => p.dispose())
    this.view.dispose()
    this.hover.remove()
  }
}
