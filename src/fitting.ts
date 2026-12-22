import * as T from 'three'
import { player } from './actors.ts'
import { byId } from './input.ts'
import type { Game } from './game.ts'
import type { Appearance } from './wardrobe.ts'
import type { Surface } from './fabrics.ts'
import { rigFor, standardBody, type AvatarModel } from './avatar-models.ts'

export type Portrait = () => ReturnType<typeof fittingRoom>
export type Detail = 'face' | Surface

// The portrait, catalogue and editor use one articulated mannequin and the game's
// WebGL context. No offscreen renders during normal play or idle menu frames.
export function fittingRoom(g: Game) {
  const bag = byId<HTMLCanvasElement>('doll')
  const stage = byId<HTMLCanvasElement>('wardrobe-doll')
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 12)
  const figure = player(scene, camera, {
    ...g.u,
    uDay: { value: 1 },
    uDusk: { value: 0 },
    uWand: { value: new T.Vector4() },
    uLantern: { value: new T.Vector4() },
    uFlash: { value: new T.Vector3() },
    uQuality: { value: 0 },
    uMeadow: { value: 0 },
  })
  function buffer(width: number, height: number) {
    const image = new ImageData(width, height)
    return {
      target: new T.WebGLRenderTarget(width, height),
      image,
      pixels: new Uint8Array(image.data.buffer),
    }
  }
  const large = buffer(stage.width, stage.height),
    small = buffer(208, 164)
  const clear = new T.Color()
  let angle = -0.427,
    canvas = bag,
    model = g.body,
    look = g.wardrobe.look
  let detail: Detail | undefined
  let rearView = false
  let queued = false
  let last:
    | {
        canvas: HTMLCanvasElement
        model: AvatarModel
        look: Appearance
        detail?: Detail
        angle: number
        bouquet: boolean
        wreath: boolean
        badge?: number
      }
    | undefined
  function render(c: HTMLCanvasElement, shape: AvatarModel, clothes: Appearance, zoom?: Detail) {
    const r = g.renderer
    if (!c.getClientRects().length || r.getContext().isContextLost()) return false
    const thumbnail = c !== stage && c !== bag
    const { target, image, pixels } = thumbnail ? small : large
    const accessory = clothes.head
    const tip =
      accessory === 'bunny'
        ? 1.083
        : accessory === 'nova'
          ? 1.024
          : accessory === 'tide' || accessory === 'ember'
            ? 0.777
            : clothes.style === 'pony' || accessory === 'cocoa' || accessory === 'citrus'
              ? 0.66
              : 0.53
    const top = shape.headY + tip * 0.875 * rigFor(shape).head
    let height = Math.max(2.51, (top + 0.096) / 0.912)
    let center = height * 0.414
    if (thumbnail) {
      height = top - shape.hip + 0.17
      center = top + 0.089 - height / 2
    } else if (zoom) {
      const k = shape.height / standardBody.height
      height =
        {
          face: 1.54,
          top: 1.63,
          bottom: 1.39,
          shoes: 0.98,
          head: 1.61 + Math.max(0, tip - 0.63),
          back: 1.63,
        }[zoom] * k
      center = {
        face: shape.headY + 0.088,
        top: (shape.shoulder + shape.hip) / 2,
        bottom: shape.hip * 0.799,
        shoes: 0.229 * k,
        head: shape.headY + (0.192 + Math.max(0, tip - 0.63) * 0.48) * k,
        back: shape.hip + 0.219 * k,
      }[zoom]
    }
    camera.top = height / 2
    camera.bottom = -camera.top
    camera.right = (camera.top * c.width) / c.height
    camera.left = -camera.right
    camera.position.set(0, center + (zoom ? 0.194 : 0.54), 5.45)
    camera.lookAt(0, center, 0)
    camera.updateProjectionMatrix()
    figure.applyAppearance(shape, clothes, thumbnail ? undefined : g.wardrobe.badge)
    figure.root.rotation.y = thumbnail ? -0.276 : angle
    figure.wreath.visible = c === bag ? g.wreath : clothes.crown
    figure.starClip.visible = clothes.pin === 'clip'
    figure.flowers.visible = c === bag && g.bouquet
    figure.update(0, 0, 0, false, false, false, 1, -1, false, 0, true)
    const oldTarget = r.getRenderTarget(),
      alpha = r.getClearAlpha()
    r.getClearColor(clear)
    r.setRenderTarget(target)
    r.setClearColor(0, 0)
    try {
      r.render(scene, camera)
      r.readRenderTargetPixels(target, 0, 0, c.width, c.height, pixels)
    } finally {
      r.setRenderTarget(oldTarget)
      r.setClearColor(clear, alpha)
    }
    c.getContext('2d')!.putImageData(image, 0, 0)
    return true
  }
  function redraw() {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      // Focusing a different backpack slot does not change the portrait.
      const { bouquet, wreath } = g
      const badge = g.wardrobe.badge
      if (
        last?.canvas === canvas &&
        last.model === model &&
        last.look === look &&
        last.badge === badge &&
        last.angle === angle &&
        last.detail === detail &&
        last.bouquet === bouquet &&
        last.wreath === wreath
      )
        return
      if (render(canvas, model, look, detail))
        last = { canvas, model, look, detail, angle, bouquet, wreath, badge }
    })
  }
  for (const c of [bag, stage]) {
    let x = 0
    c.onpointerdown = (e) => {
      if (!e.isPrimary) return
      c.setPointerCapture(e.pointerId)
      x = e.clientX
    }
    c.onpointermove = (e) => {
      if (!c.hasPointerCapture(e.pointerId)) return
      angle += (e.clientX - x) * 0.023
      x = e.clientX
      redraw()
    }
  }
  return {
    rotate(direction: number) {
      angle += (direction * Math.PI) / 12
      redraw()
    },
    thumbnail(c: HTMLCanvasElement, appearance: Appearance) {
      c.width = small.image.width
      c.height = small.image.height
      render(c, standardBody, appearance)
    },
    show(
      shape: AvatarModel,
      appearance: Appearance,
      inWardrobe = false,
      reset = false,
      zoom?: Detail,
      rear = false
    ) {
      if (reset) angle = -0.427 + (rear ? Math.PI : 0)
      else if (rearView !== rear) angle += rear ? Math.PI : -Math.PI
      rearView = rear
      model = shape
      look = appearance
      detail = zoom
      canvas = inWardrobe ? stage : bag
      redraw()
    },
  }
}
