import { Wardrobe } from './closet.ts'

export const rockets = [
  'sakura',
  'comet',
  'willow',
  'frost',
  'peony',
  'saturn',
  'butterfly',
  'digits',
] as const
export type Rocket = (typeof rockets)[number]
export const fuses = ['crackers', 'rosette', 'thunder'] as const
export type Fuse = (typeof fuses)[number]
export const launchers = ['stardust', 'meteor', 'confetti'] as const
export type Launcher = (typeof launchers)[number]
export const displays = ['fan', 'lotus', 'waterfall', 'pinwheel', 'spiral'] as const
export type Display = (typeof displays)[number]
export const isLauncher = (id: unknown): id is Launcher => (launchers as readonly unknown[]).includes(id)
export const isDisplay = (id: unknown): id is Display => (displays as readonly unknown[]).includes(id)
export const boxes = [
  ...rockets,
  ...fuses,
  'fountain',
  'wheel',
  'sparkler',
  ...displays,
  ...launchers,
] as const
export type Supply = (typeof boxes)[number]
export const isRocket = (id: unknown): id is Rocket => (rockets as readonly unknown[]).includes(id)
export const isFuse = (id: unknown): id is Fuse => (fuses as readonly unknown[]).includes(id)
export const isSupply = (id: unknown): id is Supply => (boxes as readonly unknown[]).includes(id)
export const objects = {
  sakura: ['樱心礼花', '飞上夜空，散开成粉色爱心。到开阔的室外使用。', 'sakura'],
  comet: ['星河火箭', '升空后绽开两重蓝金星环。到开阔的室外使用。', 'comet'],
  willow: ['鎏金垂柳', '升到高处才绽开，长长的金丝像柳枝一样垂落。', 'willow'],
  frost: ['六角冰花', '向上绽出一片六角雪晶，枝尖闪着冰蓝的光。', 'frost'],
  peony: ['锦绣牡丹', '一朵由内到外盛开的烟花，金色花心外叠着胭脂与紫藤色花瓣。', 'peony'],
  saturn: ['星环漫游', '一颗蓝紫星球升空，金环斜斜地绕过它的赤道。', 'saturn'],
  butterfly: ['流萤蝶梦', '双翼在高空展开，粉色翅尖泛起点点薄荷绿。', 'butterfly'],
  digits: ['你好 2027', '竖直升空后在夜幕写下 2027。起飞后从发射点后方仰望。', 'digits'],
  fan: ['孔雀开屏', '摆开七根彩筒，蓝绿火花依次向两侧舒展。', 'fan'],
  lotus: ['浮灯映莲', '落地的灯盏绽开三层花瓣，最后浮起一圈金色花蕊。', 'lotus'],
  waterfall: ['银河垂帘', '支起一道小小的烟花瀑布，银白流星从横梁上倾泻而下。', 'waterfall'],
  pinwheel: ['锦鲤花轮', '架起一面竖立的烟花轮，红金双色的飞鱼追着轮缘旋转。', 'pinwheel'],
  spiral: ['双螺旋', '两股青紫火花交错上升，绕成闪亮的螺旋塔。', 'spiral'],
  stardust: ['星光魔杖', '手持发射 · 对准十字使用，星弹在落点绽成金色五角星。', 'stardust'],
  meteor: ['彗尾礼炮', '手持发射 · 沿准星射出蓝光彗星，碰到实体或飞到远处会绽开两重光环。', 'meteor'],
  confetti: ['缤纷礼筒', '手持发射 · 朝准星弹出彩纸与糖果色飘带。室内也能使用。', 'confetti'],
  fountain: ['金穗喷泉', '在脚前放下一座持续喷涌的金色火树。', 'fireball'],
  crackers: ['迎春鞭炮', '在脚前铺一串小红炮，依次响起，留下纷飞的红纸。', 'crackers'],
  rosette: ['双喜盘炮', '铺开一圈红炮，两簇火光沿着圆环追逐。', 'rosette'],
  thunder: ['步步高双响', '五枚筒炮逐一鸣响，每一声之后，半空都跟着绽开一朵小金花。', 'thunder'],
  wheel: ['流光风车', '放下一架会旋转的小风车，洒出青绿和金橙两色的火星。', 'wheel'],
  camera: ['照相机', 'P 或 R 拍照，T 自拍。U 架设三脚架，N 选定时。K 打开本机相册。', 'lens'],
  sparkler: ['仙女棒', '点亮掌心十六秒的小星火。', 'wand'],
  lantern: ['提灯', '点亮或熄灭手提灯。去花海时可以带上它。', 'lantern'],
  snowball: ['雪球', '对准十字抛出雪球。试试雪人、苹果树和铜钟。', 'snowball'],
  moonbell: ['月光铃', '摇铃往返花海。每次抵达营地，返回原来的地方。', 'bell'],
  ribbon: ['绯色丝带', '月光铃信物。集齐三件后自动合成。', 'ribbon'],
  stone: ['月光石', '月光铃信物。集齐三件后自动合成。', 'moon'],
  silver: ['银铃壳', '月光铃信物。集齐三件后自动合成。', 'bell'],
  flowers: ['冬日雏菊', '把花店的花束抱在怀里，或收进背包。', 'flower'],
  helium: ['绵云气球', '切换四种颜色，再用一次即可收起。', 'balloons'],
  shell: ['回声海螺', '在耳旁听潮声。去找花海里的老朋友。', 'shell'],
} as const
export type ObjectId = keyof typeof objects
export type Item = ObjectId
export type Slot = Item | null
function isItem(id: unknown): id is Item {
  return typeof id === 'string' && Object.hasOwn(objects, id)
}
export const describe = (id: Item) => objects[id]
export const SLOT_COUNT = 36
export const BELT = 9
export const secrets = ['echo', 'choir', 'flock', 'aurora', 'foxnote', 'calendar', 'midbell'] as const
export type Secret = (typeof secrets)[number]

export class Backpack {
  slots: Slot[] = new Array(SLOT_COUNT).fill(null)
  selected = 0
  readonly wardrobe: Wardrobe
  private changes = 0
  get revision() {
    return this.changes + this.wardrobe.revision
  }
  seen = new Set<Secret>()

  constructor(raw = '', materials = new Set<string>()) {
    let data: Partial<{
      slots: unknown[]
      selected: number
      wardrobe: unknown
      seen: Secret[]
    }> = {}
    try {
      const saved = JSON.parse(raw)
      if (saved && typeof saved === 'object') data = saved
    } catch {
      /* First walk or a damaged record. */
    }
    if (Array.isArray(data.seen)) for (const k of data.seen) if (secrets.includes(k)) this.seen.add(k)
    const whole = materials.has('stone') && materials.has('ribbon') && materials.has('silver')
    this.wardrobe = new Wardrobe(data.wardrobe, this.seen.has('choir'))
    const owned = new Set<Item>(['camera', ...boxes, 'snowball', 'lantern'])
    if (whole) owned.add('moonbell')
    else for (const k of ['stone', 'ribbon', 'silver'] as const) if (materials.has(k)) owned.add(k)
    if (this.seen.has('echo')) owned.add('shell')
    if (Array.isArray(data.slots)) {
      for (let i = 0; i < SLOT_COUNT; i++) {
        const id = data.slots[i]
        if (!isItem(id) || this.slots.includes(id)) continue
        if (owned.has(id) || ['flowers', 'helium'].includes(id)) this.slots[i] = id
      }
    } else {
      this.slots.splice(
        0,
        9,
        null,
        'sakura',
        'comet',
        'fountain',
        'crackers',
        'sparkler',
        'lantern',
        'snowball',
        whole ? 'moonbell' : null
      )
    }
    for (const id of owned) this.add(id)
    if (
      data.selected !== undefined &&
      Number.isInteger(data.selected) &&
      data.selected >= 0 &&
      data.selected < BELT
    )
      this.selected = data.selected
  }
  get hand() {
    return this.slots[this.selected]
  }
  encode() {
    return JSON.stringify({
      slots: this.slots,
      selected: this.selected,
      wardrobe: this.wardrobe.encode(),
      seen: [...this.seen],
    })
  }
  private changed() {
    this.changes++
    return true
  }
  select(i: number) {
    if (!Number.isInteger(i)) return false
    i = ((i % BELT) + BELT) % BELT
    if (i === this.selected) return false
    this.selected = i
    return this.changed()
  }
  swap(a: number, b: number) {
    if (a === b || ![a, b].every((i) => Number.isInteger(i) && i >= 0 && i < SLOT_COUNT)) return false
    ;[this.slots[a], this.slots[b]] = [this.slots[b], this.slots[a]]
    return this.changed()
  }
  add(id: Item) {
    if (!isItem(id) || this.slots.includes(id)) return false
    let index = id === 'moonbell' && !this.slots[8] ? 8 : this.slots.indexOf(null, BELT)
    if (index === -1) index = this.slots.indexOf(null)
    if (index < 0) return false
    this.slots[index] = id
    return this.changed()
  }
  collect(id: Item, complete: boolean) {
    if (!complete) return this.add(id)
    for (const key of ['stone', 'silver', 'ribbon'] as const) {
      const slot = this.slots.indexOf(key)
      if (slot >= 0) this.slots[slot] = null
    }
    return this.add('moonbell')
  }
  reveal(secret: Secret) {
    if (this.seen.has(secret)) return false
    this.seen.add(secret)
    if (secret === 'choir') this.wardrobe.unlock('tide')
    if (secret === 'echo') this.add('shell')
    return this.changed()
  }
  equip(id: Item) {
    const source = this.slots.indexOf(id)
    if (source < 0) return false
    if (source < BELT) return this.select(source)
    // Leave slot nine available for an uncrafted moonbell.
    const empty = this.slots.slice(0, BELT - 1).indexOf(null)
    const target = empty < 0 ? this.selected : empty
    this.swap(source, target)
    this.select(target)
    return true
  }
}
