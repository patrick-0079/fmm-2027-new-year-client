import * as T from 'three'
import type { Uniforms } from './lighting.ts'
import type { Point } from './rules.ts'

// All the little voxels use the same depth-only material. Project just the
// static landscape, then reuse that depth texture while the camera rotates.
const half = 32
export class Sunlight {
  private camera = new T.OrthographicCamera(-half, half, half, -half, 0.5, 145)
  private map?: T.WebGLRenderTarget
  private local = new T.Vector3()
  private center = new T.Vector3(Infinity, 0, 0)
  private phase = Infinity
  private regions = 0
  private bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  private depthOnly = new T.ShaderMaterial({
    colorWrite: false,
    vertexShader: `
      attribute vec4 offset,extent;
      void main(){
        mat3 r=mat3(offset.w,0.,-extent.w, 0.,1.,0., extent.w,0.,offset.w);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(r*(position*extent.xyz)+offset.xyz,1.);
      }`,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
  })
  invalidate() {
    this.regions = 0
  }
  release(u: Uniforms) {
    this.map?.dispose()
    this.map = undefined
    this.depthOnly.dispose()
    u.uDepth.value = null
    this.invalidate()
  }
  update(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    u: Uniforms,
    position: Point,
    regions: number,
    compact: boolean
  ) {
    const { x, z } = position,
      day = u.uDay.value,
      hour = u.uHour.value
    const size = u.uQuality.value === 0 ? 0 : compact ? 1024 : 2048
    if (size !== (this.map?.width ?? 0)) {
      this.map?.dispose()
      this.map = undefined
      u.uDepth.value = null
      this.invalidate()
    }
    const phase = day > 0 ? Math.floor(hour * 12) / 12 : -1
    if (
      phase === this.phase &&
      regions === this.regions &&
      Math.abs(this.center.x - x) < 9 &&
      Math.abs(this.center.z - z) < 9
    )
      return
    this.phase = phase
    this.regions = regions
    const angle = ((hour - 6) * Math.PI) / 12
    const sun = u.uSun.value.set(-0.47, 0.89, -0.27).normalize()
    sun
      .lerp(this.local.set(Math.cos(angle), Math.max(0.38, 0.25 + Math.sin(angle)), -0.63).normalize(), day)
      .normalize()
    if (!size) return
    if (!this.map) {
      const depth = new T.DepthTexture(size, size, T.UnsignedIntType)
      depth.minFilter = depth.magFilter = T.LinearFilter
      depth.compareFunction = T.LessEqualCompare
      this.map = new T.WebGLRenderTarget(size, size, { format: T.RedFormat, depthTexture: depth })
      u.uDepth.value = depth
    }
    const eye = this.camera
    this.center.set(8 * Math.round(x / 8), 2, 8 * Math.round(z / 8))
    eye.position.copy(this.center).addScaledVector(sun, 68)
    eye.lookAt(this.center)
    eye.layers.set(1)
    eye.updateMatrixWorld()
    u.uShadowMatrix.value.copy(this.bias).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
    const previous = renderer.getRenderTarget(),
      material = scene.overrideMaterial
    scene.overrideMaterial = this.depthOnly
    renderer.setRenderTarget(this.map)
    renderer.render(scene, eye)
    renderer.setRenderTarget(previous)
    scene.overrideMaterial = material
  }
}
