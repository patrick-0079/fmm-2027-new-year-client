import { tentOffset } from './camp.ts'
import * as T from 'three'
import type { Uniforms } from './lighting.ts'

// The sky and ground converge to this colour before the outermost resident
// chunks. Mist hides streaming at the horizon, not geometry directly ahead.
export const horizon = `
vec3 horizonColor(float daylight,float dusk){
  return mix(vec3(.265,.32,.532),vec3(.707,.811,.865),daylight)+dusk*vec3(.168,.069,.096);
}
`
const mist = `
uniform float uDay,uDusk,uReach,uTime;
uniform vec3 uFlash,uHero,uSun,uCamp;
uniform vec2 uShift;
uniform vec4 uWand,uLantern;
vec3 firelight(vec3 p){
  vec3 d=p-vec3(uCamp.x,1.,uCamp.z);
  float glow=pow(max(0.,1.-length(d)/6.31),2.)*uCamp.y;
  float wand=max(0.,1.-distance(p,uWand.xyz)*.45)*uWand.w;
  float lamp=uLantern.w*max(0.,1.-distance(p,uLantern.xyz)*.261);
  return (glow*vec3(1.16,.587,.104)+(wand*wand+lamp*lamp*.664)*vec3(.42,.25,.068))*(1.-.665*uDay);
}
uniform sampler2D uNoise;
${horizon}
vec3 fieldMist(vec3 c,vec3 p){
  float d=distance(p.xz,cameraPosition.xz);
  float band=.187*exp(-max(0.,p.y)*.67)*smoothstep(5.,26.,d);
  float fog=smoothstep(.145,1.,d/uReach);
  return mix(c,horizonColor(uDay,uDusk)+uFlash*.09,min(1.,fog+band*(1.-fog)));
}
`
const wind = `
uniform float uTime;
uniform vec3 uHero;
uniform vec2 uShift;
vec2 breeze(vec3 foot,float h){
  // Integer cycles in a 2048 m period keep blades in phase across a rebase.
  vec2 w=(foot.xz+mod(uShift,2048.))*(6.2831853/2048.);
  float gust=sin(dot(w,vec2(127.,59.))-uTime*.98)*.078;
  gust+=sin(dot(w,vec2(290.,-121.))-uTime*1.36)*.058;
  vec2 away=foot.xz-uHero.xz;
  vec2 bend=away*(1.-smoothstep(.05,.987,length(away)))*.646*step(-4.,uHero.y);
  return (bend+vec2(gust+.074,gust*.51))*h*h;
}
`

export function grassMaterial(u: Uniforms) {
  return new T.ShaderMaterial({
    uniforms: u,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 root;
      attribute vec4 blade;
      varying vec4 vShade;
      varying vec3 vPoint;
      varying vec2 vUv;
      ${wind}
      void main(){
        vec3 foot=(modelMatrix*vec4(root.xyz,1.)).xyz;
        float yaw=blade.w+position.z;
        vec3 p=foot;
        p.xz+=vec2(cos(yaw),sin(yaw))*position.x*root.w*.915;
        p.y+=position.y*root.w;
        p.xz+=breeze(foot,position.y)*.89*root.w;
        vShade=vec4(blade.rgb,fract(blade.w*.89465));
        vUv=position.xy+vec2(.5,0.);
        vPoint=p;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec4 vShade;
      varying vec3 vPoint;
      varying vec2 vUv;
      ${mist}
      void main(){
        vec2 tile=floor(vUv*vec2(9.,13.));
        float grow=fract((tile.x+vShade.w)*(.811+vShade.w)*7.78);
        float height=3.+floor(10.*grow)-abs(4.-tile.x)*.772;
        if(tile.y>height || grow<.207)discard;
        float sparkle=step(height-.86,tile.y)*step(.766,fract(grow*74.66));
        vec3 leaf=mix(vShade.rgb,vec3(.827,.892,1.),sparkle*.76);
        vec3 moon=vec3(.353,.499,.764);
        vec3 day=vec3(.838,.875,.833);
        float shade=smoothstep(.13,.88,distance(uHero.xz,vPoint.xz)+max(0.,-4.-uHero.y));
        vec3 light=mix(moon,day,uDay)+uDusk*vec3(.14,.058,.049)+uFlash*.19;
        vec3 color=leaf*(light+firelight(vPoint))*(.681+.38*vUv.y+.122*grow)*(.74+.26*shade);
        gl_FragColor=vec4(fieldMist(color,vPoint),1.);
      }`,
  })
}

export function fieldMaterial(u: Uniforms) {
  return new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `
      attribute vec4 offset,extent,paint;
      varying vec3 vPoint,vNormal;
      varying vec4 vColor;
      ${wind}
      void main(){
        mat3 rot=mat3(offset.w,0.,-extent.w, 0.,1.,0.,extent.w,0.,offset.w);
        vec4 p=modelMatrix*vec4(rot*(position*extent.xyz)+offset.xyz,1.);
        vPoint=p.xyz;
        vNormal=normalize(mat3(modelMatrix)*(rot*normal));
        vColor=paint;
        if(paint.a>19.5&&paint.a<22.5){
          vPoint.xz+=breeze(p.xyz,paint.a-20.)*.456;
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(vPoint,1.);
      }`,
    fragmentShader: `
      varying vec3 vPoint,vNormal;
      varying vec4 vColor;
      ${mist}
      void main(){
        float k=vColor.a;
        vec3 p=vPoint,n=vNormal;
        float sun=dot(n,uSun);
        vec3 light=mix(vec3(.325,.378,.625)+sun*.129,vec3(.677,.712,.777)+sun*.198,uDay);
        light+=uDusk*vec3(.175,.059,.036)+uFlash*.246;
        vec3 c=vColor.rgb;
        if(k>22.5){
          vec2 uv=floor((p.xz+mod(uShift,128.))*12.)/128.;
          float noise=texture2D(uNoise,uv).r-.5;
          c*=1.+noise*.094;
          float contact=distance(p.xz,uHero.xz);
          c*=.617+.383*smoothstep(.01,.757,contact+abs(p.y-uHero.y)*.41);
          if(contact<3.5&&uHero.y>-4.){
            vec2 a=p.xz-uHero.xz;
            vec2 b=-uSun.xz*1.69;
            float slide=clamp(dot(a,b)/max(.001,dot(b,b)),0.,1.);
            c*=1.-(.068+.211*uDay)*(1.-smoothstep(.131,.47+slide*.147,length(a-b*slide)));
          }
          vec2 camp=p.xz-uCamp.xz;
          if(max(abs(camp.x),abs(camp.y))<7.){
            vec2 tent=abs(mat2(.848,.529,-.529,.848)*(camp-vec2(${tentOffset.x},${tentOffset.z})));
            vec2 bench=abs(mat2(-.298,-.955,.955,-.298)*(camp-vec2(2.388,.461)));
            float shadow=smoothstep(.0,.75,length(max(vec2(0.),tent-vec2(2.98,2.41))));
            shadow*=smoothstep(.0,.58,length(max(vec2(0.),bench-vec2(1.05,.224))));
            vec2 lounge=abs(mat2(.945,.326,-.326,.945)*(camp+vec2(3.793,-1.28)));
            shadow*=smoothstep(.0,.488,length(max(vec2(0.),lounge-vec2(1.5,1.28))));
            shadow*=smoothstep(.793,1.467,length(camp));
            c*=.573+.427*shadow;
          }
          c*=.91+.09*texture2D(uNoise,(p.xz+mod(uShift,1024.))*(.625/128.)).g;
        }else if(k>19.5){
          light=mix(light,vec3(.987,.89,1.),.21+.24*smoothstep(20.,20.78,k));
        }else{
          light+=vec3(.284,.184,.15);
        }
        light+=firelight(p);
        if(k==7.||k==8.)light=vec3(.894+.065*sun);
        gl_FragColor=vec4(fieldMist(c*light,p),1.);
      }`,
  })
}

export function grassBatch(roots: number[], blades: number[], mat: T.Material) {
  const geo = new T.InstancedBufferGeometry()
  const vertices: number[] = [],
    indices: number[] = []
  for (let i = 0; i < 2; i++) {
    const a = (i * Math.PI) / 2
    vertices.push(-0.5, 0, a, 0.5, 0, a, 0.5, 1, a, -0.5, 1, a)
    const k = i * 4
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  geo.setIndex(indices)
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('root', new T.InstancedBufferAttribute(new Float32Array(roots), 4))
  geo.setAttribute('blade', new T.InstancedBufferAttribute(new Float32Array(blades), 4))
  geo.instanceCount = roots.length / 4
  geo.boundingSphere = new T.Sphere(new T.Vector3(8, 0, 8), 13.094)
  return new T.Mesh(geo, mat)
}
