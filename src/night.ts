import * as T from 'three'
import { type Uniforms, color3 } from './lighting.ts'
import { horizon } from './meadow-material.ts'
import { shopData, SHOP } from './surfaces.ts'
import { globalPoint, TOWER, origins, HOUSE_Z, THIRD, FLOOR } from './rules.ts'
import { seeded, clamp, smooth, SHOW } from './rules.ts'

function sky(scene: T.Scene, u: Uniforms) {
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: u,
    vertexShader: `
      varying vec3 v;
      void main(){
        v=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader: `
      varying vec3 v;uniform vec3 uFlash;uniform float uDay,uDusk,uHour,uTime,uMeadow,uAurora;uniform sampler2D uNoise;
      ${horizon}
      void main(){
        vec3 n=normalize(v);
        float horizon=pow(max(0.,1.-max(0.,n.y)),4.);
        vec3 col=mix(vec3(.009,.022,.142),vec3(.063,.181,.55),horizon);
        col+=vec3(.006,.01,.047)*sin(n.x*8.+n.z*6.+n.y*16.);
        float horizonGlow=pow(1.-clamp(n.y,0.,1.),2.);
        vec3 blue=mix(vec3(.245,.57,.909),vec3(.751,.876,1.),horizonGlow);
        blue=mix(blue,mix(vec3(.493,.395,.737),vec3(.992,.654,.537),horizonGlow),uDusk*.94);
        vec3 sun=normalize(vec3(cos((uHour-6.)*.262),max(.38,.25+sin((uHour-6.)*.262)),-.63));
        float sunDist=length(n-sun);
        blue+=vec3(.39,.251,.112)*exp(-sunDist*4.);
        if(length(floor((n-sun)*141.+.5))<9.)blue=vec3(1.,.957,.729);
        if(n.y>.03){
          vec2 uv=floor(18.*n.xz/n.y+vec2(uTime*.32,0.));
          float cloud=.75*texture2D(uNoise,uv/128./vec2(11.,5.)).r+.25*texture2D(uNoise,uv/128./vec2(4.,2.)).g;
          blue=mix(blue,vec3(.951,.934,.967),smoothstep(.61,.85,cloud)*.61*smoothstep(.04,.29,n.y));
        }
        if(n.z<-.5){
          vec2 q=vec2(n.x,n.y)/(-n.z)-vec2(.043,.097);
          float d=length(q);
          col+=vec3(.58,.43,.19)*exp(-d*23.);
          vec2 grid=floor(q*173.+.5);
          if(length(grid)<7.05)col=mix(vec3(1.,.92,.603),vec3(1.,.998,.838),fract(dot(grid,vec2(5.77,9.242))));
        }
        vec3 sky=mix(col,blue,min(1.,uDay+uDusk*.392))+uFlash*(.18+horizon*.16);
        if(uMeadow>.5){
          vec3 nightField=mix(vec3(.046,.079,.227),vec3(.225,.263,.487),horizonGlow);
          vec3 pastel=mix(blue,vec3(.55,.701,.814),.418);
          float phi=n.x*.71+n.z*.54;
          float bend=.29+.087*sin(n.x*5.+n.z*6.+uTime*.064)+.044*sin(phi*20.+uTime*.091);
          float curtain=smoothstep(bend-.075,bend+.027,n.y)*(1.-smoothstep(bend+.017,bend+.374,n.y));
          float stripe=.783+.112*sin(phi*71.+uTime*.257)+.064*sin(n.z*158.+uTime*.61);
          nightField+=mix(vec3(.11,.32,.268),vec3(.295,.117,.31),clamp(.5+phi,0.,1.))*curtain*stripe*.535;
          if(n.z<-.5){
            vec2 q=n.xy/-n.z-vec2(.236,.265);
            nightField+=vec3(.37,.391,.426)*exp(-length(q)*13.);
            vec2 grid=floor(q*156.+.5);
            if(length(grid)<9.4)nightField=vec3(.93,.944,1.)-fract(grid.x*.462+grid.y*.731)*.093;
          }
          sky=mix(nightField,pastel,min(1.,uDay+.287*uDusk));
          if(uAurora>.001){
            float wave=.057*sin(phi*13.7-uTime*.121)+.024*cos(n.z*38.1+uTime*.117);
            float band=max(0.,n.y-bend-wave+.074);
            float ray=smoothstep(0.,.067,band)*(1.-smoothstep(.056,.384,band));
            vec3 tint=mix(vec3(.104,.78,.702),vec3(.796,.388,.965),smoothstep(-.42,.51,phi+band));
            sky=mix(sky,sky*vec3(.72,.84,.94)+tint*ray*stripe*.57,uAurora);
          }
          sky=mix(horizonColor(uDay,uDusk),sky,smoothstep(-.084,.202,n.y))+uFlash*.09;
        }
        gl_FragColor=vec4(sky,1.);
      }`,
  })
  const dome = new T.Mesh(new T.SphereGeometry(125, 24, 16), material)
  dome.frustumCulled = false
  dome.renderOrder = 2
  scene.add(dome)
}

function weather(scene: T.Scene, u: Uniforms) {
  const rng = seeded(1284)
  const stars = 3000,
    flakes = 2700,
    n = stars + flakes
  const geo = new T.BufferGeometry()
  const pos = new Float32Array(n * 3),
    size = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2,
      y = rng(),
      r = Math.sqrt(1 - y * y)
    if (i < stars) {
      pos.set([r * Math.cos(a), y, r * Math.sin(a)], 3 * i)
      size[i] = 0.29 + Math.pow(rng(), 4) * 1.42
    } else {
      pos.set([rng() * 54 - 23, rng() * 14, rng() * 50 - 28], 3 * i)
      size[i] = -(0.009 + rng() * 0.032)
    }
  }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('scale', new T.BufferAttribute(size, 1))
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      ...u,
      pixels: { value: 1 },
      roofs: {
        value: shopData.map(([x, z, angle]) => {
          const center = globalPoint('town', x, z)
          return new T.Vector4(center.x, center.z, Math.cos(angle), Math.sin(angle))
        }),
      },
    },
    vertexShader: `
      attribute float scale;
      varying vec4 ink;
      uniform float uTime,pixels,uDay,uCottage,uMeadow;
      uniform vec2 uShift;
      uniform vec4 roofs[${shopData.length}];
      uniform vec3 uCamp;
      void main(){
        if(scale>0.){
          vec4 v=viewMatrix*vec4(position,0.);
          gl_Position=projectionMatrix*vec4(v.xyz*109.,1.);
          gl_PointSize=max(2.,5.8*scale*pixels/850.);
          ink=vec4(.71,.805,1.,(.8+.2*sin(uTime*1.65+216.*scale))*min(1.,scale)*(1.-uDay));
        }else{
          vec3 p=position;
          vec2 shift=mod(uShift,46.)*uMeadow;
          p.xz=mod(position.xz-shift-cameraPosition.xz+23.,46.)+cameraPosition.xz-23.;
          p.x+=.66*sin(.72*uTime+position.x+position.z);
          p.z+=.56*sin(.47*uTime+position.y);
          p.y=mod(position.y-uTime*(.48-5.6*scale),mix(18.,14.,uMeadow))-uMeadow*3.64;
          vec4 v=viewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*v;
          float size=clamp(-scale*pixels/max(.21,-v.z),1.1,7.);
          gl_PointSize=size;
          ink=vec4(.8,.838,1.,-smoothstep(.45,3.,-v.z)*(.44+.32*sin(position.x*4.)));
          if(uMeadow>.5){
            ink.a*=.631;
            vec2 q=p.xz-uCamp.xz+vec2(1.995,2.924);
            q=mat2(.848,.529,-.529,.848)*q;
            if(abs(q.y)<2.14&&p.y<3.042-abs(q.x)*1.36)ink.a=0.;
          }
          if(uMeadow<.5&&p.z>20.&&abs(p.x)>4.&&p.y<10.95){
            for(int i=0;i<${shopData.length};i++){
              vec4 r=roofs[i];
              vec2 local=mat2(-r.z,-r.w,r.w,-r.z)*(p.xz-r.xy);
              if(abs(local.x)<${(SHOP.width / 2 + 0.24).toFixed(2)}&&abs(local.y)<${(SHOP.depth / 2 + 0.34).toFixed(2)}&&p.y<10.36-.626*abs(local.x))ink.a=0.;
              if(abs(local.x)<7.16&&local.y>5.72&&local.y<7.5&&p.y<4.31)ink.a=0.;
            }
          }
          if(uMeadow<.5&&abs(p.x)<5.59&&abs(p.z-${(origins.town.z - TOWER.z).toFixed(2)})<5.59&&p.y<14.44)ink.a=0.;
          if(uMeadow<.5 && uCottage>.5 && abs(p.x)<8.22 && p.z< ${(HOUSE_Z + 1.52).toFixed(2)} && p.z> ${(HOUSE_Z - 13.64).toFixed(2)} && p.y<${(FLOOR + THIRD + 7.44).toFixed(2)}-.465*abs(p.z+${(6.46 - HOUSE_Z).toFixed(2)})) ink.a=0.;
        }
      }`,
    fragmentShader: `
      varying vec4 ink;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float r=dot(q,q);
        float f=ink.a>0.?(.412*exp(-r*14.)+step(max(abs(q.x),abs(q.y)),.153)):1.;
        gl_FragColor=vec4(ink.rgb,abs(ink.a)*f);
      }`,
  })
  const points = new T.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 3
  scene.add(points)
  return (height: number, reduced: boolean, lower: boolean) => {
    mat.uniforms.pixels.value = height
    geo.setDrawRange(0, stars + (reduced ? 0 : lower ? 1000 : flakes))
  }
}

export function stream(scene: T.Scene, u: Uniforms, x = 18.2, z = -10, width = 4.61, depth = 57) {
  const water = new T.Mesh(
    new T.PlaneGeometry(width, depth),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: `
      varying vec3 v;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        v=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
      fragmentShader: `
      varying vec3 v;
      uniform float uTime,uDay,uCottage;
      uniform vec3 uFlash;
      uniform sampler2D uNoise;
      float streak(vec3 eye,vec3 L,vec2 p,float chop){
        vec2 ray=normalize(L.xz-eye.xz);
        vec2 d=p-eye.xz;
        float off=abs(d.x*ray.y-d.y*ray.x+chop*.69);
        return exp(-off*6.)*smoothstep(0.,2.2,dot(d,ray))*max(0.,1.-abs(length(d)-distance(eye.xz,L.xz)*.69)*.103);
      }
      void main(){
        vec2 p=v.xz;
        vec2 uv=floor(p*vec2(6.,13.));
        float t=floor(uTime*9.)/128.;
        vec3 r=texture2D(uNoise,uv/128.+vec2(.0,-t)).rgb;
        float w=sin(uv.y*.72+uv.x*.52-uTime*2.72);
        float wave=r.g*.43+w*.3;
        float chop=r.b-.5+.35*w;
        vec3 col=mix(vec3(.013,.117,.317),vec3(.034,.735,.834),wave+.18);
        col+=step(.65,wave)*vec3(.36,.51,.42);
        float lamps=streak(cameraPosition,vec3(15.52,2.,-7.03),p,chop)+streak(cameraPosition,vec3(21.28,2.,-7.03),p,chop);
        col+=vec3(1.,.514,.19)*lamps*(.48+r.x)*uCottage*(1.-uDay);
        col=mix(col,vec3(.307,.645,.744)+vec3(.065,.094,.086)*w,uDay*.774);
        col+=uFlash*(.56+r.g)*(.47+.53*cos(uv.x*1.95+chop));
        gl_FragColor=vec4(col,1.);
      }`,
    })
  )
  water.rotation.x = -Math.PI / 2
  water.position.set(x, -0.161, z)
  scene.add(water)
  return water
}

const gold = 0xffac39,
  pink = 0xff3b87,
  lilac = 0xae79ff,
  mint = 0x66ffe3,
  ice = 0x5fbcff
interface Burst {
  t: number
  x: number
  y: number
  z: number
  r: number
  color: number
  heart: boolean
  seed: number
}
function schedule() {
  const list: Burst[] = []
  const add = (t: number, x: number, y: number, z: number, r: number, color: number, heart = false) => {
    list.push({ t, x, y, z, r, color, heart, seed: 805 + list.length * 291 })
  }
  // The first trio hangs over the screen. The northern sequence is also
  // visible through the cottage window. All coordinates remain world-space.
  add(0, 9.25, 24.24, -46, 10.48, gold)
  add(0.51, 30, 27.15, -35, 8.5, pink, true)
  add(0.91, 44, 18, -9, 8.6, lilac)
  add(1.34, -15, 15, -54, 5.6, mint)
  add(1.93, 2, 9, -58, 5.9, gold)
  add(2.21, 47, 18, 1, 6.4, pink)
  add(2.35, 15, 10, -32, 3.4, ice)
  const rnd = seeded(771)
  for (let i = 0; i < 8; i++) {
    const t = 3.17 + i * 2.993
    const colors = [pink, gold, ice, lilac, mint]
    const x = rnd() * 9 - 4.5
    add(t, x, i % 2 === 0 ? 11 : 16, -57, 7.4, colors[i % 5], i % 3 === 0)
    add(t + 0.382, 35 + rnd() * 9, 13 + rnd() * 9, -29, 7.2, colors[(i + 1) % 5])
    add(t + 0.68, -21 - rnd() * 8, 14, -36, 6.5, colors[(i + 2) % 5])
    add(t + 1.03, 14 + rnd() * 10, 13 + rnd() * 9, -38, 8, i % 2 ? pink : gold, i % 2 === 1)
    add(t + 1.62, 34, 13, 20, 5 + rnd() * 3, colors[(i + 3) % 5])
    add(t + 1.865, -24, 16, 33, 7.2, colors[i % 5])
    add(t + 2.04, 4, 14, -43, 5.7, colors[(i + 1) % 5])
    add(t + 2.37, -46, 14, -7, 8.6, colors[(i + 3) % 5])
  }
  add(27.36, -18, 16, -46, 9, lilac)
  add(27.83, 43, 17, -18, 8, ice)
  add(28, 2, 23, -52, 9, gold)
  add(28.54, 30, 25, -35, 10.3, pink, true)
  add(28.77, 40, 11, -32, 5, gold)
  add(28.87, -32, 17, 22, 8, pink, true)
  // Additional volleys face the southern clock tower and the two outskirts.
  add(0.184, -2.216, 9.331, -57, 4.183, gold)
  for (let i = 0; i < 7; i++) {
    const start = 0.062 + i * 4.168
    add(start, 3, 31, 79, 10.41, i % 2 ? lilac : gold)
    add(start + 0.662, -19, 21, 75, 7.64, pink, true)
    add(start + 1.614, 21, 19, 69, 7.472, i % 2 ? ice : mint)
    add(start + 0.27, -39, 19, -48, 9.55, i % 2 ? pink : gold, i % 2 === 1)
    add(start + 0.343, 59, 22, -48, 8.96, i % 2 ? ice : gold)
    add(start + 1.301, 85, 16, -9, 8.22, i % 2 ? lilac : pink, i % 2 === 0)
  }
  return list
}

export const bursts = schedule().sort((a, b) => a.t - b.t)
function fireworks(scene: T.Scene, u: Uniforms) {
  const pool = 53000,
    plans = bursts
  const geo = new T.BufferGeometry(),
    pos = new Float32Array(pool * 3),
    tones = new Float32Array(pool * 4)
  const a = new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage)
  const b = new T.BufferAttribute(tones, 4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', a)
  geo.setAttribute('tint', b)
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { pixels: { value: 900 } },
    vertexShader: `
      uniform float pixels;attribute vec4 tint;
      varying vec4 ink;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(tint.a*pixels*5.6/max(.4,-p.z),2.,112.);
        ink=vec4(tint.rgb,min(1.,tint.a*10.));
      }`,
    fragmentShader: `
      varying vec4 ink;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float m=max(abs(q.x),abs(q.y));
        float r=dot(q,q);
        float hot=step(m,.174);
        vec3 c=mix(ink.rgb,vec3(1.),.52*step(m,.105));
        gl_FragColor=vec4(c,(.793*hot+.379*exp(-r*9.3)+.153*exp(-r*3.8))*ink.a);
      }`,
  })
  const cloud = new T.Points(geo, mat)
  cloud.renderOrder = 5
  cloud.frustumCulled = false
  scene.add(cloud)
  let count = 0
  function point(x: number, y: number, z: number, rgb: number[], size: number) {
    if (count >= pool || size < 0.006) return
    pos[count * 3] = x
    pos[count * 3 + 1] = y
    pos[count * 3 + 2] = z
    tones[count * 4] = rgb[0]
    tones[count * 4 + 1] = rgb[1]
    tones[count * 4 + 2] = rgb[2]
    tones[count * 4 + 3] = size
    count++
  }
  function burst(q: Burst, t: number, low: boolean, weight: number) {
    const { x, y, z, r, heart } = q,
      rng = seeded(q.seed),
      rgb = color3(q.color)
    const light = weight * (0.44 * Math.exp(-3.84 * t) + 0.105 * Math.sin(clamp(t / 3.01, 0, 1) * Math.PI))
    const flash = u.uFlash.value
    flash.x += light * rgb[0]
    flash.y += light * rgb[1]
    flash.z += light * rgb[2]
    const n = heart ? (low ? 152 : 248) : low ? 51 : q.color === gold ? 98 : 76
    const trail = heart
      ? 3
      : Math.max(2, Math.ceil((low ? 11 : q.color === gold ? 27 : 19) * Math.min(1, t * 1.39)))
    if (!heart && t < 0.64) {
      point(x, y, z, rgb, weight * (0.378 + 1.4 * Math.exp(-t * 7)))
    }
    const yaw = Math.atan2(x, -z)
    for (let i = 0; i < n; i++) {
      const f = i / n,
        a = f * Math.PI * 2,
        k = rng(),
        s = rng(),
        v = rng()
      let dx: number, dy: number, dz: number
      if (heart) {
        const u = Math.sin(a) ** 3
        dx = u * Math.cos(yaw) + (k - 0.5) * 0.053
        dy =
          (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16 +
          (v - 0.5) * 0.051
        dz = u * Math.sin(yaw) + (s - 0.5) * 0.122
      } else {
        const height = f * 2 - 1,
          span = Math.sqrt(1 - height * height)
        dx = Math.cos(i * 2.4) * span
        dy = height
        dz = Math.sin(i * 2.4) * span
      }
      const scale = r * (heart ? 1 : (i % 4 ? 0.765 : 0.412) + k * 0.336)
      const fade = 1 - smooth(1.3 + s * 0.433, 2.42 + s * 0.78, t)
      const color = !heart && q.color === lilac && k > 0.48 ? [0.315, 0.594, 1] : rgb
      if (fade < 0.02) continue
      for (let j = 0; j < trail; j++) {
        const tail = j / trail
        const age = heart ? t - j * 0.05 : t - Math.min(t, 1.245 + 0.276 * s) * tail
        if (age < 0) continue
        const h = heart ? Math.min(1, age * 1.48) : age
        const span = (1.044 - Math.exp(-h * (heart ? 3.4 : 1.598))) * scale
        const twinkle = 0.786 + 0.203 * Math.sin(41.45 * v + age * 14 + j * 4)
        const scatter = (v - 0.45) * age
        const sz =
          (heart ? 0.238 : 0.232 + 0.091 * s) * (1 - 0.818 * tail) * fade * twinkle * (r / 9) * weight
        const drop = heart ? 0.347 : 1.125
        point(x + dx * span + scatter, y + dy * span - drop * age * age + s * 0.105, z + dz * span, color, sz)
        if (j === 0 && fade > 0.74 && !low && i % 3 === 0) {
          point(
            x + dx * span + scatter,
            y + dy * span - drop * age * age + s * 0.105,
            z + dz * span,
            [1, 0.802, 0.495],
            sz * 1.28
          )
        }
      }
    }
  }
  return (t: number, height: number, low: boolean, reduced: boolean) => {
    count = 0
    u.uFlash.value.set(0, 0, 0)
    cloud.visible = t >= 0 && t < SHOW
    if (!cloud.visible) return
    if (u.uMeadow.value) cloud.position.set(u.uHero.value.x, 0, u.uHero.value.z)
    else cloud.position.set(0, 0, 0)
    mat.uniforms.pixels.value = height
    for (const q of plans) {
      const age = t - q.t
      if (age < -0.959 || age > 3.25) continue
      const x = u.uMeadow.value ? 0 : u.uHero.value.x,
        z = u.uMeadow.value ? 0 : u.uHero.value.z
      const distance = Math.hypot(x - q.x, z - q.z)
      const weight = 1 - smooth(59, 87, distance)
      if (weight < 0.02) continue
      if (age < 0) {
        const rgb = color3(q.color)
        for (let j = 0; j < 23; j++) {
          const k = clamp(1 + age - j * 0.021, 0, 1)
          point(q.x, 2.78 + (q.y - 2.78) * k, q.z, rgb, (0.224 - j * 0.0096) * weight)
        }
      } else burst(q, age, low, weight)
    }
    const flash = u.uFlash.value
    flash.multiplyScalar((reduced ? 0.076 : 0.267) * (1 - smooth(30, 32, t)))
    flash.clampScalar(0, reduced ? 0.089 : 0.237)
    geo.setDrawRange(0, count)
    for (const attr of [a, b]) {
      attr.clearUpdateRanges()
      if (count) {
        attr.addUpdateRange(0, count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
}

export function night(scene: T.Scene, u: Uniforms) {
  sky(scene, u)
  const river = stream(scene, u)
  const snow = weather(scene, u),
    show = fireworks(scene, u)
  return (t: number, seconds: number, height: number, low: boolean, reduced: boolean) => {
    river.visible = !u.uMeadow.value
    u.uTime.value = reduced ? 0 : t
    snow(height, reduced, low)
    show(seconds, height, low, reduced)
  }
}
