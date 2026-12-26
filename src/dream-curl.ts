import * as T from 'three'
import type { Game } from './game.ts'
import { dreamNames, type DreamChapter } from './dream-layout.ts'
import { inkFont, uiFont } from './type.ts'

const words = '雪梦星云鲸光夜灯'

// One frozen view, folded down its spine. The destination is revealed by
// turning the illustrated leaf away. Never copy the HUD or read pixels to CPU.
function paper(target: DreamChapter | 0) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 640
  const pen = c.getContext('2d')!
  const gradient = pen.createLinearGradient(0, 0, 1024, 640)
  gradient.addColorStop(0, '#fee6cd')
  gradient.addColorStop(0.45, '#fff1d8')
  gradient.addColorStop(1, '#f3b89f')
  pen.fillStyle = gradient
  pen.fillRect(0, 0, 1024, 640)
  for (const [pad, stroke] of [
    [27, '#b56068'],
    [34, '#efb171'],
  ] as const) {
    pen.strokeStyle = stroke
    pen.lineWidth = 3
    pen.strokeRect(pad, pad, 1024 - pad * 2, 640 - pad * 2)
  }
  pen.fillStyle = '#d05268'
  pen.beginPath()
  pen.moveTo(486, 0)
  pen.lineTo(538, 0)
  pen.lineTo(538, 131)
  pen.lineTo(512, 113)
  pen.lineTo(486, 131)
  pen.fill()
  pen.textAlign = 'center'
  pen.fillStyle = '#95465d'
  pen.font = uiFont(34)
  pen.fillText(target ? ['', '第 一 页', '第 二 页', '第 三 页'][target] : '雪 国 立 体 书', 512, 232)
  pen.font = inkFont(86)
  pen.fillStyle = '#513558'
  pen.fillText(target ? dreamNames[target] : '相册书屋', 512, 350)
  pen.fillStyle = '#91566a'
  pen.font = uiFont(30)
  pen.fillText(
    ['合上书，梦还亮着。', '从前，雪夜有一盏灯。', '小树把星星举到了天上。', '小鲸鱼游进了梦里。'][target],
    512,
    435
  )
  pen.font = inkFont(30)
  for (let i = 0; i < 38; i++) {
    pen.fillStyle = i % 2 ? '#cf8e71' : '#ddb676'
    const a = i * 2.39996
    const x = 512 + Math.cos(a) * (353 + (i % 7) * 11)
    const y = 320 + Math.sin(a) * (209 + (i % 4) * 11)
    if (x > 435 && x < 590 && y < 150) continue
    pen.fillText(i % 3 ? '✦' : words[i % words.length], x, y)
  }
  const texture = new T.CanvasTexture(c)
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  return texture
}

// Small flakes turn into individual pieces of type and settle on the
// printed border. One texture strip and one draw call for the whole flurry.
function flakes(phase: { value: number }, aspect: number) {
  const c = document.createElement('canvas')
  c.width = 96 * words.length
  c.height = 96
  const ctx = c.getContext('2d')!
  ctx.font = inkFont(76)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  for (let i = 0; i < words.length; i++) ctx.fillText(words[i], 48 + 96 * i, 50)
  const map = new T.CanvasTexture(c)
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      transparent: true,
      uniforms: { glyphs: { value: map }, fold: phase, aspect: { value: aspect } },
      vertexShader: `
        uniform float fold,aspect;
        varying vec2 tile,flake;
        varying float blend,alpha;
        void main(){
          float k=float(gl_InstanceID);
          float a=k*2.39996;
          float rnd=fract(k*.414213);
          float t=clamp((fold-.084*rnd)*2.17,0.,1.);
          float r=smoothstep(0.,1.,t);
          vec2 from=vec2(fract(k*.317)*2.-1.,fract(k*.139)*2.-.88);
          vec2 to=vec2(cos(a),sin(a))*vec2(.714+.128*rnd,.664+.13*rnd);
          vec2 centre=mix(from,to,r)+sin(t*3.1415926)*vec2(.186*sin(a+3.*t),-.223);
          blend=smoothstep(.22,.63,t);
          alpha=smoothstep(.0,.21,t)*(1.-smoothstep(.68,1.,t));
          flake=position.xy;
          tile=vec2((mod(k,8.)+uv.x)*.125,uv.y);
          float size=mix(.038,.136,blend)*(.64+.62*rnd);
          gl_Position=vec4(centre+size*flake/vec2(aspect,1.),0.,1.);
        }
      `,
      fragmentShader: `
        uniform sampler2D glyphs;
        varying vec2 tile,flake;
        varying float blend,alpha;
        void main(){
          vec2 d=abs(flake);
          float a=1.-step(.46,max(d.x,d.y)+min(d.x,d.y)*3.);
          a=mix(a,texture2D(glyphs,tile).a,blend);
          gl_FragColor=vec4(mix(vec3(1.),vec3(.87,.33,.24),blend),alpha*a);
        }
      `,
    }),
    54
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 10004
  return mesh
}

export class DreamCurl {
  private readonly view: T.WebGLRenderTarget
  private readonly page: T.CanvasTexture
  private readonly geometry = new T.PlaneGeometry(2, 2, 82, 12)
  private readonly layers: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>[] = []
  private readonly phase = { value: 0 }
  private readonly letters: ReturnType<typeof flakes>
  constructor(g: Game, target: DreamChapter | 0) {
    const renderer = g.renderer
    const size = renderer.getDrawingBufferSize(new T.Vector2())
    const k = Math.min(1, 1024 / Math.max(size.x, size.y))
    this.view = new T.WebGLRenderTarget(
      Math.max(1, Math.round(k * size.x)),
      Math.max(1, Math.round(k * size.y))
    )
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(this.view)
      renderer.render(g.scene, g.camera)
    } finally {
      renderer.setRenderTarget(previous)
    }
    this.page = paper(target)
    this.letters = flakes(this.phase, g.camera.aspect)
    g.scene.add(this.letters)
    for (const oldView of [false, true]) {
      const mat = new T.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: T.DoubleSide,
        uniforms: {
          snapshot: { value: oldView ? this.view.texture : this.page },
          fold: this.phase,
          aspect: { value: oldView ? 1 : Math.min(1.94, Math.max(0.48, g.camera.aspect / 1.6)) },
        },
        defines: oldView ? { OLD_VIEW: 1 } : {},
        vertexShader: `
          uniform float fold,aspect;
          varying vec2 mapUV;
          varying float tone;
          void main(){
            vec2 p=position.xy;
            mapUV=uv;
            #ifdef OLD_VIEW
              float a=smoothstep(.031,.413,fold)*1.5707963;
              float curled=sin(3.1415926*abs(p.x))*sin(a*2.);
              float d=abs(p.x)*sin(a);
              p.x=p.x*cos(a)+sign(p.x)*curled*.091;
              p.y+=d*.096;
              tone=1.-.53*d-.08*curled;
              gl_Position=vec4(p,0.,1.+.31*d);
            #else
              float turn=smoothstep(.64,1.,fold);
              float d=smoothstep(.0,.8,turn-uv.x*.19);
              float curve=sin(d*3.1415926);
              p.x+=2.76*d;
              p.y+=curve*(.23*p.y+.12*uv.x);
              tone=1.-.31*curve;
              mapUV=(uv-.5)*vec2(min(1.,aspect),1./max(1.,aspect))+.5;
              gl_Position=vec4(p,0.,1.-.08*curve);
            #endif
          }
        `,
        fragmentShader: `
          varying vec2 mapUV;
          varying float tone;
          uniform sampler2D snapshot;
          void main(){
            vec3 colour=texture2D(snapshot,mapUV).rgb;
            gl_FragColor=vec4(colour*tone,1.);
          }
        `,
      })
      const mesh = new T.Mesh(this.geometry, mat)
      mesh.renderOrder = oldView ? 10003 : 10002
      mesh.frustumCulled = false
      g.scene.add(mesh)
      this.layers.push(mesh)
    }
  }
  show(t: number) {
    this.phase.value = t
    this.layers[1].visible = t < 0.45
    this.letters.visible = t < 0.56
  }
  dispose() {
    for (const mesh of this.layers) {
      mesh.removeFromParent()
      mesh.material.dispose()
    }
    this.geometry.dispose()
    this.letters.removeFromParent()
    this.letters.material.uniforms.glyphs.value.dispose()
    this.letters.material.dispose()
    this.letters.geometry.dispose()
    this.letters.dispose()
    this.page.dispose()
    this.view.dispose()
  }
}
