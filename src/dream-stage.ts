// Personal animation state belongs to the Motion instance, never to a shared
// room timeline. Reading another player's snapshot cannot fold our stairs.
import type { Mesh } from 'three'
import { type Part, LIGHT, SOFT, cream, gold, star } from './blocks.ts'
import type { Motion, State } from './district.ts'
import type { Box } from './rules.ts'
import { dreamChapter, dreamX, dreamZ } from './dream-layout.ts'
import type { DreamChapter } from './dream-layout.ts'
import { ease, type DreamRide, type DreamSample } from './dream-routes.ts'

export type DreamStage = {
  open: number
  fold: number
  lamp: boolean
  star: boolean
  breeze: number
  glow: number
  ride?: DreamRide
  phase: number
}
const stages = new WeakMap<Motion, DreamStage>()
export function stageFor(m: Motion) {
  let stage = stages.get(m)
  if (!stage) {
    stage = { open: 0, fold: 0, lamp: false, star: false, breeze: 0, glow: 0, phase: 0 }
    stages.set(m, stage)
  }
  return stage
}

const stair = Symbol('folding-paper')
export function paperStep(box: Box) {
  return Object.assign(box, { [stair]: true })
}
export function unfoldPaper(blocks: Box[], folded: boolean) {
  // connect() copies colliders into the world's spatial index. Preserve
  // their object identity and AABBs so cached cells remain valid.
  for (const b of blocks) {
    if (stair in b) b.solid = b.camera = folded
  }
}

export function animate(
  m: Motion,
  p: Part,
  draw: (q: Part) => void,
  update: (mesh: Mesh, s: State, stage: DreamStage) => void
) {
  const page = dreamChapter(p.z)
  const stage = stageFor(m)
  m.moving(p, draw, (mesh, s) => {
    mesh.visible = dreamChapter(s.z) === page
    if (mesh.visible) update(mesh, s, stage)
  })
}

export function moveModel(mesh: Mesh, chapter: DreamChapter, pose: DreamSample) {
  mesh.position.set(dreamX + pose.x, pose.y, dreamZ[chapter] + pose.z)
  mesh.rotation.y = pose.heading
}

// The fallen book opens around its spine. A ribbon stays under the reader
// as a stable, shallow collider before and after the cover lifts.
export function drawDreamBook(m: Motion, book: Part) {
  const stage = stageFor(m)
  book.solid(0, 0.015, 0, 0.582, 0.03, 0.74, 0xa94669, SOFT)
  book.box(0, 0.009, 0.474, 0.124, 0.015, 0.217, 0xff607a, SOFT)
  book.glow(0, 0.412, 0, 0.91, 0.38, 0xffda6a)
  for (const cover of [false, true]) {
    const sign = cover ? -1 : 1
    m.moving(
      book,
      (q) => {
        q.box(sign * 0.28, -0.039, 0, 0.566, 0.037, 0.741, 0x27799d, SOFT)
        q.box(sign * 0.27, -0.002, 0, 0.521, 0.044, 0.694, cream, SOFT)
        q.box(sign * 0.024, -0.019, 0, 0.048, 0.079, 0.744, gold)
        for (const end of [-1, 1]) q.box(sign * 0.283, -0.06, end * 0.322, 0.501, 0.013, 0.029, gold)
        if (cover) {
          for (let j = 0; j < star.length; j++)
            for (let i = 0; i < star[j].length; i++) {
              if (star[j][i] === '#')
                q.box(-0.277 + 0.048 * (i - 3), -0.064, 0.048 * (j - 3), 0.048, 0.021, 0.048, gold, LIGHT)
            }
        }
        for (let i = 0; i < 5; i++) {
          q.box(sign * 0.263, 0.023, i * 0.093 - 0.181, i % 3 ? 0.32 : 0.21, 0.008, 0.024, 0x975663, SOFT)
        }
      },
      (mesh, s) => {
        const u = ease(stage.open)
        const slide = -0.277 * (1 - u)
        const t = s.slow ? 0 : s.t
        mesh.position.set(
          book.x + book.c * slide,
          book.y + 0.094 + u * (1.014 + 0.074 * Math.sin(t * 2.14)),
          book.z - book.s * slide
        )
        mesh.rotation.set(
          0.614 * u,
          book.angle + 0.22 * u * Math.sin(t * 1.43),
          cover ? Math.PI + u * (Math.PI - 0.193) : u * 0.193,
          'YXZ'
        )
      }
    )
  }
}
