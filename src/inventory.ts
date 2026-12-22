// Inventory data is independent of DOM, Three and storage. Each kind occupies
// one stack. Spent fireworks retain their assigned slot until a refill.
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
export const supplies = { sakura: 8, comet: 8, fountain: 6, crackers: 6, sparkler: 12 }
export type Supply = keyof typeof supplies
export const boxes = Object.keys(supplies) as Supply[]
export function isSupply(id: unknown): id is Supply {
  return typeof id === 'string' && Object.hasOwn(supplies, id)
}
export const objects = {
  sakura: ['樱心礼花', '飞上夜空，散开成粉色爱心。到开阔的室外使用。', 'sakura'],
  comet: ['星河火箭', '升空后绽开两重蓝金星环。到开阔的室外使用。', 'comet'],
  fountain: ['金穗喷泉', '在脚前放下一座持续喷涌的金色火树。', 'fireball'],
  crackers: ['迎春鞭炮', '在脚前铺一串小红炮，依次响起，留下纷飞的红纸。', 'crackers'],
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
  stock = { ...supplies }
  selected = 0
  suit: Suit = 'berry'
  seen = new Set<Secret>()
  revision = 0

  constructor(raw = '', materials = new Set<string>()) {
    let data: Partial<{
      slots: unknown[]
      selected: number
      suit: Suit
      stock: Record<Supply, number>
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
    for (const id of boxes) {
      const n = data.stock?.[id]
      if (n !== undefined && Number.isInteger(n)) this.stock[id] = Math.max(0, Math.min(supplies[id], n))
    }
  }
  get hand() {
    return this.slots[this.selected]
  }
  encode() {
    return JSON.stringify({
      slots: this.slots,
      stock: this.stock,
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
  spend(id: Supply) {
    if (!this.slots.includes(id) || this.stock[id] < 1) return false
    this.stock[id]--
    return this.changed()
  }
  refill() {
    this.stock = { ...supplies }
    return this.changed()
  }
}
