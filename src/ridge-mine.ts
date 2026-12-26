import * as T from 'three'
import {
  BEAM,
  CASCADE,
  LIGHT,
  NEON,
  R,
  SOFT,
  WOOD,
  cream,
  gold,
  oak,
  pine,
  snow,
  star,
  walnut,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { lantern } from './props.ts'
import {
  bow,
  crystal,
  geode,
  honey,
  indigo,
  mint,
  plaque,
  railing,
  rock,
  rope,
  silk,
  sky,
  stars,
  stationArch,
  steps,
  tau,
  visibleNear,
  teal,
  violet,
} from './ridge-kit.ts'
import { prisms } from './ridge-events.ts'
import { mineLake } from './ridge-layout.ts'
import { tint } from './lighting.ts'

function adits(m: Motion) {
  const p = m.b.root
  // The train runs below the abandoned workshop. A full 3.56m clearance
  // remains beneath its floor, all the way from station to park.
  p.solid(84.5, 3.79, 44.75, 13, 0.42, 21.5, 0x776781)
  p.solid(100, 1, 44.75, 10, 2, 21.5, 0x565477)
  for (const [x, y] of [
    [95, 2],
    [109, 0],
  ]) {
    steps(p.at(x, y, 43, -R), 10, 0.4, 4.1, 0.2, false)
    for (const [z0, z1] of [
      [34, 40.92],
      [45.08, 55.5],
    ]) {
      const length = z1 - z0
      for (let j = 0; j < 10; j++) {
        const h = y + 0.2 * (j + 1)
        p.solid(x - 0.4 * j - 0.2, h / 2, z0 + length / 2, 0.4, h, length, j % 2 ? rock : 0x5c688d)
      }
    }
  }
  // Closures around the service tunnel. Each end also has a lit pedestrian
  // shoulder for reaching the station without using the train.
  p.solid(79.2, 1.76, 44.75, 2, 3.52, 21.5, rock)
  p.solid(87.69, 1.76, 44.75, 6.62, 3.52, 21.5, rock)
  p.solid(94, 0.96, 43, 2, 1.92, 4.17, rock)
  for (const x of [80.66, 83.57])
    for (let i = 0; i < 6; i++) {
      const z = 34.6 + i * 3.86
      p.box(x, 1.7, z, 0.18, 3.4, 0.18, pine, BEAM)
      p.box(x, 2.55, z, 0.193, 0.37, 0.19, honey, LIGHT)
      p.light(x, 2.45, z, 3.52, 1.46)
    }
  for (const [x1, x2] of [
    [78, 107],
    [107, 110],
    [114, 122],
  ]) {
    const lo = x1 === 78 ? 3.62 : 0
    p.solid((x1 + x2) / 2, (lo + 8.1) * 0.5, 33.92, x2 - x1, 8.1 - lo, 0.41, rock)
  }
  p.solid(99.8, 1.95, 33.92, 15.2, 3.9, 0.41, rock)
  p.solid(112, 6.33, 33.92, 4, 3.65, 0.41, rock)
  for (let i = 0; i < 19; i++) {
    const x = 79.6 + 2.13 * i
    for (const z of [34.32, 54.54]) {
      const h = 0.3 + p.rnd() * 1.72
      p.solid(x, 7.97 - h / 2, z, 0.7 + p.rnd(), h, 0.9, tint(rock, 0.71 + p.rnd() * 0.35))
      p.solid(x, 7.91 - h, z, 0.45, h * 0.49, 0.51, rock)
    }
  }
  // A narrow band of lamp colours continues through both changes of level.
  for (const [x, y, w] of [
    [85, 4, 12],
    [100, 2, 9],
    [114.6, 0, 11],
  ]) {
    for (let j = -4; j <= 4; j++) {
      p.box(x + (j * w) / 9, y + 0.027, 43, w / 9 - 0.028, 0.048, 2.61, j % 2 ? 0x817893 : 0x918498)
      for (const s of [-1, 1])
        p.box(
          x + (j * w) / 9,
          y + 0.057,
          43 + 1.21 * s,
          w / 9 - 0.14,
          0.021,
          0.054,
          y === 4 ? honey : y === 2 ? violet : sky,
          NEON
        )
    }
  }
  // Brass pit lamps follow both flights down. Light is baked independently
  // on each landing so the handrails stay visible on the lowest setting.
  for (const [x, y, z, col] of [
    [80.26, 4, 43, honey],
    [86, 4, 43, honey],
    [91, 4, 43, honey],
    [96, 2, 43, violet],
    [102, 2, 43, violet],
    [106, 1.6, 43, mint],
    [111, 0, 43, sky],
    [116, 0, 45, sky],
    [119, 0, 38, sky],
    [85, 4, 47, honey],
    [97, 2, 46.71, violet],
    [103, 2, 52, mint],
    [89, 4, 52, honey],
    [117, 0, 52, sky],
  ]) {
    const q = p.at(x, y + 2.865, z)
    const drop = 7.95 - y - 2.865
    q.box(0, drop / 2, 0, 0.062, drop, 0.062, indigo)
    q.box(0, 0, 0, 0.391, 0.483, 0.388, col, LIGHT)
    for (const s of [-1, 1]) {
      q.box(0, 0.263 * s, 0, 0.523, 0.073, 0.536, oak)
      q.box(0, 0.315 * s, 0, 0.357, 0.041, 0.357, gold)
      for (const k of [-1, 1]) q.box(0.206 * s, 0, 0.201 * k, 0.043, 0.516, 0.047, walnut)
    }
    q.light(0, -0.64, 0, 6.49, 3.7)
    q.glow(0, 0, 0, 2.3, 0.418, col)
  }
  for (const [x, h] of [
    [80.26, 7.43],
    [86, 7.43],
    [91, 7.43],
    [96, 6.83],
    [102, 6.83],
    [106, 5.84],
    [111, 5.61],
  ]) {
    const q = p.at(x, h, 43, R)
    q.solid(0, 0, 0, 4.72, 0.24, 0.23, walnut, WOOD)
    for (const side of [-1, 1]) {
      q.box(side * 2.15, (7.95 - h) * 0.5, 0, 0.111, 7.95 - h, 0.17, oak, BEAM)
      q.box(side * 2.15, -0.139, 0, 0.283, 0.129, 0.283, gold)
      for (let j = 1; j <= 4; j++) q.cube(side * j * 0.46, -0.17, 0, 0.103, j % 2 ? mint : honey, NEON)
    }
  }
}
function tools(m: Motion) {
  const p = m.b.root.at(85, 4, 38.1)
  for (const x of [-4.65, 4.65])
    for (const z of [-2.45, 2.45]) {
      p.solid(x, 1.78, z, 0.34, 3.56, 0.4, pine, BEAM)
      p.bar(x, 2.04, z, x * 0.67, 3.37, z, 0.18, oak)
    }
  for (const z of [-2.45, 2.45]) p.solid(0, 3.37, z, 9.74, 0.34, 0.48, oak, WOOD)
  for (let i = 0; i < 9; i++) p.box(0, 0.17 + i * 0.31, -2.5, 8.95, 0.29, 0.19, i % 2 ? walnut : pine, WOOD)
  p.block(0, -2.47, 9.17, 0.22, 2.9, 0)
  p.solid(0, 0.91, -1.71, 5.63, 0.154, 1.17, oak, WOOD)
  for (const x of [-2.53, 2.53]) p.solid(x, 0.42, -1.71, 0.26, 0.87, 1.12, walnut)
  for (let i = 0; i < 4; i++) {
    const q = p.at(-2.25 + i * 1.43, 0, -2.22)
    q.box(0, 1.83, 0, 0.119, 1.197, 0.148, oak, BEAM)
    q.box(0, 2.37, 0, 0.857, 0.157, 0.228, 0x8592ad)
    q.box(-0.387, 2.25, 0, 0.162, 0.154, 0.219, 0x7b8ea8)
    q.cube(0, 1.378, 0, 0.166, gold)
  }
  lantern(p.at(-1.96, 0.983, -1.64), 0.91)
  for (const x of [0.76, 1.67]) {
    p.box(x, 1.17, -1.66, 0.6, 0.383, 0.63, 0xde871a, SOFT)
    p.box(x, 1.034, -1.59, 0.741, 0.07, 0.82, gold)
    p.cube(x, 1.216, -1.326, 0.21, honey, LIGHT)
  }
  plaque(m, p.at(0, 2.77, 2.62), '旧矿工房', 2.89, 0x784632)
  for (const side of [-1, 1]) {
    silk(p.at(3.51 * side, 2.604, 2.47), 0.788, 0.486)
    bow(p.at(4.63 * side, 2.24, 2.68), 1.08)
  }
  p.light(0, 2.13, 0, 6.28, 3.59)
  const portal = m.b.root.at(80.15, 4, 46.74, R)
  stationArch(m, portal, '迎新站 · 矿道', 3.24, teal, 2.85)
  portal.solid(0, 1.43, -0.23, 3.12, 2.86, 0.25, 0x342843)
  portal.action('ridgeStation', '穿过矿道回迎新站', 0, 1.23, 0.54, 2.27)
  for (let i = 0; i < 3; i++) {
    const q = m.b.root.at(88.49 + 0.77 * i, 4, 46.66)
    q.solid(0, 0.47, 0, 0.67, 0.94, 0.72, oak, WOOD)
    for (const y of [0.14, 0.74]) q.box(0, y, 0, 0.7, 0.109, 0.77, indigo)
    crystal(q.at(0, 0.93, 0), 0.526 + i * 0.266, i === 2 ? violet : sky, true)
  }
  for (let i = 0; i < 7; i++) {
    const x = 80 + i * 1.66
    m.b.root.box(x, 4.046, 52, 0.43, 0.119, 2.661, pine, WOOD)
  }
  for (const z of [51.4, 52.6]) m.b.root.box(85, 4.134, z, 10.56, 0.111, 0.157, 0x9aa2ad)
}

function prismCave(m: Motion) {
  const root = m.b.root
  for (let i = 0; i < 3; i++) {
    const id = prisms[i]
    const x = 96.93 + 3.07 * i,
      z = 37.19 + (i === 1 ? 2.34 : 0)
    const p = root.at(x, 2, z)
    const color = [0xff7bad, sky, violet][i]
    p.solid(0, 0.34, 0, 1.07, 0.68, 1.05, 0x343854)
    p.box(0, 0.72, 0, 1.17, 0.14, 1.16, gold)
    p.box(0, 0.803, 0, 0.937, 0.042, 0.94, color, NEON)
    p.action(id, ['转动粉晶棱镜', '转动蓝晶棱镜', '转动紫晶棱镜'][i], 0, 1.32, 0, 2.19)
    p.light(0, 1.51, 0, 4.8, 1.93)
    for (let n = 0; n < 4; n++) {
      const a = Math.PI - R * n
      const q = p.at(0, 0, 0, a)
      const target = i + 1 === n
      q.box(0, 0.074, 1.12, 0.19, 0.06, 0.57, target ? honey : 0x6b7db6, target ? NEON : SOFT)
      if (target) {
        const b = q.at(0, 0, 1.66, Math.PI)
        b.glyph(star, 0, 0.394, 0, 0.099, 0.083, honey, LIGHT)
        b.box(0, 0.123, 0, 0.547, 0.233, 0.192, indigo)
      }
    }
    m.moving(
      p,
      (q) => {
        crystal(q.at(0, 0.81, 0), 1.524, color)
        q.box(0, 1.264, 0.66, 0.069, 0.073, 1.32, color, LIGHT)
        q.box(0, 1.262, 1.39, 0.22, 0.152, 0.197, color, NEON)
      },
      (mesh, s) => {
        if (!visibleNear(mesh, s, 38)) return
        const rem = s.slow ? 0 : Math.max(0, 1 - s.age(id) * 2.91)
        mesh.rotation.y = Math.PI - R * ((s.count(id) % 4) - rem ** 2)
      }
    )
    m.moving(
      p,
      (q) => {
        q.glyph(star, 0, 2.66, 0, 0.137, 0.173, honey, LIGHT)
        q.box(0, 4.183, 0, 0.085, 3.093, 0.083, color, LIGHT)
        for (let j = 0; j < 12; j++) {
          const a = (j * tau) / 12
          q.cube(0.84 * Math.sin(a), 2.166 + 0.151 * Math.cos(a * 3), 0.84 * Math.cos(a), 0.09, cream, NEON)
        }
      },
      (mesh, s) => {
        mesh.visible = visibleNear(mesh, s, 38) && s.count(id) % 4 === i + 1
        mesh.rotation.y = s.slow ? 0 : s.t
      }
    )
  }
  plaque(m, root.at(100, 6.49, 34.29), '流光水晶洞', 3.16)
  for (const side of [-1, 1]) {
    root.light(100 + 3.23 * side, 4.62, 37.84, 6.15, 3.84)
    rope(root.at(100 + 3.02 * side, 6.77, 35.07), 5.91, 0.783, true)
  }
  for (let i = 0; i < 13; i++) {
    const x = 95.54 + root.rnd() * 8.84
    const z = i % 2 ? 53.74 : 34.91
    geode(root.at(x, 2, z), 0.89 + root.rnd() * 2.35, i % 3 ? sky : violet)
  }
  // Inner curtain of water behind the prism dials.
  root.block(100, 34.65, 2.86, 0.51, 7.73, 2)
  for (let j = 0; j < 9; j++)
    root.box(98.76 + 0.314 * j, 4.81, 34.651, 0.324, 5.73, 0.271 + root.rnd() * 0.239, sky, CASCADE)
  for (const x of [96.22, 100, 103.31]) geode(root.at(x, 2, 47.04), 1.867, x === 100 ? mint : violet)
}

// A full-resolution lake reflection would be wasteful underground. A single
// surface combines the star field, specular ripples and a submerged whale
// silhouette. Its tail flexes about the peduncle as the whale swims by.
function starLake(m: Motion) {
  const { x, z, rx, rz } = mineLake
  const p = m.b.root.at(x, 0, z)
  // The tap target stays on the landing, in the same place as in the catalog.
  m.b.root.action('ridgeLake', '轻敲星湖水面', x, 0.84, 42.17, 2.41)
  // Mesh edges run through the middle of their matching stones. Start half
  // a facet before the landing so the far shore and both banks are symmetric.
  const sides = 26
  const geometry = new T.CircleGeometry(1, sides, -R - Math.PI / sides)
  geometry.scale(rx, rz, 1).rotateX(-R)
  const edge = geometry.getAttribute('position')
  for (let j = 2; j < sides - 1; j++) {
    const ax = edge.getX(j + 1),
      az = edge.getZ(j + 1)
    const bx = edge.getX(j + 2),
      bz = edge.getZ(j + 2)
    const q = p.at((ax + bx) / 2, 0, (az + bz) / 2, Math.atan2(az - bz, bx - ax))
    const width = Math.hypot(bx - ax, bz - az) + 0.11
    q.box(0, 0.13, 0, width, 0.278, 0.49, tint(rock, 0.71 + q.rnd() * 0.41))
    q.block(0, 0, width, 0.49, 1.61, 0, false)
    if (j % 3 === 0) crystal(q.at(0, 0.266, 0), 0.57 + q.rnd() * 0.91, sky, true)
  }
  // The closed lake remains a barrier, with dry corners open for walking.
  // Inscribed rectangles cover the interior up to the foot of the landing.
  for (let j = 1; j <= 5; j++) {
    const a = (R * j) / 7
    const north = -rz * Math.sin(a)
    const south = Math.min(2.3, -north)
    p.block(0, (north + south) / 2, 2 * rx * Math.cos(a), south - north, 1.61, 0, false)
  }
  const dock = p.at(0, 0, 3.23)
  dock.box(0, 0.1, 0, 3.58, 0.2, 1.86, walnut, WOOD)
  dock.block(0, 0, 3.58, 1.86, 0.22, 0, false)
  for (let i = -2; i <= 2; i++) dock.box(0, 0.207, i * 0.37, 3.48, 0.026, 0.356, i % 2 ? oak : 0xc57f4c, WOOD)
  for (const side of [-1, 1]) {
    dock.box(side * 1.726, 0.213, 0, 0.115, 0.042, 1.86, honey, LIGHT)
    p.light(2.93 * side, 2.17, 0.52, 6.56, 3.73)
  }
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.794,
      y = 4.17 + Math.cos(i * 1.31) * 0.57
    p.box(x, (7.95 + y) / 2, -3.31, 0.027, 7.95 - y, 0.027, teal)
    const col = i % 2 ? sky : honey
    p.glyph(star, x, y, -3.31, i === 0 ? 0.166 : 0.081, 0.097, col, LIGHT)
    p.glow(x, y, -3.31, i === 0 ? 2.56 : 1.29, 0.332, col)
  }
  for (let j = 0; j < 86; j++) {
    p.cube(
      (p.rnd() - 0.5) * 9,
      7.35 + p.rnd() * 0.43,
      (p.rnd() - 0.5) * 6.75,
      0.047 + p.rnd() * 0.112,
      j % 4 ? sky : snow,
      LIGHT
    )
  }
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, wave: { value: 0 }, spark: { value: 0 } },
    vertexShader: `
      varying vec2 coord;
      void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform float time,wave,spark;
      float noise(vec2 p){return fract(sin(dot(p,vec2(61.39,89.67)))*7463.8);}
      float oval(vec2 p,vec2 size){return 1.-smoothstep(.93,1.06,length(p/size));}
      void main(){
        vec2 p=coord-.5;
        float shore=length(p)*2.;
        float d=length((p+vec2(0.,.349))*vec2(${(rx / rz).toFixed(5)},1.));
        float ring=exp(-abs(d-wave*.36)*65.)*max(0.,1.-wave*.28);
        p.y+=.009*sin(p.x*55.+time*1.8)+.007*cos(p.y*78.+time*.92)+ring*.035;
        vec3 col=mix(vec3(.04,.12,.34),vec3(.21,.52,.71),smoothstep(.05,.65,length(p)));
        vec2 b=p-vec2(.92-mod(time*.08,1.84),.08*sin(time*.74));
        float body=oval(b,vec2(.224,.117));
        float fluke=sin(time*2.74)*.44;
        b.y-=(max(0.,b.x-.07)*fluke);
        float tail=oval(b-vec2(.213,0.),vec2(.126,.047));
        tail+=oval(vec2(b.x-.326+abs(b.y)*.62,b.y),vec2(.052,.113));
        float fin=oval(vec2(b.x-.06+b.y*.69,b.y+.091),vec2(.048,.107));
        col=mix(col,vec3(.009,.038,.123),min(1.,tail+body+fin)*.93);
        col+=vec3(.26,.88,1.)*oval(b-vec2(-.143,-.023),vec2(.009,.012));
        vec2 cell=p*vec2(26.,21.);
        float k=noise(floor(cell));
        float glow=step(.8,k)*(.65+.33*sin(time*2.+k*84.));
        float star=1.-smoothstep(.01,.074,length(fract(cell)-.5));
        col+=(glow*star+ring*.69)*vec3(.59,.91,1.);
        float ripple=sin(p.y*111.+time*1.17+1.4*sin(p.x*23.+time*.57));
        col+=.017*ripple+spark*vec3(.05,.14,.24);
        col+=vec3(.03,.18,.17)*smoothstep(.69,.96,shore);
        col*=1.-.37*smoothstep(.855,.967,shore);
        gl_FragColor=vec4(col,1.);
      }
    `,
  })
  const lake = new T.Mesh(geometry, material)
  lake.name = 'starLake'
  lake.position.set(p.x, 0.055, p.z)
  m.scene.add(lake)
  m.updates.push((s) => {
    const age = s.age('ridgeLake')
    material.uniforms.time.value = s.slow ? 11 : age < 12 ? 5.23 + age : s.t % 230
    material.uniforms.wave.value = age < 4 ? age : 4
    material.uniforms.spark.value = Math.max(0, 1 - age / 4)
  })
}
function station(m: Motion) {
  const p = m.b.root
  const a = p.at(110, 0, 30)
  plaque(m, p.at(112, 3.72, 33.64, Math.PI), '遗忘车站', 3.41, teal)
  plaque(m, p.at(112, 3.64, 34.19), '遗忘车站', 3.64, teal)
  for (let i = 0; i < 19; i++) {
    const x = 89.8 + 1.26 * i
    p.box(x, 0.046, 30.77, 1.235, 0.097, 3.22, i % 2 ? 0x7b768c : 0x8d8491)
    p.box(x, 0.112, 29.36, 1.233, 0.066, 0.197, honey, LIGHT)
    if (i % 4 === 0) {
      p.solid(x, 3.93, 32.32, 0.254, 7.86, 0.264, pine, BEAM)
      p.solid(x, 4.25, 29.26, 0.314, 0.278, 6.41, oak, WOOD)
      p.box(x, 3.57, 29.48, 0.084, 1.31, 0.09, indigo)
      p.box(x, 3.14, 29.53, 0.482, 0.55, 0.42, honey, LIGHT)
      p.glow(x, 3.14, 29.53, 2.9, 0.43)
      p.light(x, 3, 29.56, 5.53, 2.81)
      silk(p.at(x, 3.289, 31.86), 0.825, 0.682)
      bow(p.at(x, 2.155, 32.15, Math.PI), 0.969)
      if (i < 16) rope(p.at(x + 2.52, 4.09, 32.27), 5.04, 0.393, true)
    }
  }
  for (const x of [86, 92, 98, 104, 110, 116]) p.light(x, 2.32, 26.82, 6.76, 2.67)
  for (const x of [110.47, 113.53]) silk(p.at(x, 2.67, 34.38), 0.818, 1.59)
  for (const x of [109.69, 114.31]) {
    p.solid(x, 2.241, 34.27, 0.349, 4.58, 0.327, teal, BEAM)
    p.box(x, 1.92, 34.439, 0.12, 3.218, 0.047, mint, LIGHT)
    p.box(x, 0.24, 34.26, 0.43, 0.49, 0.396, indigo)
  }
  p.light(112, 2.57, 32.18, 6.32, 3.41)
  p.light(116, 2.48, 29.56, 5.83, 3.61)
  // The destination board stays blank. The whistle calls up a row of
  // glowing silhouettes that pass the platform and fade into the tunnel.
  plaque(m, p.at(109, 3.87, 24.12), '终点 · ？？', 3.74)
  const bell = p.at(106, 0, 31.16)
  bell.action('ridgeWhistle', '拉响末班车汽笛', 0, 1.04, 0, 1.71)
  bell.solid(0, 0.94, 0, 0.19, 1.87, 0.21, teal)
  bell.box(0, 1.76, 0, 0.594, 0.62, 0.56, gold)
  bell.box(0, 1.421, 0, 0.67, 0.11, 0.68, honey, NEON)
  bell.box(0, 1.19, 0.23, 0.051, 0.614, 0.051, cream)
  bell.cube(0, 0.915, 0.23, 0.18, 0xd25943)
  stars(a.at(0, 0.134, 0), 0.86)
  m.moving(
    p.at(111, 0.66, 25.14),
    (q) => {
      for (let i = 0; i < 5; i++) {
        q.box(i * 2, 1, 0, 1.788, 1.87, 1.55, 0x224064)
        q.box(i * 2, 1.77, 0, 1.93, 0.164, 1.68, honey, NEON)
        q.box(i * 2, 1.13, 0.788, 1.196, 0.681, 0.081, i % 2 ? mint : honey, LIGHT)
      }
    },
    (mesh, s) => {
      const t = s.age('ridgeWhistle')
      mesh.visible = t < 4.86
      if (mesh.visible) {
        mesh.position.x = s.slow ? 98 : 111 - t * 6
        mesh.scale.y = Math.min(1, t * 4, (4.86 - t) * 1.5)
      }
    }
  )
  for (let i = 0; i < 15; i++)
    geode(p.at(81 + p.rnd() * 35, 0, 24.6), 1.12 + 2.17 * p.rnd(), i % 2 ? sky : violet, false)
}

function shaft(m: Motion) {
  const p = m.b.root.at(118, 0, 30)
  // Directional lamps give the rider a sense of speed in the sealed rock
  // between the snow shelf and the upper station.
  for (let i = 0; i < 8; i++) {
    const y = 8.39 + 0.83 * i
    const q = p.at(-1.023, y, 0, R)
    q.box(0, 0, 0, 2.41, 0.78, 0.059, i % 2 ? teal : indigo, BEAM)
    q.glyph(star, 0, 0, 0.045, 0.075, 0.055, i % 3 ? honey : mint, LIGHT)
    for (const side of [-1, 1]) {
      q.box(side * 0.65, 0, 0.056, 0.37, 0.079, 0.04, i % 2 ? honey : mint, NEON)
      q.box(side * 0.958, 0, 0.056, 0.082, 0.79, 0.044, honey, LIGHT)
    }
  }
  for (const s of [-1, 1]) {
    for (const z of [-1.14, 1.14]) {
      p.solid(s * 0.941, 9.31, z, 0.18, 18.62, 0.216, indigo)
      p.box(s * 0.944, 9.284, z + 0.098, 0.065, 18.51, 0.068, mint, NEON)
    }
  }
  p.solid(0, 18.514, 0, 2.362, 0.371, 2.98, teal)
  for (let i = 0; i < 5; i++) {
    for (const side of [-1, 1]) {
      p.box(0, 1.82 + 3.2 * i, side * 1.17, 1.92, 0.061, 0.084, honey, LIGHT)
      p.light(0, 1.82 + 3.2 * i, side * 1.17, 3.7, 1.38)
    }
  }
  for (const y of [0, 15]) {
    for (const side of [-1, 1]) railing(p.at(0, y, side * 1.27), 2.17, 1.62, indigo, mint)
    railing(p.at(1.051, y, 0, R), 2.54, 1.62, indigo, mint)
    p.box(-1.048, y + 0.93, 0, 0.128, 0.125, 2.37, gold)
    p.block(-1.048, 0, 0.126, 2.41, y + 1.62, y)
    plaque(m, p.at(-1.098, y + 2.937, 0, -R), y ? '下行 · 星湖' : '上行 · 星树', 2.64, teal)
  }
}
export function mine(m: Motion) {
  adits(m)
  tools(m)
  prismCave(m)
  starLake(m)
  station(m)
  shaft(m)
}
