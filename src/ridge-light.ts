import * as T from 'three'
import type { Motion } from './district.ts'
import { candy, honey, mint, sky, tau } from './ridge-kit.ts'
import { carousel, trackPose, wheel } from './rides.ts'

// A continuous light chase through four elevations. The only clock is the
// shared scene event age, so a late join, pause or tab resume skips directly
// to the correct phase, without simulating missed particle frames.
export function ridgeLight(m: Motion) {
  const positions: number[] = [],
    colors: number[] = [],
    cues: number[] = []
  function bulb(x: number, y: number, z: number, c: number, start: number, end: number, size = 1) {
    positions.push(x, y, z)
    colors.push((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)
    cues.push(start, end, size)
  }
  for (let i = 0; i < 48; i++) {
    const f = i / 47
    const a = f * tau * 1.83
    bulb(
      100 + Math.cos(a) * (1.46 - f * 0.66),
      4.2 + 4.6 * f,
      37.82 + Math.sin(a) * 1.33,
      sky,
      1.6 * f,
      2.8 + 1.6 * f
    )
    bulb(
      100 + Math.cos(a) * 1.1 + f * 9,
      8.87 + 6.21 * f,
      37 - 2.4 * f + Math.sin(a),
      mint,
      1.44 + 1.21 * f,
      3.9 + 1.32 * f
    )
  }
  for (let i = 0; i < 128; i++) {
    const f = i / 127,
      a = 5 * tau * f
    const r = 3.38 - f * 2.61
    const x = 109 + r * Math.sin(a),
      z = 34.6 + r * Math.cos(a),
      y = 16.2 + 10.21 * f
    bulb(x, y, z, candy[i % 5], 1.96 + 2.86 * f, 12 + 3 * f, 1.14)
    bulb(x, y, z, honey, 24.42 + 4.38 * f, 32.5 + 1.3 * f, 1.26)
  }
  for (let i = 0; i < 26; i++) {
    const a = (i * tau) / 26
    for (let j = 0; j < 4; j++) {
      const r = 1.79 + j * 0.86
      const y = 26.5 + (j + 1) * 0.61 * Math.cos(a * 3)
      const x = 109 + r * Math.sin(a),
        z = 34.6 + r * Math.cos(a)
      bulb(x, y, z, i % 2 ? honey : mint, 4.42 + j * 0.28, 6.86 + j * 0.28, 1.57)
      bulb(x, y, z, i % 2 ? honey : sky, 28.27 + j * 0.43, 33 + j * 0.32, 1.67)
    }
  }
  for (let i = 0; i < 96; i++) {
    const f = i / 95
    const p = trackPose('ridgeCable', 1 - f)
    bulb(p.x, p.y + 2.92, p.z, honey, 5 + 3.6 * f, 9 + 2.7 * f, 1.06)
    bulb(p.x, p.y + 2.92, p.z, mint, 24 + 2.6 * (1 - f), 31 + 2.1 * (1 - f))
  }
  for (let i = 0; i < 24; i++) {
    const t = i / 23
    bulb(
      78 + 17 * t,
      4.34 + 6.36 * t + 6.61 * Math.sin(Math.PI * t),
      72 + 14 * t,
      mint,
      8.55 + 2.46 * t,
      10.89 + 2.1 * t,
      1.29
    )
  }
  for (let j = 0; j < 12; j++) {
    const a = (tau * j) / 12
    for (let k = 1; k <= 11; k++) {
      const r = 0.89 * k
      const y = wheel.y + Math.cos(a) * r,
        z = wheel.z + Math.sin(a) * r
      bulb(wheel.x - 1.54, y, z, j % 2 ? sky : honey, 10.68 + 0.16 * k, 15.4 + 0.22 * k, 1.44)
      bulb(wheel.x - 1.54, y, z, candy[j % 5], 23.3 + j * 0.16 + 0.14 * k, 32.2 + 0.12 * k, 1.31)
    }
  }
  for (let i = 0; i < 264; i++) {
    const f = i / 263
    const p = trackPose('ridgeCoaster', f)
    const s = i % 2 ? 1 : -1
    const x = p.x + s * Math.cos(p.heading) * 0.75,
      z = p.z - s * Math.sin(p.heading) * 0.75
    bulb(x, p.y - 0.61, z, s > 0 ? honey : mint, 13 + f * 9, 15.28 + f * 9, 1.16)
    bulb(x, p.y - 0.61, z, candy[i % 5], 26.5 + f * 2.6, 32 + f * 1.82, 1.06)
  }
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 36; i++) {
      const a = (tau * i) / 36,
        d = 5.27 - j * 0.77
      bulb(
        carousel.x + Math.cos(a) * d,
        3.55 + j * 0.29,
        carousel.z + Math.sin(a) * d,
        candy[(i + j) % 5],
        17 + 0.4 * j + (1.67 * i) / 36,
        26 + 0.31 * j,
        1.22
      )
    }
  }
  for (let i = 0; i < 53; i++) {
    const x = 59 + i * 0.62
    for (const s of [-1, 1]) {
      bulb(x, 0.146, 86 + s * 2.22, honey, 22.89 - i * 0.074, 32.51 - i * 0.014)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('lightColor', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('cue', new T.Float32BufferAttribute(cues, 3))
  const material = new T.ShaderMaterial({
    uniforms: { age: { value: 0 }, reduced: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec3 lightColor,cue;
      varying vec3 tint;
      varying float alpha;
      uniform float age,reduced;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        float center=smoothstep(cue.x,cue.x+.36,age)*(1.-smoothstep(cue.y-.85,cue.y,age));
        float wave=1.-.23*cos((age-cue.x)*3.76);
        alpha=mix(center*wave,.47*smoothstep(.0,1.,age)*(1.-smoothstep(31.,34.,age)),reduced);
        tint=lightColor;
        gl_PointSize=clamp(330.*cue.z/max(1.,-view.z),2.8,39.);
        gl_Position=projectionMatrix*view;
      }
    `,
    fragmentShader: `
      varying vec3 tint;varying float alpha;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float l=exp(-dot(p,p)*17.)*.41+exp(-dot(p,p)*155.);
        gl_FragColor=vec4(tint,l*alpha);
      }
    `,
  })
  const chase = new T.Points(geometry, material)
  chase.visible = false
  m.scene.add(chase)
  m.updates.push((s) => {
    chase.visible = s.illumination >= 0 && s.illumination < 34
    if (chase.visible) {
      material.uniforms.age.value = s.illumination
      material.uniforms.reduced.value = Number(s.slow)
    }
  })
}
