// Slots describe ownership and placement only. Ignore finite counts in old saves.
export const outfits = {
  berry: {
    name: '莓糖初雪',
    fabric: 0xfd779b,
    trim: 0xd82d5e,
    lining: 0xfff6e6,
    hem: 0xf47f59,
    detail: '樱粉针织衫、白袜和格纹短裙。',
  },
  spring: {
    name: '朱砂贺岁',
    fabric: 0xcb3048,
    trim: 0xffbe48,
    lining: 0xffead1,
    hem: 0x9e213a,
    detail: '绒边红袄配金色盘扣，两枚小绒球跟着脚步轻晃。',
  },
  bunny: {
    name: '月白雪兔',
    fabric: 0x85bfeb,
    trim: 0x6486cb,
    lining: 0xfff8ec,
    hem: 0xb1a5da,
    detail: '长兔耳、蓝白绒套装和兔尾圆球。',
  },
  forest: {
    name: '松林邮差',
    fabric: 0x449380,
    trim: 0x9c533f,
    lining: 0xffdb8d,
    hem: 0x315565,
    detail: '戴上松绿色邮差帽，斜挎一袋新年信。',
  },
  nova: {
    name: '星河魔法师',
    fabric: 0x8255b5,
    trim: 0xe9ba5e,
    lining: 0xffead6,
    hem: 0x464185,
    detail: '戴星星尖帽，披一件绣着北极星的夜色斗篷。',
  },
  ember: {
    name: '橘子小狐',
    fabric: 0xf28642,
    trim: 0x8e4b46,
    lining: 0xffe9c6,
    hem: 0xcc5937,
    detail: '橘红狐耳，奶油白尾尖。试着去和小屋的狐狸打招呼。',
  },
  tide: {
    name: '潮汐来信',
    fabric: 0x52c6d1,
    trim: 0xad8dec,
    lining: 0xd2fff7,
    hem: 0x587fd1,
    detail: '水母帽檐垂着珍珠，像把一小片花海带回身边。',
  },
} as const
export type Suit = keyof typeof outfits
export const suits = Object.keys(outfits) as Suit[]
export function isSuit(id: unknown): id is Suit {
  return typeof id === 'string' && Object.hasOwn(outfits, id)
}
export const rockets = ['sakura', 'comet', 'willow', 'frost', 'peony'] as const
export type Rocket = (typeof rockets)[number]
export const fuses = ['crackers', 'rosette', 'thunder'] as const
export type Fuse = (typeof fuses)[number]
export const boxes = [...rockets, ...fuses, 'fountain', 'wheel', 'sparkler'] as const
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
  fountain: ['金穗喷泉', '在脚前放下一座持续喷涌的金色火树。', 'fireball'],
  crackers: ['迎春鞭炮', '在脚前铺一串小红炮，依次响起，留下纷飞的红纸。', 'crackers'],
  rosette: ['双喜盘炮', '铺开一圈红炮，两簇火光沿着圆环追逐。', 'rosette'],
  thunder: ['步步高双响', '五枚筒炮逐一鸣响，每一声之后，半空都跟着绽开一朵小金花。', 'thunder'],
  wheel: ['流光风车', '放下一架会旋转的小风车，洒出青绿和金橙两色的火星。', 'wheel'],
  camera: ['照相机', '拿起后右键或按 P 拍照。T 切换自拍，K 翻看相册。照片仅保存在本机。', 'lens'],
  sparkler: ['仙女棒', '点亮掌心十六秒的小星火。', 'wand'],
  lantern: ['提灯', '点亮或熄灭手提灯。去花海时可以带上它。', 'lantern'],
  snowball: ['雪球', '对准十字抛出雪球。试试雪人、苹果树和铜钟。', 'snowball'],
  moonbell: ['月光铃', '摇铃往返花海。每次抵达营地，返回原来的地方。', 'bell'],
  ribbon: ['绯色丝带', '月光铃信物。集齐三件后自动合成。', 'ribbon'],
  stone: ['月光石', '月光铃信物。集齐三件后自动合成。', 'moon'],
  silver: ['银铃壳', '月光铃信物。集齐三件后自动合成。', 'bell'],
  clip: ['星星发饰', '戴上或收起小屋里的星星发饰。', 'firework'],
  flowers: ['冬日雏菊', '把花店的花束抱在怀里，或收进背包。', 'flower'],
  crown: ['七色花环', '戴上或收起花海的七色花环。', 'wreath'],
  helium: ['绵云气球', '切换四种颜色，再用一次即可收起。', 'balloons'],
  shell: ['回声海螺', '在耳旁听潮声。去找花海里的老朋友。', 'shell'],
} as const
export type ObjectId = keyof typeof objects
export type Item = Suit | ObjectId
export type Slot = Item | null
function isItem(id: unknown): id is Item {
  return isSuit(id) || (typeof id === 'string' && Object.hasOwn(objects, id))
}
export const describe = (id: Item) =>
  isSuit(id) ? [outfits[id].name, outfits[id].detail, 'coat'] : objects[id]
export const SLOT_COUNT = 36
export const BELT = 9
export const secrets = ['echo', 'choir', 'flock', 'aurora', 'foxnote', 'calendar', 'midbell'] as const
export type Secret = (typeof secrets)[number]

export class Backpack {
  slots: Slot[] = new Array(SLOT_COUNT).fill(null)
  selected = 0
  suit: Suit = 'berry'
  seen = new Set<Secret>()
  revision = 0

  constructor(raw = '', materials = new Set<string>()) {
    let data: Partial<{
      slots: unknown[]
      selected: number
      suit: Suit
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
    const owned = new Set<Item>([
      'berry',
      'spring',
      'bunny',
      'forest',
      'nova',
      'ember',
      'camera',
      ...boxes,
      'snowball',
      'lantern',
    ])
    if (whole) owned.add('moonbell')
    else for (const k of ['stone', 'ribbon', 'silver'] as const) if (materials.has(k)) owned.add(k)
    if (this.seen.has('choir')) owned.add('tide')
    if (this.seen.has('echo')) owned.add('shell')
    if (Array.isArray(data.slots)) {
      for (let i = 0; i < SLOT_COUNT; i++) {
        const id = data.slots[i]
        if (!isItem(id) || this.slots.includes(id)) continue
        if (owned.has(id) || ['clip', 'flowers', 'crown', 'helium'].includes(id)) this.slots[i] = id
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
    if (isSuit(data.suit) && this.slots.includes(data.suit)) this.suit = data.suit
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
      suit: this.suit,
      seen: [...this.seen],
    })
  }
  private changed() {
    this.revision++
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
    if (this.slots.includes(id)) return false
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
    if (secret === 'choir') this.add('tide')
    if (secret === 'echo') this.add('shell')
    return this.changed()
  }
  dress(s: Suit) {
    if (s === this.suit || !this.slots.includes(s)) return false
    this.suit = s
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
