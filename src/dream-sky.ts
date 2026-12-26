import * as T from 'three'
import type { Motion } from './district.ts'
import { bubbleCount, bubbleStep, dreamChapter, dreamX, dreamZ } from './dream-layout.ts'
import { stageFor } from './dream-stage.ts'
import { dreamRides } from './dream-routes.ts'

// Draw after the shared sky, before transparent stars and festival effects.
// Rays are camera-relative so both the avatar and a tripod see a deep horizon.
export function dreamSky(m: Motion) {
  const uniforms = {
    leaf: { value: 1 },
    clock: { value: 0 },
    noon: { value: 0 },
    glow: { value: 0 },
  }
  const backdrop = new T.Mesh(
    new T.SphereGeometry(114, 24, 14),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `
        varying vec3 ray;
        void main(){
          ray=position;
          gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
        }
      `,
      fragmentShader: `
        varying vec3 ray;
        uniform float leaf,clock,noon,glow;
        float hash(vec3 c) {
          c=fract(c*.1031);
          c+=dot(c,c.yzx+33.33);
          return fract((c.x+c.y)*c.z);
        }
        void main(){
          vec3 n=normalize(ray);
          float height=smoothstep(-.16,.94,n.y);
          float light=pow(max(0.,1.-abs(n.y)),4.);
          vec3 col;
          if(leaf<1.5){
            col=mix(vec3(.33,.29,.60),vec3(.09,.06,.25),height);
            col+=vec3(.34,.13,.052)*light;
          }else if(leaf<2.5){
            col=mix(vec3(.952,.64,.707),vec3(.186,.236,.604),height);
            col=mix(col,vec3(.415,.275,.695),smoothstep(-.12,.9,-n.y));
            float phi=dot(n.xz,vec2(7.4,4.3));
            float rayHeight=.33+.078*sin(phi+clock*.14)+.027*cos(3.*phi-clock*.2);
            float band=exp(-8.*abs(n.y-rayHeight));
            float veil=.62+.24*sin(phi*3.6+clock*.16)+.073*sin(phi*24.+clock*.47);
            col+=vec3(.051,.39,.296)*band*veil*(1.+.46*glow);
            col+=vec3(.14,.053,.247)*exp(-16.*abs(n.y-rayHeight-.13));
          }else{
            col=mix(vec3(.035,.033,.15),vec3(.021,.311,.504),height);
            col+=vec3(.14,.118,.273)*light;
            // Caustics projected on the inverted surface of the ocean.
            if(n.y>.01){
              vec2 p=n.xz/max(n.y,.07)*5.;
              p=floor(p*17.)/17.;
              p+=.34*sin(p.yx*3.+clock*.3)+.22*cos(p*.71-clock*.25);
              float scale=abs(sin(p.x*2.+clock*.33)+sin(p.y*2.+clock*.41));
              col+=vec3(.155,.57,.54)*(.31+.45*exp(-16.*scale))*smoothstep(.08,.69,n.y);
            }
          }
          vec3 f=n*87.;
          float seed=hash(floor(f));
          if(seed>.972){
            vec3 p=abs(fract(f)-.5);
            float sparkle=(1.-smoothstep(.08,.35,length(p)))*(.68+.32*sin(clock*1.93+seed*373.));
            col+=vec3(.74,.83,1.)*sparkle;
          }
          gl_FragColor=vec4(col+vec3(.088,.125,.107)*noon,1.);
        }
      `,
    })
  )
  backdrop.frustumCulled = false
  backdrop.renderOrder = 2.5
  m.scene.add(backdrop)

  const surface = new T.Mesh(
    new T.PlaneGeometry(66, 60),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
      fragmentShader: `
      varying vec2 p;
      uniform float leaf,clock,glow,noon;
      void main(){
        vec2 q=floor(p*13.)/13.;
        float d=length(p);
        float wave=sin(q.x*.27+sin(q.y*.21)+clock*.12)+cos(q.y*.63+q.x*.13-clock*.23);
        float sparks=fract(52.982*fract(dot(floor(p*8.),vec2(.06711,.00584))));
        vec3 col;
        if(leaf<2.5){
          float cloud=.55+.21*wave+.049*sin(2.3*q.y);
          col=mix(vec3(.35,.42,.714),vec3(.951,.77,.837),cloud);
          col+=vec3(.11,.17,.13)*step(.77,cloud);
          col+=vec3(.04,.146,.114)*glow;
        }else{
          col=mix(vec3(.035,.043,.168),vec3(.133,.116,.332),.5+.21*wave);
          float line=fract((d+.45*wave)*.53-clock*.056);
          col+=vec3(.042,.153,.219)*(1.-smoothstep(.018,.059,line))*smoothstep(3.,11.,d);
          col+=vec3(.565,.797,1.)*step(.994,sparks)*(.6+.4*cos(clock+p.x));
        }
        float rim=smoothstep(22.,28.,abs(p.x))+smoothstep(22.,26.,abs(p.y));
        col+=vec3(.13,.285,.355)*min(1.,rim);
        gl_FragColor=vec4(col+vec3(.03,.05,.069)*noon,1.);
      }
    `,
    })
  )
  surface.rotation.x = -Math.PI / 2
  surface.position.set(dreamX, -0.014, dreamZ[2])
  surface.userData.pageZ = 0
  m.scene.add(surface)
  const stage = stageFor(m)
  m.updates.push((s) => {
    const chapter = dreamChapter(s.z)
    uniforms.leaf.value = chapter
    uniforms.clock.value = s.slow ? 0 : s.t % 86400
    uniforms.noon.value = s.day
    uniforms.glow.value = Number(stage.star)
    surface.visible = chapter !== 1
    surface.position.z = dreamZ[chapter]
  })
}

// The small soap bubbles share one instanced draw. Their flat golden rims
// are the actual landing surfaces. The last instance carries the rider.
export function dreamBubbles(m: Motion) {
  const bubbles = new T.InstancedMesh(
    new T.SphereGeometry(1, 18, 12),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec3 n,ray;
        void main(){
          vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
          n=normalMatrix*normal;
          ray=-p.xyz;
          gl_Position=projectionMatrix*p;
        }
      `,
      fragmentShader: `
        varying vec3 n,ray;
        void main(){
          vec3 v=normalize(n);
          float rim=pow(1.-max(0.,dot(v,normalize(ray))),2.);
          float glint=smoothstep(.97,.986,dot(v,normalize(vec3(-.61,.73,.74))));
          vec3 tint=mix(vec3(.36,.87,.98),vec3(1.,.66,.86),.5+.45*sin(3.3*v.y));
          gl_FragColor=vec4(tint+.35*glint,.074+.688*rim+.795*glint);
        }
      `,
    }),
    bubbleCount + 1
  )
  const matrix = new T.Matrix4()
  for (let i = 0; i < bubbleCount; i++) {
    const p = bubbleStep(i)
    matrix.makeScale(0.856, 0.721, 0.856).setPosition(dreamX + p.x, p.y - 0.484, dreamZ[3] + p.z)
    bubbles.setMatrixAt(i, matrix)
  }
  const stage = stageFor(m)
  bubbles.frustumCulled = false
  m.updates.push((s) => {
    bubbles.visible = dreamChapter(s.z) === 3
    if (!bubbles.visible) return
    const pose = dreamRides.dreamBubble.at(stage.ride === 'dreamBubble' ? stage.phase : 0)
    matrix.makeScale(1.44, 1.49, 1.44).setPosition(dreamX + pose.x, pose.y + 1.02, dreamZ[3] + pose.z)
    bubbles.setMatrixAt(bubbleCount, matrix)
    bubbles.instanceMatrix.needsUpdate = true
  })
  m.scene.add(bubbles)
}
