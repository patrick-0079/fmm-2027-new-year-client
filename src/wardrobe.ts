import { readDesigns, sameDesigns, type Designs, type Surface } from './fabrics.ts'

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
  cocoa: {
    name: '可可雪熊',
    fabric: 0xae795d,
    trim: 0xf1bb79,
    lining: 0xfff2db,
    hem: 0x654149,
    detail: '毛绒熊耳、燕麦围巾和可可色灯芯绒长裤。',
  },
  aurora: {
    name: '极光巡游',
    fabric: 0x307b97,
    trim: 0x87f0d5,
    lining: 0xdeffff,
    hem: 0x334471,
    detail: '戴上雪镜，披着流星划过的极光披风出发。',
  },
  plum: {
    name: '梅雪迎春',
    fabric: 0xf5acc1,
    trim: 0xad2351,
    lining: 0xffefda,
    hem: 0xad3558,
    detail: '簪一枝白梅，系一条红绸，走进新年第一场雪。',
  },
  sailor: {
    name: '星港水手',
    fabric: 0xf8f1dc,
    trim: 0xe5455a,
    lining: 0x4b679a,
    hem: 0x30416e,
    detail: '小白帽、海军领和一只写满祝福的漂流瓶。',
  },
  citrus: {
    name: '柚子汽水',
    fabric: 0xf1bf4c,
    trim: 0xf08238,
    lining: 0xfff7d1,
    hem: 0x447673,
    detail: '橘子贝雷帽、柚黄毛衣和一只绣着绿叶的小挎包。',
  },
  cow: {
    name: '牧场奶糖',
    fabric: 0xfff8ec,
    trim: 0x332d40,
    lining: 0xffaabe,
    hem: 0xfff5e4,
    detail: '一对蜂蜜色小牛角、斑点围裙和系着粉结的卷尾巴。',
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

// Root, fringe, shaded locks, light strands and specular glints.
export const dyes = {
  blossom: ['樱花粉', 0xff91af, 0xf27c9d, 0xce5477, 0xffa7bb, 0xffd4d1],
  snow: ['月光银', 0xede7f9, 0xc6c2e4, 0x9b93bb, 0xfbf4ff, 0xfffffe],
  honey: ['蜜糖金', 0xffcf74, 0xeaa04a, 0xb86736, 0xffe298, 0xfff4c9],
  mint: ['薄荷青', 0x83dec6, 0x56b8b4, 0x34768c, 0x9deada, 0xd8fff3],
  iris: ['雾藤紫', 0xb49aef, 0x9775d0, 0x624989, 0xd1b4ff, 0xf5dafa],
  chestnut: ['焦糖栗', 0xad6646, 0x844333, 0x5e2c32, 0xcb8556, 0xffca86],
  ink: ['午夜蓝', 0x344361, 0x293254, 0x191e3d, 0x536485, 0x869cbe],
} as const
export type Dye = keyof typeof dyes
export const dyeIds = Object.keys(dyes) as Dye[]
export function isDye(id: unknown): id is Dye {
  return typeof id === 'string' && Object.hasOwn(dyes, id)
}
export const wearParts = ['head', 'top', 'bottom', 'shoes', 'back'] as const
export type WearPart = (typeof wearParts)[number]

export const hairstyles = {
  layers: '初雪长发',
  buns: '双丸子',
  braid: '侧编发',
  bob: '齐耳短发',
  twins: '双马尾',
  pony: '高马尾',
  crop: '碎短发',
} as const
export const faces = {
  natural: '日常',
  smile: '弯眼笑',
  wink: '眨眼',
  sleepy: '困倦',
  surprise: '惊喜',
  shy: '害羞',
  serious: '认真',
} as const
export const eyes = {
  festive: ['莓果抹茶', 0x72a729, 0xdb2358],
  mint: ['青薄荷', 0x30987d, 0x30987d],
  ocean: ['星海蓝', 0x337fb9, 0x337fb9],
  honey: ['糖琥珀', 0xd48439, 0xd48439],
  iris: ['紫丁香', 0x9056bc, 0x9056bc],
  rose: ['蔷薇红', 0xc43468, 0xc43468],
  ink: ['夜色', 0x4c425c, 0x4c425c],
} as const
export const skinTones = {
  petal: ['桃花', 0xffd5b6],
  cream: ['瓷白', 0xffe6d5],
  honey: ['暖杏', 0xf0bd8d],
  tan: ['蜜糖', 0xd79a73],
  amber: ['琥珀', 0xba7655],
  cocoa: ['可可', 0x935b4b],
  chestnut: ['栗棕', 0x664236],
} as const
export const partLabels = {
  head: '帽子',
  top: '上衣',
  bottom: '裤裙',
  shoes: '鞋子',
  back: '背饰',
  socks: '袜子',
  belt: '腰带',
  pin: '发饰',
  neck: '领饰',
  charm: '挂件',
  crown: '花环',
}
export const pins = {
  none: '不佩戴',
  heart: '爱心发夹',
  bow: '蝴蝶结',
  snow: '冰晶发夹',
  leaf: '双叶发夹',
  pearl: '珍珠发夹',
  clip: '星星发饰',
}
export const collars = {
  none: '不佩戴',
  bow: '蝴蝶领结',
  scarf: '针织围巾',
  bell: '金铃项链',
  sailor: '水手领',
  pearl: '珍珠项链',
  tie: '丝带领巾',
}
export const charms = {
  none: '不佩戴',
  knot: '如意流苏',
  bell: '招福铃铛',
  star: '小星星',
  fox: '狐狸尾坠',
  moon: '月牙挂坠',
  letter: '迷你信封',
}
export const belts = {
  none: '不佩戴',
  leather: '焦糖皮带',
  sash: '朱红束带',
  brass: '星铜腰带',
  plait: '松绿编绳',
  satin: '珍珠缎带',
  frost: '极光腰封',
}
export const socks = {
  cream: ['奶油白', 0xfff3de],
  ink: ['藏青', 0x32304e],
  blush: ['樱花粉', 0xffb9ce],
  frost: ['冰川蓝', 0xabdcff],
  mint: ['奶绿', 0xb7e4cb],
  grape: ['浅紫', 0xceb9f1],
  cocoa: ['暖棕', 0x81504d],
} as const
export type OptionalStyle = Suit | 'none'
export type Pin = keyof typeof pins
export type Collar = keyof typeof collars
export type Charm = keyof typeof charms
export type Socks = keyof typeof socks | 'none'
export type Belt = keyof typeof belts
export type WardrobePart = keyof typeof partLabels
export const garmentNames: Record<Suit, Record<WearPart, string>> = {
  berry: { head: '白色发带', top: '莓糖针织衫', bottom: '格纹短裙', shoes: '莓果皮鞋', back: '无背饰' },
  spring: { head: '迎春绒球', top: '盘扣红袄', bottom: '锦缎裙', shoes: '贺岁靴', back: '如意结' },
  bunny: { head: '雪兔兜帽', top: '雪兔绒衫', bottom: '月白裙', shoes: '雪兔靴', back: '雪球尾巴' },
  forest: { head: '邮差帽', top: '松林制服', bottom: '松针长裤', shoes: '邮差靴', back: '邮差包' },
  nova: { head: '星星尖帽', top: '星河短袍', bottom: '星尘长裤', shoes: '秘银靴', back: '星夜斗篷' },
  ember: { head: '小狐兜帽', top: '橘狐毛衣', bottom: '枫糖长裤', shoes: '狐爪靴', back: '橘色狐尾' },
  cocoa: { head: '小熊耳罩', top: '燕麦绒衫', bottom: '灯芯绒裤', shoes: '可可雪地靴', back: '绒熊背包' },
  aurora: { head: '极光雪镜', top: '极光滑雪服', bottom: '防风裤', shoes: '冰原雪靴', back: '极光披风' },
  plum: { head: '白梅花簪', top: '绣梅短袄', bottom: '梅雪褶裙', shoes: '梅花绣鞋', back: '红绸蝴蝶结' },
  sailor: { head: '星港水手帽', top: '海军衫', bottom: '海风短裙', shoes: '水手鞋', back: '漂流瓶' },
  citrus: { head: '橘子贝雷帽', top: '柚子卫衣', bottom: '青柚长裤', shoes: '汽水球鞋', back: '柚子挎包' },
  cow: { head: '奶糖小牛帽', top: '斑点奶绒衫', bottom: '牛奶围裙', shoes: '小牛蹄靴', back: '蝴蝶结牛尾' },
  tide: { head: '水母帽', top: '珍珠衫', bottom: '潮汐裙', shoes: '海盐鞋', back: '潮汐披风' },
}
export type Hairstyle = keyof typeof hairstyles
export type Expression = keyof typeof faces
export type Eyes = keyof typeof eyes
export type Skin = keyof typeof skinTones
export type Appearance = Readonly<{
  style: Hairstyle
  hair: Dye
  face: Expression
  eyes: Eyes
  skin: Skin
  pin: Pin
  neck: Collar
  charm: Charm
  crown: boolean
  socks: Socks
  belt: Belt
  designs: Designs
  // Only optional layers can be removed. The core meshes always have opaque clothes.
  top: Suit
  bottom: Suit
  head: OptionalStyle
  back: OptionalStyle
  shoes: OptionalStyle
}>

const styling: Record<Suit, [Hairstyle, Dye, Expression]> = {
  berry: ['layers', 'blossom', 'natural'],
  spring: ['buns', 'ink', 'smile'],
  bunny: ['bob', 'snow', 'shy'],
  forest: ['braid', 'chestnut', 'wink'],
  nova: ['twins', 'iris', 'serious'],
  ember: ['crop', 'honey', 'wink'],
  cocoa: ['buns', 'chestnut', 'sleepy'],
  aurora: ['pony', 'mint', 'serious'],
  plum: ['braid', 'ink', 'shy'],
  sailor: ['bob', 'honey', 'smile'],
  citrus: ['twins', 'blossom', 'surprise'],
  cow: ['twins', 'blossom', 'smile'],
  tide: ['layers', 'snow', 'natural'],
}
const finishing: Record<Suit, [Pin, Collar, Charm, Socks]> = {
  berry: ['heart', 'bow', 'none', 'cream'],
  spring: ['none', 'none', 'knot', 'cream'],
  bunny: ['pearl', 'bell', 'none', 'frost'],
  forest: ['none', 'scarf', 'letter', 'ink'],
  nova: ['snow', 'tie', 'moon', 'grape'],
  ember: ['none', 'none', 'bell', 'cream'],
  cocoa: ['heart', 'scarf', 'none', 'cocoa'],
  aurora: ['none', 'scarf', 'star', 'frost'],
  plum: ['pearl', 'none', 'knot', 'blush'],
  sailor: ['none', 'sailor', 'letter', 'ink'],
  citrus: ['leaf', 'none', 'fox', 'mint'],
  cow: ['none', 'bell', 'none', 'cream'],
  tide: ['snow', 'pearl', 'moon', 'frost'],
}
const waistbands: Record<Suit, Belt> = {
  berry: 'none',
  spring: 'sash',
  bunny: 'satin',
  forest: 'leather',
  nova: 'brass',
  ember: 'leather',
  cocoa: 'plait',
  aurora: 'frost',
  plum: 'sash',
  sailor: 'none',
  citrus: 'plait',
  cow: 'none',
  tide: 'satin',
}
export function ensemble(suit: Suit, previous?: Appearance, keepHair = false): Appearance {
  const [style, hair, face] = styling[suit]
  const [pin, neck, charm, socks] = finishing[suit]
  return Object.freeze({
    style: keepHair && previous ? previous.style : style,
    hair: keepHair && previous ? previous.hair : hair,
    face: keepHair && previous ? previous.face : face,
    eyes: previous?.eyes ?? 'festive',
    skin: previous?.skin ?? 'petal',
    pin,
    neck,
    charm,
    socks,
    belt: waistbands[suit],
    crown: false,
    head: suit,
    top: suit,
    bottom: suit,
    shoes: suit,
    back: suit === 'berry' ? 'none' : suit,
    designs: {},
  })
}
export function isTrouser(suit: Suit) {
  return ['forest', 'nova', 'ember', 'cocoa', 'aurora', 'citrus'].includes(suit)
}
export function optional(part: WearPart) {
  return part === 'head' || part === 'back' || part === 'shoes'
}
export function changeGarment(
  look: Appearance,
  part: WearPart,
  suit: OptionalStyle,
  keepDesign = false
): Appearance {
  if (suit === 'none' ? !optional(part) : !isSuit(suit)) return look
  if (part === 'back' && suit === 'berry') suit = 'none'
  if (look[part] === suit) return look
  const designs = { ...look.designs }
  if (!keepDesign || suit === 'none') delete designs[part]
  return { ...look, [part]: suit, designs }
}
export function matchingSet(look: Appearance): Suit | null {
  return wearParts.every(
    (part) => look[part] === (part === 'back' && look.top === 'berry' ? 'none' : look.top)
  )
    ? look.top
    : null
}
// The fox only checks the outfit. The catalogue also distinguishes individual
// accessories and hand-painted changes, while allowing the "keep hair" option.
export function matchingPreset(look: Appearance) {
  const suit = matchingSet(look)
  if (!suit || look.crown || Object.keys(look.designs).length) return null
  const [pin, neck, charm, socks] = finishing[suit]
  return look.pin === pin &&
    look.neck === neck &&
    look.charm === charm &&
    look.socks === socks &&
    look.belt === waistbands[suit]
    ? suit
    : null
}
export function lookName(look: Appearance) {
  if (Object.keys(look.designs).length) return '自绘搭配'
  const full = matchingPreset(look)
  return full ? outfits[full].name : '自由搭配'
}
export function sameAppearance(a: Appearance, b: Appearance) {
  return (
    a === b ||
    (a.hair === b.hair &&
      a.style === b.style &&
      a.face === b.face &&
      a.skin === b.skin &&
      a.eyes === b.eyes &&
      a.pin === b.pin &&
      a.crown === b.crown &&
      a.neck === b.neck &&
      a.socks === b.socks &&
      a.charm === b.charm &&
      a.belt === b.belt &&
      wearParts.every((part) => a[part] === b[part]) &&
      sameDesigns(a.designs, b.designs))
  )
}
export function baseDye(part: Surface, suit: OptionalStyle): number {
  if (suit === 'none') return 0xfff3de
  const colors = outfits[suit]
  if (part === 'bottom') return colors.hem
  if (part === 'shoes' && suit === 'berry') return colors.trim
  if (part === 'head') {
    if (suit === 'berry') return 0xfff6e6
    if (suit === 'spring') return 0xc83e66
    if (suit === 'bunny') return 0xf4f6ff
    if (suit === 'plum') return colors.lining
  }
  if (part === 'back') {
    if (suit === 'forest') return 0x824932
    if (suit === 'bunny') return 0xf4f6ff
    if (suit === 'sailor') return 0x6cb4de
    if (suit === 'plum') return colors.trim
    if (suit === 'nova' || suit === 'tide' || suit === 'aurora') return colors.hem
  }
  return colors.fabric
}
export type Unlock = 'clip' | 'crown' | 'tide'
export const canWear = (id: Suit, earned: ReadonlySet<Unlock>) => id !== 'tide' || earned.has('tide')
export function allowed(look: Appearance, earned: ReadonlySet<Unlock>) {
  return (
    (look.pin !== 'clip' || earned.has('clip')) &&
    (!look.crown || earned.has('crown')) &&
    wearParts.every((key) => {
      const id = look[key]
      return (optional(key) && id === 'none') || (isSuit(id) && canWear(id, earned))
    })
  )
}

// Each part is validated independently, including in locally saved custom outfits.
export function readLook(raw: unknown, earned: ReadonlySet<Unlock>): Appearance {
  const parts = raw && typeof raw === 'object' ? (raw as Partial<Appearance>) : {}
  const look = { ...ensemble('berry') }
  for (const key of wearParts) {
    const suit = parts[key]
    if (isSuit(suit) && canWear(suit, earned)) look[key] = suit
    else if (suit === 'none' && (key === 'head' || key === 'back' || key === 'shoes')) look[key] = 'none'
  }
  if (look.back === 'berry') look.back = 'none'
  if (isDye(parts.hair)) look.hair = parts.hair
  if (typeof parts.style === 'string' && Object.hasOwn(hairstyles, parts.style)) look.style = parts.style
  if (typeof parts.face === 'string' && Object.hasOwn(faces, parts.face)) look.face = parts.face
  if (typeof parts.eyes === 'string' && Object.hasOwn(eyes, parts.eyes)) look.eyes = parts.eyes
  if (typeof parts.skin === 'string' && Object.hasOwn(skinTones, parts.skin)) look.skin = parts.skin
  if (
    typeof parts.pin === 'string' &&
    Object.hasOwn(pins, parts.pin) &&
    (parts.pin !== 'clip' || earned.has('clip'))
  )
    look.pin = parts.pin
  if (typeof parts.neck === 'string' && Object.hasOwn(collars, parts.neck)) look.neck = parts.neck
  if (typeof parts.socks === 'string' && (parts.socks === 'none' || Object.hasOwn(socks, parts.socks)))
    look.socks = parts.socks
  if (typeof parts.belt === 'string' && Object.hasOwn(belts, parts.belt)) look.belt = parts.belt
  if (typeof parts.charm === 'string' && Object.hasOwn(charms, parts.charm)) look.charm = parts.charm
  look.crown = parts.crown === true && earned.has('crown')
  const designs = { ...readDesigns(parts.designs) }
  for (const part of wearParts) if (look[part] === 'none') delete designs[part]
  look.designs = Object.freeze(designs)
  return Object.freeze(look)
}
