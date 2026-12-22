// World dimensions from the soles up. The collision system never reads clothing.
export type Hull = { height: number; crouch: number; radius: number }
export type AvatarModel = Readonly<
  Hull & {
    name: string
    silhouette: string
    eye: number
    crouchEye: number
    hip: number
    shoulder: number
    headY: number
    width: number
  }
>

export const avatarModels = {
  fufu: {
    name: '芙芙',
    silhouette: '匀称',
    height: 1.92,
    crouch: 1.44,
    radius: 0.335,
    eye: 1.53,
    crouchEye: 1.07,
    hip: 0.67,
    shoulder: 1.244,
    headY: 1.535,
    width: 1,
  },
  mugi: {
    name: '雪芽',
    silhouette: '小巧',
    height: 1.62,
    crouch: 1.22,
    radius: 0.285,
    eye: 1.277,
    crouchEye: 0.905,
    hip: 0.555,
    shoulder: 1.025,
    headY: 1.282,
    width: 0.862,
  },
  lumi: {
    name: '长风',
    silhouette: '高挑',
    height: 2.1,
    crouch: 1.59,
    radius: 0.368,
    eye: 1.7,
    crouchEye: 1.21,
    hip: 0.768,
    shoulder: 1.388,
    headY: 1.705,
    width: 1.084,
  },
} as const satisfies Record<string, AvatarModel>
export type ModelId = keyof typeof avatarModels
export const modelIds = Object.keys(avatarModels) as ModelId[]
export const defaultModel: ModelId = 'fufu'
export const standardBody: AvatarModel = avatarModels[defaultModel]
export function isModel(id: unknown): id is ModelId {
  return typeof id === 'string' && Object.hasOwn(avatarModels, id)
}

// Bounds keep neck and arm joints covered even at opposite ends of the sliders.
export const adjustments = {
  // The top landing in the clock tower leaves 2.214 units of headroom.
  stature: ['身高', 95, 105],
  breadth: ['体宽', 92, 108],
  legs: ['腿长比例', 92, 108],
  head: ['头部大小', 93, 107],
} as const
export type Adjustment = keyof typeof adjustments
export const adjustmentKeys = Object.keys(adjustments) as Adjustment[]
export type Form = Readonly<{ model: ModelId } & Record<Adjustment, number>>
export function preset(model: ModelId = defaultModel): Form {
  return { model, stature: 100, breadth: 100, legs: 100, head: 100 }
}
export function readForm(raw: unknown): Form {
  const input = raw && typeof raw === 'object' ? (raw as Partial<Form>) : {}
  const values = { ...preset(isModel(input.model) ? input.model : defaultModel) }
  for (const key of adjustmentKeys) {
    const value = input[key],
      [, low, high] = adjustments[key]
    if (typeof value === 'number' && Number.isFinite(value))
      values[key] = Math.max(low, Math.min(high, Math.round(value)))
  }
  return Object.freeze(values)
}
export function sameForm(a: Form, b: Form) {
  return a === b || (a.model === b.model && adjustmentKeys.every((key) => a[key] === b[key]))
}
export function bodyFor(form: Form): AvatarModel {
  const base = avatarModels[form.model]
  if (adjustmentKeys.every((key) => form[key] === 100)) return base
  const scale = form.stature / 100
  const width = form.breadth / 100
  const head = base.height - base.headY
  const headShift = head * (form.head / 100 - 1)
  const hip = (base.hip * scale * form.legs) / 100
  const height = base.height * scale
  const crouch = base.crouch * scale
  // A larger head moves the eye and shoulders down while keeping the requested height.
  return Object.freeze({
    ...base,
    height,
    crouch,
    hip,
    width: base.width * width,
    radius: Math.max(base.radius * width, ((head * scale * form.head) / 100) * 0.77),
    headY: (base.headY - headShift) * scale,
    shoulder: (base.shoulder - headShift * 1.7) * scale,
    eye: (base.eye - headShift) * scale,
    crouchEye: (base.crouchEye - headShift) * scale,
  })
}

export function rigFor(body: AvatarModel) {
  const span = (body.shoulder - body.hip) / (standardBody.shoulder - standardBody.hip)
  return {
    head: (body.height - body.headY) / (standardBody.height - standardBody.headY),
    torso: 1.025 * span,
    arm: 1.015 * span,
    leg: body.hip / standardBody.hip,
    width: body.width,
    scale: body.height / standardBody.height,
    drop: body.height - body.crouch,
  }
}

export function eyeHeight(body: AvatarModel, crouch: number) {
  return body.eye + (body.crouchEye - body.eye) * crouch
}
export function seatOffset(body: AvatarModel) {
  return body.hip - 0.09 * body.width
}
