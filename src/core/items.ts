import { journeyObjects } from './journey-items.ts'
export { isJourneyItem, journeyItems, travelToy, type JourneyItem } from './journey-items.ts'
export const pictures = ['bluewhale', 'medusa', 'airmail', 'lucky', 'chime', 'nebula'] as const
export type Picture = (typeof pictures)[number]
export const isPicture = (id: unknown): id is Picture => (pictures as readonly unknown[]).includes(id)
export const rockets = [
  'sakura',
  'comet',
  'willow',
  'frost',
  'peony',
  'saturn',
  'butterfly',
  'digits',
  ...pictures,
] as const
export type Rocket = (typeof rockets)[number]
export const volleys = ['doublekick', 'bamboo', 'plumfire', 'rattler', 'salute'] as const
export type Volley = (typeof volleys)[number]
export const fuses = ['crackers', 'rosette', 'thunder', ...volleys] as const
export type Fuse = (typeof fuses)[number]
export const wands = ['mic', 'foxwand', 'tidefan', 'skywriter', 'snap', 'treasure'] as const
export type Wand = (typeof wands)[number]
export const isWand = (id: unknown): id is Wand => (wands as readonly unknown[]).includes(id)
export const launchers = ['stardust', 'meteor', 'confetti', ...wands] as const
export type Launcher = (typeof launchers)[number]
export const automata = ['milkfrog', 'express', 'pawprint', 'lion', 'wishlamp'] as const
export type Automaton = (typeof automata)[number]
export const isAutomaton = (id: unknown): id is Automaton => (automata as readonly unknown[]).includes(id)
export const displays = ['fan', 'lotus', 'waterfall', 'pinwheel', 'spiral', ...automata] as const
export type Display = (typeof displays)[number]
export const isLauncher = (id: unknown): id is Launcher => (launchers as readonly unknown[]).includes(id)
export const isDisplay = (id: unknown): id is Display => (displays as readonly unknown[]).includes(id)
export const lanterns = [
  'lantern',
  'palace',
  'fortuneLight',
  'hare',
  'koi',
  'lotusLight',
  'moonstar',
] as const
export type Lantern = (typeof lanterns)[number]
export const isLantern = (id: unknown): id is Lantern => (lanterns as readonly unknown[]).includes(id)
export const trinkets = ['drum', 'sticks'] as const
export type Trinket = (typeof trinkets)[number]
export const isTrinket = (id: unknown): id is Trinket => (trinkets as readonly unknown[]).includes(id)
export const boxes = [
  ...rockets,
  ...launchers,
  ...automata,
  ...fuses,
  'fountain',
  'wheel',
  'sparkler',
  'fan',
  'lotus',
  'waterfall',
  'pinwheel',
  'spiral',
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
  bluewhale: ['鲸吞万雷', '高空礼花 · 蓝鲸跃出星海，吞下一道金色闪电。听，雷声还在后面。', 'bluewhale'],
  medusa: ['水母提灯游行', '高空礼花 · 三盏水母灯一收一放，触须牵着一串会发光的星星。', 'medusa'],
  airmail: ['寄给明年的我', '高空礼花 · 粉色纸飞机在空中画个圈，带着一队小飞机飞向新年。', 'airmail'],
  lucky: ['红包漏了个底', '高空礼花 · 晃一晃大红包，先掉一枚，再撒下漫天金钱雨。', 'lucky'],
  chime: ['星夜鸣钟', '高空礼花 · 一口金钟在夜空摇响，钟声荡开三圈星光。', 'chime'],
  nebula: ['黑洞吃席', '高空礼花 · 金紫双旋臂把星星吸进黑洞，停半拍，再一口气喷出来。', 'nebula'],
  milkfrog: [
    '奶蛙憋不住了',
    '地面烟花 · 靠近按 E，或用星音麦克风击中奶蛙，听它唱歌。笑完三声它就要起飞了。',
    'milkfrog',
  ],
  express: [
    '星轨小火车',
    '地面烟花 · 朝轨道中心扔雪球给小火车送星星。装满三颗，看看烟囱会喷出什么。',
    'express',
  ],
  pawprint: ['梅花爪印', '地面烟花 · 对准肉垫发射雪球或手持礼花。点亮三枚爪印，叫出一只小狐狸。', 'pawprint'],
  mic: ['星音麦克风', '手持发射 · 朝准星唱出彩色音符。试试在奶蛙笑完前把歌声送给它。', 'mic'],
  foxwand: ['小狐追星', '手持发射 · 小狐狸从一溜脚印里探出头。命中梅花爪印能一次点亮三枚。', 'foxwand'],
  tidefan: ['扇起千层浪', '手持发射 · 向准星扇出五道卷起的金色浪头，浪尖碎成星沙。', 'tidefan'],
  skywriter: [
    '织星笔',
    '手持发射 · 对准夜空按 Q 写下一颗星。十秒内连续点四次，星线会围成你画的图案。',
    'skywriter',
  ],
  doublekick: ['冲天二踢脚', '地面爆竹 · 脚边一响，红筒直冲上天，第二响炸开一圈金星。', 'doublekick'],
  bamboo: ['竹报平安', '地面爆竹 · 青竹节节亮起，迸出翡翠色的竹叶和金星。', 'bamboo'],
  plumfire: ['五福梅花炮', '可悬挂 · 五瓣红梅从花心朝外绽开，最后五响连成一朵花。', 'plumfire'],
  rattler: ['金蛇游春鞭', '可悬挂 · 弯弯曲曲一长串，追着引线噼啪跑到龙头。', 'rattler'],
  salute: ['满堂红排炮', '地面爆竹 · 四排彩筒轮流点火，一排比一排高，最后齐鸣。', 'salute'],
  snap: ['糖纸摔炮', '对准地面或墙面按 Q 扔出一颗，碰到东西就啪地迸出彩纸。', 'snap'],
  treasure: ['天降红包', '手持发射 · 朝空中按 Q，撒下一把亮闪闪的金元宝和红包。', 'treasure'],
  lion: ['醒狮打喷嚏', '地面烟花 · 红狮眨眼、吸气，喷出几束红金火星。用雪球碰它的鼻子，还有加演。', 'lion'],
  wishlamp: ['许愿天灯', '在空地放一盏写着心愿的天灯，等灯芯点亮，它会带着流萤缓缓升起。', 'wishlamp'],
  palace: ['团圆宫灯', '绯红灯笼配一对金穗。按 Q 点亮，再按一次收灯。', 'palace'],
  fortuneLight: ['四方福灯', '一盏贴着福字的方灯。按 Q 换灯或熄灭。', 'fortuneLight'],
  hare: ['玉兔灯', '暖白色的兔子有两只粉耳朵。按 Q 让它亮起来。', 'hare'],
  koi: ['锦鲤灯', '一尾橘红锦鲤，亮起时摆着金色的鱼尾。按 Q 切换。', 'koi'],
  lotusLight: ['莲花灯', '层层粉色莲瓣托着一小簇光。按 Q 换灯或熄灭。', 'lotusLight'],
  moonstar: ['星月灯', '弯月怀里藏着一颗小星星。按 Q 点亮，换拿别的道具也能照明。', 'moonstar'],
  drum: ['迎春拨浪鼓', '按 Q 摇一摇，听小鼓咚咚响。可以自己打节奏。', 'drum'],
  sticks: ['新年签筒', '按 Q 摇出一支新年签，看看今年的小祝福。', 'sticks'],
  fan: ['孔雀开屏', '摆开七根彩筒，蓝绿火花依次向两侧舒展。', 'fan'],
  lotus: ['浮灯映莲', '落地的灯盏绽开三层花瓣，最后浮起一圈金色花蕊。', 'lotus'],
  waterfall: ['银河垂帘', '支起一道小小的烟花瀑布，银白流星从横梁上倾泻而下。', 'waterfall'],
  pinwheel: ['锦鲤花轮', '架起一面竖立的烟花轮，红金双色的飞鱼追着轮缘旋转。', 'pinwheel'],
  spiral: ['双螺旋', '两股青紫火花交错上升，绕成闪亮的螺旋塔。', 'spiral'],
  stardust: ['星光魔杖', '手持发射 · 对准十字使用，星弹在落点绽成金色五角星。', 'stardust'],
  meteor: ['彗尾礼炮', '手持发射 · 沿准星射出蓝光彗星，碰到实体或飞到远处会绽开两重光环。', 'meteor'],
  confetti: ['缤纷礼筒', '手持发射 · 朝准星弹出彩纸与糖果色飘带。室内也能使用。', 'confetti'],
  fountain: ['金穗喷泉', '在脚前放下一座持续喷涌的金色火树。', 'fireball'],
  crackers: [
    '迎春鞭炮',
    '右键或 Q 在地面铺一串小红炮。瞄准墙或檐下可以挂起来，再用左键或 E 点火。',
    'crackers',
  ],
  rosette: ['双喜盘炮', '铺开一圈红炮，两簇火光沿着圆环追逐。', 'rosette'],
  thunder: ['步步高双响', '五枚筒炮逐一鸣响，每一声之后，半空都跟着绽开一朵小金花。', 'thunder'],
  wheel: ['流光风车', '放下一架会旋转的小风车，洒出青绿和金橙两色的火星。', 'wheel'],
  camera: ['照相机', '', 'lens'],
  sparkler: ['仙女棒', '点亮掌心十六秒的小星火。', 'wand'],
  lantern: ['提灯', '点亮或熄灭手提灯。去花海时可以带上它。', 'lantern'],
  snowball: ['雪球', '对准十字抛出雪球。试试雪人、苹果树和铜钟。', 'snowball'],
  moonbell: ['月光铃', '拿在手上，按 Q 或右键摇铃往返花海。', 'bell'],
  ribbon: ['绯色丝带', '月光铃信物。集齐三件后自动合成。', 'ribbon'],
  stone: ['月光石', '月光铃信物。集齐三件后自动合成。', 'moon'],
  silver: ['银铃壳', '月光铃信物。集齐三件后自动合成。', 'bell'],
  flowers: ['冬日雏菊', '把花店的花束抱在怀里，或收进背包。', 'flower'],
  helium: ['绵云气球', '切换四种颜色，再用一次即可收起。', 'balloons'],
  shell: ['回声海螺', '在耳旁听潮声。去找花海里的老朋友。', 'shell'],
  ...journeyObjects,
} as const
export type ObjectId = keyof typeof objects
export type Item = ObjectId
export type Slot = Item | null
export function isItem(id: unknown): id is Item {
  return typeof id === 'string' && Object.hasOwn(objects, id)
}
export const describe = (id: Item) => objects[id]
export const PAGE_SIZE = 27
export const SLOT_COUNT = 99
export const BELT = 9
export type PackLayout = Readonly<{ slots: readonly Slot[]; selected: number }>
export function isPackLayout(value: unknown): value is PackLayout {
  if (!value || typeof value !== 'object') return false
  const { slots, selected } = value as Partial<PackLayout>
  if (
    typeof selected !== 'number' ||
    !Number.isInteger(selected) ||
    selected < 0 ||
    selected >= BELT ||
    !Array.isArray(slots) ||
    slots.length !== SLOT_COUNT
  )
    return false
  const seen = new Set<Item>()
  for (const id of slots) {
    if (id === null) continue
    if (!isItem(id) || seen.has(id)) return false
    seen.add(id)
  }
  return true
}
export const secrets = ['echo', 'choir', 'flock', 'aurora', 'foxnote', 'calendar', 'midbell'] as const
export type Secret = (typeof secrets)[number]
