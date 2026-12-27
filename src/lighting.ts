import * as T from 'three'
import { clamp, seeded, HOUSE_Z, FLOOR, THIRD, LOFT, TOWER, origins, type LandZone } from './rules.ts'

import { irradiance, grids, type Lamp } from './probes.ts'
import { roofCoordinates, roofWidth, roofDepth, roofHeights } from './shelter.ts'
export type { Lamp } from './probes.ts'
export type Brick = {
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  angle: number
  color: number
  kind: number
}
export type Flare = {
  x: number
  y: number
  z: number
  size: number
  color: number
  alpha: number
  festoon: boolean
}

function volume(data: Uint8Array, zone: LandZone, single = false) {
  const { width, height, depth, density } = grids[zone]
  const scale = single ? density : density / 2
  const t = new T.Data3DTexture(data, width * scale, height * scale, depth * scale)
  t.format = single ? T.RedFormat : T.RGBAFormat
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

// A second, finer occupancy grid gives short-range contact shadows to the
// many thousands of small static blocks without per-light shadow maps.
function occupancy(boxes: Brick[], zone: LandZone) {
  const { width, height, depth, left, back, bottom, density: k } = grids[zone]
  const w = width * k,
    h = height * k,
    d = depth * k
  const grid = new Uint8Array(w * h * d)
  for (const b of boxes) {
    if (b.y + b.h * 0.5 < bottom + 0.05 || b.w * b.h * b.d < 0.00045 || (b.kind >= 7 && b.kind <= 9)) continue
    const c = Math.cos(b.angle),
      s = Math.sin(b.angle)
    const dx = b.w * 0.5 * k,
      dz = b.d * 0.5 * k
    const ex = Math.abs(dx * c) + Math.abs(dz * s),
      ez = Math.abs(dz * c) + Math.abs(dx * s)
    const cx = (b.x - left) * k - 0.5,
      cz = (b.z - back) * k - 0.5
    const lo = Math.max(0, Math.ceil((b.y - bottom - b.h * 0.5) * k - 0.5)),
      hi = Math.min(h, (b.y - bottom + b.h * 0.5) * k - 0.5)
    for (let z = Math.max(0, Math.ceil(cz - ez)); z < Math.min(d, cz + ez); z++) {
      for (let x = Math.max(0, Math.ceil(cx - ex)); x < Math.min(w, cx + ex); x++) {
        if (Math.abs((x - cx) * c - (z - cz) * s) > dx || Math.abs((x - cx) * s + (z - cz) * c) > dz) continue
        for (let y = lo; y < hi; y++) grid[x + w * (y + h * z)] = 255
      }
    }
  }
  return grid
}

function noise() {
  const data = new Uint8Array(128 * 128 * 4)
  const rnd = seeded(186)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rnd() * 255
    data[i + 1] = rnd() * 255
    data[i + 2] = rnd() * 255
    data[i + 3] = 255
  }
  const t = new T.DataTexture(data, 128, 128)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.NearestFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

// A compact ground-contact layer. A partly lifted object casts a wider and
// softer footprint. The same layer covers the elevated cottage floor.
function footprints(boxes: Brick[], zone: LandZone) {
  const { width, depth, left: originX, back: originZ } = grids[zone]
  const cottage = zone === 'garden'
  const scale = 16,
    w = width * scale,
    h = depth * scale,
    pixels = new Uint8Array(w * h * grids[zone].floors)
  function draw(
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    angle: number,
    strength = 0.367,
    layer = 0
  ) {
    if (y < -0.14 || y > 1.48) return
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const blur = 0.17 + Math.max(0, y) * 0.61
    const rad = Math.hypot(width, depth) * 0.5 + blur
    const left = Math.max(0, Math.floor((x - originX - rad) * scale)),
      right = Math.min(w, (x - originX + rad) * scale)
    const back = Math.max(0, Math.floor((z - originZ - rad) * scale)),
      front = Math.min(h, (z - originZ + rad) * scale)
    const value = (255 * strength) / (1 + Math.max(0, y) * 1.93)
    for (let j = back; j < front; j++) {
      const dz = (j + 0.5) / scale + originZ - z
      for (let i = left; i < right; i++) {
        const dx = (i + 0.5) / scale + originX - x
        const a = Math.max(0, Math.abs(dx * c - dz * s) - width * 0.49),
          b = Math.max(0, Math.abs(dx * s + dz * c) - depth * 0.49)
        const f = 1 - (a * a + b * b) / (blur * blur)
        if (f > 0)
          pixels[i + j * w + layer * w * h] = Math.max(pixels[i + j * w + layer * w * h], value * f * f)
      }
    }
  }
  for (const b of boxes) {
    const house = cottage && Math.abs(b.x) < 7.8 && b.z < HOUSE_Z + 1.7 && b.z > HOUSE_Z - 12.96
    const upstairs = house && b.y >= FLOOR + THIRD
    const floor = house ? FLOOR + (upstairs ? THIRD : 0) : 0
    if (b.y + b.h * 0.5 - floor < 0.164 || b.w * b.d < 0.014 || b.w * b.d > 24) continue
    draw(b.x, b.y - b.h * 0.5 - floor, b.z, b.w, b.d, b.angle, undefined, upstairs ? 1 : 0)
  }
  if (cottage) {
    draw(-1.204, 0.075, HOUSE_Z - 4.493, 0.577, 0.453, 0.06, 0.487)
    draw(-7.832, 0.185, 1.674, 0.64, 0.4, 0, 0.61)
    draw(12.172, 0.185, -10.576, 0.64, 0.4, 0, 0.61)
  }
  return pixels
}
export function shadows(boxes: Brick[], zone: LandZone) {
  return { occupancy: occupancy(boxes, zone), contact: footprints(boxes, zone) }
}
export function bake(boxes: Brick[], lights: Lamp[], zone: LandZone) {
  return { light: irradiance(lights, zone), ...shadows(boxes, zone) }
}
export type Baked = ReturnType<typeof bake>
let cover: T.DataTexture | undefined
function roofTexture() {
  if (!cover) {
    cover = new T.DataTexture(roofHeights(), roofWidth, roofDepth, T.RedFormat)
    cover.minFilter = cover.magFilter = T.LinearFilter
    cover.needsUpdate = true
  }
  return cover
}
// A WebGL 2 device can have a 2048px 2D limit even with sufficient 3D texture
// space. Keep the packed array intact and halve each floor independently.
function contactTexture(pixels: Uint8Array, zone: LandZone, textureLimit: number) {
  const { width, depth, floors } = grids[zone]
  let w = width * 16,
    h = depth * 16
  const limit = Math.max(floors, textureLimit)
  while (w > limit || h * floors > limit) {
    const cols = Math.ceil(w / 2),
      rows = Math.ceil(h / 2)
    const reduced = new Uint8Array(cols * rows * floors)
    let out = 0
    for (let floor = 0; floor < floors; floor++) {
      for (let y = 0; y < h; y += 2) {
        const a = (floor * h + y) * w,
          b = y + 1 < h ? a + w : a
        for (let x = 0; x < w; x += 2) {
          const r = Math.min(x + 1, w - 1)
          reduced[out++] = (pixels[a + x] + pixels[a + r] + pixels[b + x] + pixels[b + r] + 2) >> 2
        }
      }
    }
    pixels = reduced
    w = cols
    h = rows
  }
  const contact = new T.DataTexture(pixels, w, h * floors, T.RedFormat)
  contact.minFilter = contact.magFilter = T.LinearFilter
  contact.needsUpdate = true
  return contact
}
export function lightUniforms(data: Baked, zone: LandZone, compact = false, textureLimit = Infinity) {
  const { width, height, depth, left, back, bottom } = grids[zone]
  const contact = contactTexture(data.contact, zone, textureLimit)
  const compactAO = compact ? new Uint8Array(1) : null
  const ao = compactAO ? new T.Data3DTexture(compactAO, 1, 1, 1) : volume(data.occupancy, zone, true)
  ao.format = T.RedFormat
  ao.needsUpdate = true
  return {
    uLight: { value: volume(data.light, zone) },
    uRoof: { value: roofTexture() },
    uOcclusion: { value: ao },
    uNoise: { value: noise() },
    uFlash: { value: new T.Vector3() },
    uTime: { value: 0 },
    uDim: { value: 0 },
    uHero: { value: new T.Vector3() },
    uHeroSize: { value: new T.Vector2(1, 1) },
    uQuality: { value: 1 },
    uWand: { value: new T.Vector4(0, 0, 0, 0) },
    uLantern: { value: new T.Vector4() },
    uCamp: { value: new T.Vector3(4.166, 0, 10.44) },
    uShift: { value: new T.Vector2() },
    uReach: { value: 40 },
    uMeadow: { value: 0 },
    uSea: { value: 0 },
    uAurora: { value: 0 },
    uGridStart: { value: new T.Vector3(left, bottom, back) },
    uGridSize: { value: new T.Vector3(width, height, depth) },
    uOrigin: { value: new T.Vector3(0, 0, 1) },
    uDay: { value: 0 },
    uDusk: { value: 0 },
    uHour: { value: 0 },
    uCottage: { value: Number(zone === 'garden') },
    uContact: { value: contact },
    uDepth: { value: null as T.DepthTexture | null },
    uShadowMatrix: { value: new T.Matrix4() },
    uSun: { value: new T.Vector3(-0.5, 1, -0.5).normalize() },
  }
}
export type Uniforms = ReturnType<typeof lightUniforms>
export const color3 = (n: number) => [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
export function tint(n: number, f: number) {
  return (
    (clamp(Math.round((n >> 16) * f), 0, 255) << 16) |
    (clamp(Math.round(((n >> 8) & 255) * f), 0, 255) << 8) |
    clamp(Math.round((n & 255) * f), 0, 255)
  )
}

export const fogGLSL = `
  uniform float uSea;
  vec3 mist(vec3 c,float dist){
    if(uSea>0.){
      // Shape the light on the seabed with slow interference fringes.
      // All actors and static blocks use the same world-space phase.
      vec3 tide=mix(vec3(.025,.275,.419),vec3(.044,.501,.648),uDay)+uFlash*.073;
      float ripples=sin(vP.x*1.64+vP.z*.99+sin(vP.z*2.+uTime*.73)+uTime*.62)
                   +sin(vP.z*1.74-vP.x*.58+vP.y*.87-uTime*.58);
      float light=smoothstep(1.39,1.97,ripples)*.129*(1.-smoothstep(10.,26.,dist));
      vec3 close=c*vec3(.958,1.078,1.114)+vec3(.016,.048,.073)+light*vec3(.47,1.,.93);
      float fog=smoothstep(2.,41.,dist)*.94+.055*smoothstep(11.,36.,dist);
      return mix(c,mix(close,tide,fog),uSea);
    }
    return mix(c,mix(vec3(.123,.218,.492),vec3(.674,.814,.96),uDay)+uFlash*.18+uDusk*vec3(.225,.026,.007), smoothstep(14.,76.,dist)*.952);
  }
`

export function blockMaterial(uniforms: Uniforms, actor = false) {
  return new T.ShaderMaterial({
    uniforms,
    defines: actor ? { ACTOR: 1 } : {},
    vertexShader: `
      attribute vec4 offset,extent,paint;
      varying vec3 vP,vN;
      varying vec4 vPaint;
      varying vec2 vUV,vSpan;
      #ifdef MOVING
        varying vec3 vSurface;
      #endif
      void main(){
        mat3 rot=mat3(offset.w,0.,-extent.w, 0.,1.,0., extent.w,0.,offset.w);
        vec4 vertex=vec4(rot*(position*extent.xyz)+offset.xyz,1.);
        vPaint=paint;
        #ifdef MOVING
          // Shrink each droplet about its centre before it reaches the lens.
          if(paint.w==14.){
            float d=distance(cameraPosition,(modelMatrix*vec4(offset.xyz,1.)).xyz);
            vertex.xyz=mix(offset.xyz,vertex.xyz,smoothstep(.85,2.,d));
            vPaint.w=8.;
          }
          // Tie grain to the moving cabin, never to the world it travels through.
          vec3 axis=abs(rot*normal);
          vSurface=axis.y>.55?vertex.xzy:axis.x>.6?vertex.zyx:vertex.xyz;
        #endif
        vP=(modelMatrix*vertex).xyz;
        vN=normalize(mat3(modelMatrix)*(rot*normal));
        vSpan=abs(normal.x)>.5?extent.zy:(abs(normal.y)>.5?extent.xz:extent.xy);
        vUV=uv*vSpan;
        gl_Position=projectionMatrix*(modelViewMatrix*vertex);
      }`,
    fragmentShader: `
      uniform sampler3D uLight,uOcclusion;
      uniform sampler2D uRoof;
      uniform highp sampler2DShadow uDepth;
      uniform mat4 uShadowMatrix;
      uniform vec3 uSun;
      uniform sampler2D uNoise,uContact;
      uniform float uDay,uDusk,uHour,uCottage,uMeadow;
      uniform vec3 uOrigin,uGridStart,uGridSize;
      uniform float uTime,uDim,uQuality;
      uniform vec3 uFlash,uHero,uCamp;
      uniform vec2 uHeroSize;
      #ifdef AVATAR
        uniform sampler2D uTextile;
      #endif
      uniform vec4 uWand,uLantern;
      varying vec3 vP,vN;
      varying vec4 vPaint;
      varying vec2 vUV,vSpan;
      #ifdef MOVING
        varying vec3 vSurface;
      #endif
      ${fogGLSL}
      float sunShadow(vec3 p,vec3 n,float solar,float dist){
        if(uMeadow>.5 || uQuality<.5 || solar<.035 || dist>39.)return 0.;
        vec3 t=abs(n.y)>.91?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),n));
        vec3 c=(uShadowMatrix*vec4(p+n*.034+uSun*.019,1.)).xyz;
        float border=max(abs(c.x-.5),abs(c.y-.5));
        if(border>.48) return 0.;
        // Offsets projected along the receiving surface also correct the
        // sampled depth on tilted walls, keeping the penumbra free of stripes.
        vec3 a=mat3(uShadowMatrix)*t*.057;
        vec3 b=mat3(uShadowMatrix)*cross(t,n)*.057;
        float lit=texture(uDepth,c)*.20;
        lit+=(texture(uDepth,c+a)+texture(uDepth,c-a)+texture(uDepth,c+b)+texture(uDepth,c-b))*.136;
        lit+=(texture(uDepth,c+(a+b)*1.28)+texture(uDepth,c+(a-b)*1.28)
             +texture(uDepth,c-(a+b)*1.28)+texture(uDepth,c-(a-b)*1.28))*.064;
        return (1.-lit)*(1.-smoothstep(.37,.48,border))*(1.-smoothstep(23.,39.,dist))*smoothstep(.035,.4,solar);
      }
      void main(){
        vec3 n=vN,p=vP;
        float dist=length(cameraPosition-p);
        vec3 base=vPaint.rgb;
        int kind=int(vPaint.a+.1);
        #ifdef AVATAR
          if(kind>=16){
            vec2 local=vUV/max(vSpan,vec2(.0001));
            // Each tile is 16px square. The fourth mip has one texel per
            // material. Smaller levels would leak colour from adjacent clothes.
            vec2 footprint=fwidth(local)*16.;
            float lod=log2(clamp(max(footprint.x,footprint.y),1.,16.));
            vec2 st=clamp(local,.0001,.9999);
            st.y=(st.y+float(kind-16))*16./float(textureSize(uTextile,0).y);
            base=textureLod(uTextile,st,lod).rgb;
            kind=3;
          }
        #endif
        if(kind==13){
          // In the vertical ribbons the flecks stretch with the current.
          // The horizontal steps carry a slower, bright band of white water.
          vec2 tile=vec2(p.x*8.,(p.y-p.z*.42)*4.+uTime*6.);
          float streak=texture2D(uNoise,floor(tile)/128.).r;
          float ripple=texture2D(uNoise,floor(tile*vec2(1.,.56))/128.).b;
          float tip=smoothstep(.62,.98,.32*ripple+.68*streak);
          float foam=clamp(tip*.57+.26*max(0.,n.y)+.44*(1.-smoothstep(.02,.48,p.y)),0.,.93);
          vec3 water=mix(base*(.71+.185*ripple),vec3(.854,.969,1.),foam);
          gl_FragColor=vec4(mist(water*(.684+.308*uDay)+uFlash*.236,dist),1.);
          return;
        }
        if(kind==7 || kind==8 || kind==9){
          float glow=kind==9 ? .93-uDim*.35 : .966;
          #ifdef ACTOR
            vec2 lamp=vUV;
          #elif defined(MOVING)
            vec2 lamp=vSurface.xy;
          #else
            vec2 lamp=p.xy;
          #endif
          if(kind==8) glow*=.945+sin(lamp.x*13.+lamp.y*23.)*.033;
          gl_FragColor=vec4(mist(base*glow,dist),1.);
          return;
        }
        vec2 coord=abs(n.y)>.55?p.xz:vec2(abs(n.x)>.6?p.z:p.x,p.y);
        #ifdef MOVING
          coord=vSurface.xy;
        #endif
        vec2 uv=coord*17.;
        #ifdef ACTOR
          uv=vUV*27.;
        #endif
        bool wood=kind==1 || kind==2;
        if(wood) uv*=kind==1?vec2(.26,1.45):vec2(1.45,.26);
        vec3 pix=texture2D(uNoise,uv/128.).rgb-.5;
        float grain=pix.r*.10+pix.g*.045;
        if(wood){
          grain+=texture2D(uNoise,uv*vec2(.0035,.006)).g*.135-.068;
          grain*=1.25;
        }
        if(kind==3) grain*=.35;
        if(kind==4 || kind==5 || kind==12){
          float checkSize=kind==4?.18:kind==5?.125:.054;
          vec2 tiles=vUV/checkSize;
          vec2 width=max(fwidth(tiles)*.5,vec2(.0001));
          vec2 stripe=abs(mod(tiles+.5,2.)-1.)-.5;
          vec2 fabric=mix(smoothstep(-width,width,stripe),vec2(.5),smoothstep(vec2(.4),vec2(1.),width));
          float gingham=fabric.x+fabric.y;
          base=mix(base,vec3(1.,.955,.87),gingham*.37);
          grain*=.6;
        }
        if(kind==6) grain*=.48;
        if(kind==10) grain*=1.9;
        // Tiny pixel bevels on the light-facing edges of cut stone and timber.
        vec2 edge=min(vUV,vSpan-vUV);
        float rim=1.-smoothstep(.0,min(.019,min(vSpan.x,vSpan.y)*.18),min(edge.x,edge.y));
        float edgeLight=.5+n.y*.3+n.z*.18-n.x*.2;
        float bevel=kind==6?.018:.07;
        base=base*(1.+grain)+rim*edgeLight*bevel*(1.-smoothstep(11.,37.,dist));
        vec3 local=p;
        local.xz=(p.xz-uOrigin.xy)*uOrigin.z;
        vec3 grid=(local-uGridStart)/uGridSize;
        vec3 localNormal=n*vec3(uOrigin.z,1.,uOrigin.z);
        vec3 dir=localNormal/uGridSize;
        vec4 lamp=texture(uLight,grid+dir*.09);
        bool outside=uMeadow>.5||any(lessThan(grid,vec3(0.,-.025,0.))) || any(greaterThan(grid,vec3(1.)));
        if(outside) lamp.a=0.;
        float warmth=lamp.a*4.*(.65+.48*dot(localNormal,lamp.rgb*2.-1.));
        // A grazing light brings out the bronze bell above the street lanterns.
        if (uMeadow<.5 && abs(uOrigin.y-${origins.town.z.toFixed(2)})<.1 && p.y>7.9){
          vec3 source=vec3(1.98*sign(local.x+.00001),11.74,${(TOWER.z + 1.19).toFixed(2)})-local;
          float reach=max(0.,1.-length(source)/6.7);
          warmth+=smoothstep(7.9,9.8,p.y)*reach*reach*(2.27+.36*dot(localNormal,source));
        }
        if(uLantern.w>.001){
          vec3 d=uLantern.xyz-p;
          float nearLamp=max(0.,1.-length(d)*.263);
          warmth+=uLantern.w*nearLamp*nearLamp*(1.+dot(n,d)*.25);
        }
        if(uWand.w>.001){
          vec3 d=uWand.xyz-p;
          warmth+=uWand.w*max(0.,1.-length(d)*.49)*(1.+dot(n,d)*.409);
        }
        if(uMeadow>.5){
          vec3 hearth=vec3(uCamp.x,1.,uCamp.z)-p;
          float flicker=max(0.,1.-length(hearth)/6.3);
          warmth+=uCamp.y*flicker*flicker*3.*max(.1,.79+.32*dot(hearth,n));
        }
        float ao=1.;
        if(!outside && uQuality>.1){
          float close=texture(uOcclusion,grid+dir*.105).r;
          float farAO=texture(uOcclusion,grid+dir*.195+vec3(.001,.006,.001)).r;
          ao=1.-.25*close-.10*farAO;
        }
        float houseZ=${HOUSE_Z.toFixed(2)}-p.z;
float room=(1.-uMeadow)*uCottage*(1.-smoothstep(7.42,7.82,abs(p.x)))*smoothstep(-.2,.35,houseZ)*(1.-smoothstep(12.53,13.,houseZ))*(1.-smoothstep(${(9.11 + THIRD - LOFT).toFixed(2)},${(10.37 + THIRD - LOFT).toFixed(2)},p.y));
        float cover = texture2D(uRoof,${roofCoordinates}).r*31.875;
        room=max(room,(1.-uMeadow)*mix(smoothstep(.12,1.,cover-p.y),1.,1.-smoothstep(-.51,-.12,p.y)));
        vec3 moon=normalize(vec3(-.47,.89,-.27));
        float sun=dot(n,moon);
        vec3 ambient=vec3(.294,.333,.551)+vec3(.148,.181,.214)*sun;
        float solar=dot(n,uSun);
        float shade=sunShadow(p,n,solar,dist);
        ambient=mix(ambient,vec3(.704,.723,.811)+solar*vec3(.227,.184,.104),uDay);
        ambient+=vec3(.192,.069,.031)*uDusk*(.69+.31*solar);
        ambient-=mix(vec3(.069,.093,.105),vec3(.221,.181,.114),uDay)*shade;
        ambient=mix(ambient,vec3(.638,.566,.572)+vec3(.118,.128,.111)*sun+uDay*.139,room);
        float bounce=(1.-exp(-warmth*.97))*(1.-uDay*(.79-room*.42));
        vec3 gold=vec3(.692,.395,.105);
        vec3 lit=ambient+gold*bounce*(kind==6?.544:1.)*(1.-room*.194);
        lit+=uFlash*(.55+.36*n.y-.22*n.z)*mix(1.,.68,room);
        vec3 col=base*lit;
        col+=vec3(.016,.017,.043)+vec3(.064,.022,.001)*bounce;
        col = min(col,vec3(.714))+vec3(.241)*(1.-exp(-max(col-.714,vec3(0.))*4.146));
        col.b-=min(col.b*.21,.156)*bounce;
        #ifdef ACTOR
          col=base*(mix(ambient,vec3(.993,.902,.908),.55)+vec3(.212,.113,.054)*bounce+uFlash*.30);
          col=min(vec3(.823),col)+.154*(1.-exp(-6.48*max(col-.823,vec3(0.))));
          float silhouette=1.-abs(dot(n,normalize(cameraPosition-p)));
          col+=pow(silhouette,3.)*vec3(.16,.102,.094);
        #else
          if(n.y>.7 && !outside){
            float floorHeight=uCottage*step(houseZ,12.96)*step(-1.72,houseZ)*step(abs(p.x),7.8)*1.12;
            float layer=uCottage*step(${(FLOOR + THIRD - 0.2).toFixed(2)},p.y);
            floorHeight+=layer*${THIRD.toFixed(2)};
            // Keep linear filtering inside the selected floor at the atlas seam.
            float margin=.5*(1.+uCottage)/float(textureSize(uContact,0).y);
            vec2 footprint=vec2(grid.x,(clamp(grid.z,margin,1.-margin)+layer)/(1.+uCottage));
            ao*=1.-texture2D(uContact,footprint).r*(1.-smoothstep(.08,.21,abs(p.y-floorHeight)));
          }
          vec3 diff=p-uHero;
          if(diff.y<.18 && diff.y> -1.1 && n.y>.9 && dot(diff.xz,diff.xz)<38.){
            float shadow=dot(diff.xz,diff.xz*vec2(.95,1.55))/(uHeroSize.x*uHeroSize.x);
            ao*=1.-.424*exp(-shadow*5.1)*(1.-smoothstep(.05,.57,abs(diff.y)));
            vec2 penumbra=-uSun.xz/max(.33,uSun.y);
            float along=clamp(dot(diff.xz,penumbra)/max(.001,dot(penumbra,penumbra))+diff.y,.18,1.66*uHeroSize.y);
            vec2 delta=diff.xz-penumbra*(along-diff.y);
            float falloff=1.-smoothstep(.096,.46+along*.044,length(delta)/uHeroSize.x);
            ao*=1.-falloff*(1.-room)*(1.-shade)*(.084+.137*uDay);
          }
        #endif
        col*=mix(ao,1.,room*.32);
        gl_FragColor=vec4(mist(col,dist),1.);
      }`,
  })
}

export function halos(flare: Flare[], u: Uniforms) {
  const pos: number[] = [],
    colors: number[] = [],
    scale: number[] = []
  for (const f of flare) {
    pos.push(f.x, f.y, f.z)
    colors.push(...color3(f.color), f.alpha)
    scale.push(f.size, Number(f.festoon))
  }
  const geo = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(1, 1)
  geo.index = quad.index
  geo.setAttribute('position', quad.attributes.position)
  geo.setAttribute('anchor', new T.InstancedBufferAttribute(new Float32Array(pos), 3))
  geo.setAttribute('shade', new T.InstancedBufferAttribute(new Float32Array(colors), 4))
  geo.setAttribute('scaleDim', new T.InstancedBufferAttribute(new Float32Array(scale), 2))
  geo.instanceCount = flare.length
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: u,
    vertexShader: `
      attribute vec3 anchor;attribute vec4 shade;attribute vec2 scaleDim;
      varying vec4 ink; varying vec2 q;uniform float uDim,uDay,uMeadow;
      uniform vec3 uCamp;
      void main(){
        vec4 p=modelViewMatrix*vec4(anchor,1.);
        p.xyz-=normalize(p.xyz)*scaleDim.x*.165;
        p.xy+=position.xy*scaleDim.x;
        ink=shade;
        ink.a*=(1.-scaleDim.y*uDim*.65)*(1.-uDay*.67);
        if(uMeadow>.5&&scaleDim.x>5.)ink.a*=uCamp.y;
        ink.a*=smoothstep(.1,.9,-p.z)*(1.-smoothstep(27.,65.,-p.z));
        q=position.xy*2.;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `varying vec4 ink;varying vec2 q;
      void main(){
        float r=dot(q,q);
        float a=.399*exp(-r*6.)+.208*exp(-r*31.);
        gl_FragColor=vec4(ink.rgb,a*ink.a);
      }`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  return mesh
}
