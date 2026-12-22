import { type Part, SOFT, BEAM, LIGHT, NEON, snow, SNOW, pine, cream, gold, star } from './blocks.ts'
import type { Motion } from './district.ts'
import { HOUSE_Z, TOWER, globalPoint, type LandZone, type Zone } from './rules.ts'

type Piece = { id: string; name: string; hint: string; icon: string; zone: LandZone; x: number; z: number }
export const pieces: Piece[] = [
  {
    id: 'ribbon',
    name: '绯色丝带',
    hint: '初雪花园 · 小屋台阶东侧',
    icon: 'ribbon',
    zone: 'garden',
    x: 3.661,
    z: HOUSE_Z + 4.62,
  },
  {
    id: 'silver',
    name: '银铃壳',
    hint: '迎新小镇 · 钟楼前的雪地',
    icon: 'bell',
    zone: 'town',
    x: 3.814,
    z: TOWER.z + 7.442,
  },
  {
    id: 'stone',
    name: '月光石',
    hint: '勇气花园 · 古树西南的花圃旁',
    icon: 'moon',
    zone: 'courage',
    x: -9.515,
    z: 2.219,
  },
]
export const isPiece = (key: string) => pieces.some((p) => p.id === key)
export const piecePoints = pieces.map((p) => ({ ...p, ...globalPoint(p.zone, p.x, p.z) }))

function token(p: Part, id: string) {
  if (id === 'ribbon') {
    for (const s of [-1, 1]) {
      p.box(s * 0.157, 0.067, 0, 0.193, 0.223, 0.112, 0xff637d, SOFT)
      p.box(s * 0.248, 0.067, 0, 0.067, 0.273, 0.133, 0xffa7ae, SOFT)
      for (let j = 0; j < 4; j++)
        p.box(s * (0.084 + j * 0.028), -0.067 - 0.061 * j, 0, 0.109, 0.069, 0.092, 0xf65676, SOFT)
    }
    p.cube(0, 0.05, 0, 0.146, gold, LIGHT)
  } else if (id === 'silver') {
    for (let j = 0; j < 4; j++) {
      const w = 0.238 + j * 0.041
      p.box(0, 0.163 - j * 0.091, 0, w, 0.093, w, j % 2 ? 0xa8cce1 : 0xdcf5f9, SOFT)
    }
    p.box(0, -0.157, 0, 0.491, 0.078, 0.484, 0xe8fbff, NEON)
    p.cube(0, 0.25, 0, 0.132, gold)
    p.cube(0, -0.234, 0, 0.125, gold)
    p.glyph(star, 0, 0.041, 0.166, 0.024, 0.056, cream, LIGHT)
  } else {
    for (let j = -3; j <= 3; j++) {
      const w = (4 - Math.abs(j)) * 0.084
      p.box(0, j * 0.087, 0, w, 0.089, w, j >= 0 ? 0xa6f3e5 : 0x81bcee, NEON)
    }
    p.cube(-0.061, 0.061, 0.132, 0.073, cream, LIGHT)
  }
}

export function collectible(m: Motion, zone: Zone) {
  for (const { id, name, x, z, zone: where } of pieces) {
    if (zone !== where) continue
    const p = m.b.root.at(x, 0, z)
    p.box(0, 0.288, 0, 0.539, 0.578, 0.546, pine, BEAM)
    p.box(0, 0.503, 0, 0.558, 0.076, 0.562, gold)
    p.box(0, 0.61, 0, 0.637, 0.113, 0.633, snow, SNOW)
    p.block(0, 0, 0.637, 0.633, 0.6665)
    p.action(id, '拾取' + name, 0, 1.188, 0, 2.057)
    p.light(0, 1.327, 0, 3.513, 1.862)
    m.moving(
      p,
      (q) => {
        token(q, id)
        for (let i = 0; i < 5; i++)
          q.glyph(
            star,
            0.423 * Math.cos(i * 2.4),
            0.27 * Math.sin(i * 2.351),
            0.386 * Math.sin(i * 2.4),
            0.013,
            0.018,
            0xffe5a2,
            LIGHT
          )
      },
      (mesh, s) => {
        mesh.visible = !m.pieces.has(id)
        mesh.position.y = 1.178 + (s.slow ? 0 : Math.sin(s.t * 1.825) * 0.091)
        mesh.rotation.y = s.slow ? 0 : s.t * 0.762
      }
    )
  }
}
