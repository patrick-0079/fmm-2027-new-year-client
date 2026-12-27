import * as T from 'three'
import { BEAM, CASCADE, LIGHT, NEON, R, WOOD, cream, gold, oak, pine, snow, walnut } from './blocks.ts'
import type { Motion } from './district.ts'
import { fir } from './garden.ts'
import { trackPose } from './rides.ts'
import {
  beacon,
  crystal,
  geode,
  honey,
  indigo,
  mint,
  plaque,
  railing,
  rock,
  ruby,
  sky,
  stationArch,
  teal,
  violet,
} from './ridge-kit.ts'

// Thin continuous strips follow the actual arc-length samples, including
// their vertical component. A single indexed geometry per surface keeps
// tracks smooth in first person without thousands of rail draw calls.
type Path = Parameters<typeof trackPose>[0]
type Rail = { depth: number; side: number; width: number; rise: number; color: number; light?: boolean }

// Simplify only the visual strip. Keep every bend where either outside
// edge would move by over 1.5 cm. Seats, speed and physics retain the full path.
function profile(id: Path, n: number, sections: Rail[]) {
  const reach = Math.max(...sections.map((s) => Math.abs(s.side) + s.width / 2))
  const route = Array.from({ length: n + 1 }, (_, k) => trackPose(id, k / n))
  const edges = [-reach, reach].map((r) =>
    route.map((p) => new T.Vector3(p.x + r * Math.cos(p.heading), p.y, p.z - r * Math.sin(p.heading)))
  )
  const kept = [route[0]]
  const point = new T.Vector3()
  function span(a: number, b: number) {
    let err = 0.015 ** 2,
      split = -1
    for (const edge of edges) {
      for (let i = a + 1; i < b; i++) {
        const d = point.lerpVectors(edge[a], edge[b], (i - a) / (b - a)).distanceToSquared(edge[i])
        if (d > err) {
          err = d
          split = i
        }
      }
    }
    if (split < 0) kept.push(route[b])
    else {
      span(a, split)
      span(split, b)
    }
  }
  span(0, n)
  return kept
}

function extrude(m: Motion, id: Path, n: number, sections: Rail[]) {
  const v: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    glow: number[] = []
  const sides = [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ]
  const route = profile(id, n, sections)
  for (const { side, depth, width, rise, color, light } of sections) {
    for (let j = 0; j < route.length; j++) {
      const pt = route[j],
        co = Math.cos(pt.heading),
        si = Math.sin(pt.heading)
      const base = v.length / 3
      for (const [a, b] of sides) {
        const x = side + 0.5 * a * width
        v.push(pt.x + x * co, pt.y - depth + b * rise * 0.5, pt.z - x * si)
        colors.push((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255)
        glow.push(light ? 1 : 0)
      }
      if (j + 1 === route.length) continue
      for (let i = 0; i < 4; i++) {
        const p = base + i,
          q = base + ((i + 1) % 4)
        indices.push(p, q, q + 4, p, q + 4, p + 4)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setAttribute('ink', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('glow', new T.Float32BufferAttribute(glow, 1))
  g.setIndex(indices)
  const mat = new T.ShaderMaterial({
    uniforms: { day: { value: 0 } },
    side: T.DoubleSide,
    vertexShader: `
      attribute vec3 ink;attribute float glow;varying vec3 paint,world;varying float bright;
      void main(){
        paint=ink;bright=glow;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader: `
      varying vec3 paint,world;varying float bright;uniform float day;
      void main(){
        vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
        float sheen=.56+.22*day+.23*dot(normal,normalize(vec3(-.5,1.,-.22)));
        vec3 base=mix(paint*sheen,paint,bright);
        vec3 fog=mix(vec3(.123,.218,.492),vec3(.674,.814,.96),day);
        gl_FragColor=vec4(mix(base,fog,.94*smoothstep(24.,85.,length(cameraPosition-world))),1.);
      }
    `,
  })
  m.scene.add(new T.Mesh(g, mat))
  m.updates.push((s) => (mat.uniforms.day.value = s.day))
}

function track(m: Motion, id: 'ridgeCart' | 'ridgeTrain' | 'ridgeCoaster', n: number) {
  const p = m.b.root
  const high = id === 'ridgeCoaster',
    main = id === 'ridgeTrain'
  const yo = main ? 0.865 : 0.742
  const sections: Rail[] = []
  for (const i of [-1, 1]) {
    sections.push({ side: i * 0.561, depth: yo, width: 0.119, rise: 0.146, color: high ? ruby : 0x9cabc2 })
    sections.push({
      side: i * 0.561,
      depth: yo - 0.081,
      width: 0.082,
      rise: 0.027,
      color: high ? honey : cream,
      light: high,
    })
  }
  if (high) sections.push({ side: 0, depth: yo + 0.197, width: 0.33, rise: 0.34, color: indigo })
  extrude(m, id, n * 2, sections)
  for (let j = 0; j < n; j++) {
    const k = trackPose(id, j / n)
    const q = p.at(k.x, k.y - yo - 0.099, k.z, k.heading)
    q.box(0, 0, 0, 1.49, 0.116, 0.24, high ? teal : pine, WOOD)
    // Cover the gap to the next sleeper even on the steepest descent.
    if (high) q.block(0, 0, 1.6, 1.04, 0.24, -0.38, true, false)
    if (high && !(j % 3)) for (const s of [-1, 1]) q.cube(0.75 * s, 0, 0, 0.106, sky, LIGHT)
    if (!high && !(j % 2)) {
      for (const s of [-1, 1]) q.cube(0.693 * s, 0.081, 0, 0.063, gold)
    }
  }
}

function coaster(m: Motion) {
  const p = m.b.root
  track(m, 'ridgeCoaster', 253)
  stationArch(m, p.at(103, 0, 76.27), '山谷过山车', 5.32, ruby)
  // Fixed piers bracket the bumper rink and rafting channel. The track
  // crosses those two rides on clear-span trusses, never on infield poles.
  for (const j of [1, 2, 3, 4, 7, 8, 11, 12, 13, 15, 19, 26, 27, 28]) {
    const v = trackPose('ridgeCoaster', j / 30)
    const h = v.y - 1.08
    const q = p.at(v.x, 0, v.z, v.heading)
    q.solid(0, h / 2, 0, 0.32, h, 0.38, indigo, BEAM)
    q.solid(0, 0.25, 0, 0.71, 0.51, 0.75, teal, WOOD)
    q.solid(0, h, 0, 1.71, 0.19, 0.46, teal)
    q.box(0, h / 2, 0.196, 0.059, h * 0.91, 0.038, mint, NEON)
    for (const side of [-1, 1]) q.bar(0, h - 0.82, 0, 0.72 * side, h - 0.056, 0, 0.13, teal)
    q.light(0, 1.89, 0, 3.9, 1.51)
  }
  const q = p.at(108.5, 0, 57.8)
  for (const side of [-1, 1]) {
    q.solid(0, 3.64, side * 1.82, 8.68, 7.28, 0.31, rock)
    for (let j = -4; j <= 4; j++) {
      const h = 4.61 + p.rnd() * 1.89
      q.solid(j, h * 0.48, side * 2.12, 1.18, h, 0.89, rock)
      q.solid(j, h + 0.025, side * 2.12, 1.32, 0.22, 0.97, snow)
      if (j % 2) q.box(j, 4.74, side * 1.593, 0.27, 0.078, 0.098, honey, LIGHT)
    }
  }
  q.solid(0, 7.49, 0, 8.91, 0.86, 3.98, rock)
  for (let j = -4; j <= 4; j += 2) {
    const r = q.at(j, 0, 0)
    r.solid(0, 6.7, 0, 0.23, 0.33, 3.36, oak, WOOD)
    r.box(0, 6.438, 0, 0.26, 0.132, 1.12, j % 3 ? honey : mint, NEON)
    r.light(0, 6.12, 0, 3.49, 2.56)
    for (const s of [-1, 1]) {
      r.solid(0, 3.32, 1.57 * s, 0.22, 6.63, 0.19, oak, BEAM)
      r.bar(0, 5.56, 1.57 * s, 0, 6.68, 0.71 * s, 0.131, oak)
    }
  }
  for (const [x, z, h] of [
    [122, 71.6, 5.7],
    [112.3, 71.7, 4.75],
    [109, 67.6, 6.9],
    [105, 72.4, 4.71],
    [96.6, 67.6, 5.9],
    [92.4, 61.58, 3.77],
    [98.8, 59.74, 3.81],
    [122.2, 79.6, 4.78],
    [120.3, 85.2, 5.03],
    [119, 90, 3.57],
  ]) {
    fir(p.at(x, 0, z), h, 1, true)
  }
  for (const [x, z] of [
    [91, 71],
    [101, 66],
    [113, 83],
    [120, 80],
  ])
    beacon(p.at(x, 0, z), 3.14)
}

function winter(m: Motion) {
  const p = m.b.root
  extrude(m, 'ridgeCable', 96, [
    { side: 0, depth: -2.86, width: 0.093, rise: 0.088, color: indigo },
    { side: 0, depth: -2.92, width: 0.042, rise: 0.042, color: honey, light: true },
  ])
  for (let i = 1; i < 40; i++) {
    const v = trackPose('ridgeCable', i / 40)
    p.cube(v.x, v.y + 2.91, v.z, 0.145, i % 2 ? honey : mint, LIGHT)
    if (!(i % 4)) p.glow(v.x, v.y + 2.91, v.z, 1.37, 0.437, honey)
  }
  for (const [x, z, y] of [
    [78, 72, 0],
    [108, 42, 15],
  ]) {
    const q = p.at(x, y, z, Math.PI / 4)
    q.solid(0, 2.1, 2.37, 0.237, 4.2, 0.292, teal, BEAM)
    q.solid(0, 4.225, 1.19, 0.23, 0.23, 2.49, teal, WOOD)
    q.box(0, 3.87, 0, 0.236, 0.95, 0.236, indigo)
    plaque(m, q.at(0, 2.67, 2.17, Math.PI), y ? '下山索道' : '上山索道', 2.47, teal)
    q.light(0, 2.73, 0, 4.14, 2.7)
  }
  for (const f of [0.45, 0.74]) {
    const a = trackPose('ridgeCable', f),
      y = f > 0.5 ? 8.8 : 0
    const q = p.at(a.x, y, a.z, a.heading)
    const h = a.y + 2.83 - y
    for (const side of [-1, 1]) {
      // Both supports stand outside the rider envelope.
      q.solid(side * 2.18, h / 2, 0, 0.37, h, 0.37, indigo, BEAM)
      q.box(side * 2.18, h, 0, 0.47, 0.49, 0.44, honey, LIGHT)
    }
    q.solid(0, h, 0, 4.54, 0.195, 0.21, teal)
  }
  extrude(m, 'ridgeSled', 144, [
    { side: 0, depth: 0.73, width: 3.25, rise: 0.289, color: 0xe6f2ff },
    ...[-1, 1].flatMap((s) => [
      { side: 1.5 * s, depth: 0.42, width: 0.22, rise: 0.64, color: teal },
      { side: 1.5 * s, depth: 0.078, width: 0.17, rise: 0.08, color: mint, light: true },
      { side: 0.42 * s, depth: 0.584, width: 0.13, rise: 0.044, color: 0xc3d2f3 },
    ]),
  ])
  for (let i = 0; i < 20; i++) {
    const k = trackPose('ridgeSled', i / 20)
    const q = p.at(k.x, k.y, k.z, k.heading)
    q.solid(0, -1.29, 0, 3.13, 0.136, 0.313, teal)
    for (const s of [-1, 1]) q.cube(s * 1.49, 0, 0, 0.186, i % 2 ? sky : honey, LIGHT)
    if ((i < 12 || i > 15) && !(i % 2)) {
      const base = k.z <= 45 ? 15 : k.z <= 55.5 ? 8.8 : 0
      const h = k.y - base - 0.846
      if (h > 0.18) for (const s of [-1, 1]) q.solid(s * 1.35, -h / 2 - 0.846, 0, 0.27, h, 0.27, indigo)
    }
  }
  stationArch(m, p.at(117, 15, 40.17, Math.PI), '雪橇下山', 3.97, teal)
}

function train(m: Motion) {
  const p = m.b.root
  track(m, 'ridgeCart', 54)
  track(m, 'ridgeTrain', 107)
  stationArch(m, p.at(87, 0, 74.48), '星轨支线', 4.73, teal)
  for (const side of [-1, 1]) {
    p.box(87 + 1.68 * side, 0.092, 70.83, 1.42, 0.186, 5.75, oak, WOOD)
    p.box(87 + 1.02 * side, 0.188, 70.83, 0.093, 0.019, 5.72, honey, LIGHT)
  }
  plaque(m, p.at(84.8, 7.21, 50.63, Math.PI), '矿车站 · 星湖', 3.4)
  plaque(m, p.at(116.3, 2.71, 51.63, Math.PI), '矿车站 · 旧矿场', 3.6)
  for (const [x, y, z] of [
    [84.8, 5.26, 50.76],
    [116.3, 1.07, 51.78],
  ])
    p.solid(x, y, z, 0.166, 3.52, 0.23, walnut, BEAM)
}

function raft(m: Motion) {
  const p = m.b.root
  const river: Rail[] = [
    { side: 0, depth: 0.683, width: 3.55, rise: 0.086, color: 0x4188c3, light: true },
    { side: 0.24, depth: 0.63, width: 0.13, rise: 0.03, color: 0x62aee1, light: true },
    { side: -0.21, depth: 0.63, width: 0.047, rise: 0.03, color: 0x71bdeb, light: true },
  ]
  for (const side of [-1, 1]) {
    river.push(
      { side: side * 1.77, depth: 0.55, width: 0.291, rise: 0.63, color: 0x465578 },
      { side: side * 1.63, depth: 0.39, width: 0.073, rise: 0.17, color: mint, light: true }
    )
  }
  extrude(m, 'ridgeRaft', 286, river)
  for (let i = 0; i < 92; i++) {
    const v = trackPose('ridgeRaft', i / 92)
    const q = p.at(v.x, 0, v.z, v.heading)
    q.block(0, 0, 3.15, 1.13, 0.25, 0, false)
    for (const side of [-1, 1]) q.box(side * 1.32, 0.118, 0, 0.12, 0.063, 0.663, sky, LIGHT)
    if (i % 2 === 0)
      q.box(-1.31 + p.rnd() * 2.62, 0.107, 0, 0.071, 0.043, 0.49 + p.rnd() * 0.307, 0xb6e6ff, LIGHT)
    if (i % 6 === 0) {
      q.cube(-1.78, 0.56, 0, 0.21, honey, LIGHT)
      q.glow(-1.79, 0.61, 0, 1.53, 0.47)
    }
  }
  stationArch(m, p.at(101, 0, 92.59, Math.PI), '流光漂流', 4.82, teal)
  p.box(101, 0.022, 93.74, 4.83, 0.056, 1.72, oak, WOOD)
  p.box(101, 0.059, 94.549, 4.83, 0.058, 0.103, honey, LIGHT)
  for (let j = 0; j < 22; j++) {
    const f = 0.089 + j * 0.011
    const a = trackPose('ridgeRaft', f)
    const q = p.at(a.x, 0, a.z, a.heading)
    const h = 4.79 + p.rnd() * 0.629
    q.solid(0, h, 0, 6.65, 1.24, 1.61, rock)
    q.box(0, h + 0.71, 0, 6.76, 0.29, 1.69, snow)
    if (j % 2 === 0) {
      const s = j % 4 ? 1 : -1
      q.solid(0.66 * s, h - 0.94, 0, 0.53, 0.924, 0.44, violet)
      q.box(0.66 * s, h - 1.59, 0, 0.28, 0.42, 0.22, mint, LIGHT)
      q.glow(0.66 * s, h - 1.64, 0, 1.66, 0.42, mint)
    }
    for (const side of [-1, 1]) {
      q.solid(side * 2.58, h * 0.5, 0, 1.13, h, 1.57, rock)
      if ((j + side) % 2)
        crystal(q.at(side * 1.869, 0.19, 0), 1.08 + p.rnd() * 1.84, j % 3 ? sky : violet, j % 3 === 0)
    }
  }
  for (let j = 0; j < 6; j++) p.box(112.16 + j * 0.38, 2.14, 96.17, 0.421, 4.229, 0.39, sky, CASCADE)
  for (const [x, z, h] of [
    [110, 100, 4.37],
    [114.6, 98.7, 3.97],
    [109.4, 104.6, 3.98],
    [110, 109, 4.44],
    [105, 110, 2.82],
    [121.6, 109, 3.95],
  ]) {
    geode(p.at(x, 0, z), h, sky, false)
  }
  railing(p.at(96.45, 0, 106, R), 16, 0.9, teal, mint)
  for (let j = 0; j < 5; j++)
    m.moving(
      p,
      (q) => {
        for (let i = 0; i < 5; i++)
          q.box(i * 0.41 - 0.84, 0, Math.cos(i * 1.2) * 0.19, 0.121, 0.031, 0.41, cream, NEON)
      },
      (mesh, s) => {
        const v = trackPose('ridgeRaft', (s.slow ? 0 : (s.t % 19) / 19) + j / 5)
        mesh.position.set(v.x, 0.158, v.z)
        mesh.rotation.y = v.heading
      }
    )
}

export function tracks(m: Motion) {
  coaster(m)
  train(m)
  raft(m)
  winter(m)
}
