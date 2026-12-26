import { keepsakeItems, isKeepsake } from '../keepsake-plan.ts'

export type Trinket = 'hare' | 'kite' | 'fish' | 'comet' | 'wheel' | 'jelly' | 'whale'

type Goal = {
  id: string
  name: string
  hint: string
  kind: 'find' | 'challenge'
  marks: string[]
  needed: number
}
export type Chapter = {
  id: Trinket
  name: string
  reward: string
  description: string
  goals: Goal[]
}
function task(id: string, name: string, hint: string, marks = [id], needed = marks.length): Goal {
  return { id, name, hint, marks, needed, kind: 'challenge' }
}
function page(id: Trinket, name: string, reward: string, description: string, ...tasks: Goal[]): Chapter {
  const finds = keepsakeItems
    .filter((item) => item.group === id)
    .map(({ id, name, hint }): Goal => ({
      id,
      name,
      hint,
      marks: [id],
      needed: 1,
      kind: 'find',
    }))
  return { id, name, reward, description, goals: [...finds, ...tasks] }
}

// Stamps are personal. A repeated visit, a shared scene changing under another
// player or a rewind of the New Year clock must never hand out a second stamp.
export const chapters = [
  page(
    'hare',
    '松林灯屋',
    '蹦蹦灯兔',
    '一只追着脚步跑的小灯兔。招招手，让它绕你一圈再跳起来。',
    task('pineHare', '雪地脚印', '过溪后找雪地里的脚印，在地洞口喂小兔。'),
    task('greenhouse', '松果漂流记', '在松针溪放走松果，再去冬青温室给花浇水。', ['pineFloat', 'pineTea']),
    task('winterHome', '从地窖到星空', '找出储藏室的果酱，打开小屋阁楼的箱子，爬梯上屋顶观星。', [
      'cellarJam',
      'atticBox',
      'roofStar',
    ])
  ),
  page(
    'kite',
    '星湾小镇',
    '锦鲤纸鸢',
    '把纸鸢放上夜空，拉一拉线，让锦鲤游出一个八字。',
    task('fairDinner', '一口年味', '在河边夜市找到糖葫芦、烤红薯和热可可。', [
      'bayBerry',
      'bayYam',
      'bayLatte',
    ]),
    task(
      'curtainCall',
      '鲸鱼的谢幕礼',
      '去白鲸大剧院拉开大幕、切换灯光、放出谢幕彩带，再到钟楼总站唤醒机械鲸。',
      ['bayCurtain', 'bayLights', 'bayEncore', 'bayWhale']
    ),
    task('factory', '玩具快递', '在玩具工厂开动流水线，再到钟楼总站打印车票。', ['bayToy', 'bayTicket'])
  ),
  page(
    'fish',
    '勇气谷',
    '双鱼灯',
    '一尾灯鱼陪着你散步。再招来一位小伙伴，绕着你画双环。',
    task('treeMail', '树顶的回信', '在树冠邮局寄出纸燕子，到另一端的树屋放出萤火虫。', [
      'gorgeBird',
      'gorgeLantern',
    ]),
    task('gorgeChime', '水帘背后', '穿过瀑布，敲响遗迹里的石环。'),
    task('lanternRiver', '逆流而上', '从地下灯河的鱼灯出发，点亮地心莲台，在拾光石窟许个愿。', [
      'grottoFish',
      'grottoLotus',
      'grottoStars',
    ])
  ),
  page(
    'comet',
    '月铃坡',
    '踏星鞋',
    '让星屑沿着脚步散开，原地也能踩出一圈星光。',
    task('millBreeze', '借一阵风', '去山脊风车旁扳动木闸。'),
    task('hillSky', '月亮特写', '在月相天文台转动镜筒。'),
    task('slalom', '追风少年', '从追风雪道滑到终点，一趟穿过至少三道旗门。左右移向下一道门。')
  ),
  page(
    'wheel',
    '星轨游乐园',
    '彩纸风车',
    '一转就会喷出彩纸的口袋风车，庆祝每个小小的胜利。',
    task(
      'rideTicket',
      '一票两玩',
      '坐完任意两种项目。摩天轮、过山车、旋转木马、漂流艇或雪橇。',
      ['ridgeWheel', 'ridgeCoaster', 'carousel', 'ridgeRaft', 'ridgeSled'],
      2
    ),
    task(
      'sugar',
      '星糖射手',
      '在星糖射击摊用雪球击中三种不同的气球，可分几局完成。',
      ['ridgeBalloon1', 'ridgeBalloon2', 'ridgeBalloon3', 'ridgeBalloon4', 'ridgeBalloon5'],
      3
    ),
    task('constellationMine', '让矿洞醒来', '在水晶洞将三枚棱镜对准星光。若光路已通，去山顶星树重放一次。')
  ),
  page(
    'jelly',
    '潮汐湾',
    '泡泡水母伞',
    '撑开会发光的水母伞，看一串小气泡从伞边升起。',
    task('starSail', '领航员', '在灯塔底层翻看航海日志，上楼校准透镜，再去星帆号掌舵。', [
      'tideLog',
      'tideLens',
      'tideHelm',
    ]),
    task('blueGarden', '海底音乐会', '下到海廊敲风铃，唤醒月贝，点亮珊瑚琴和水母灯。', [
      'tideShoal',
      'tidePearl',
      'tideCoral',
      'tideJelly',
    ]),
    task('skyPost', '寄往云上', '在天桥南端的空港点亮航标，敲响云钟，再坐完一趟飞艇或滑翔翼。', [
      'skyBeacon',
      'skyBell',
      'airTour',
    ])
  ),
  page(
    'whale',
    '梦境之书',
    '翻页鲸',
    '打开掌中的立体书，让一条小鲸鱼从纸页里跃出来。',
    task('paperStairs', '把信折成楼梯', '在相册书屋捡起立体书，翻到第一页，折起地毯上的信。'),
    task('treeStar', '星星归位', '在第二页坐完一圈摩天轮，把星星还给小树。'),
    task('whaleHome', '鲸尾书签', '在第三页骑上白鲸，跟着它绕过倒悬的小镇回家。')
  ),
]

const byId = new Map(chapters.map((page) => [page.id, page]))
const byGoal = new Map(chapters.flatMap((page) => page.goals.map((goal) => [goal.id, goal] as const)))
const byMark = new Map(
  chapters.flatMap((page) =>
    page.goals.flatMap((goal) => goal.marks.map((mark) => [mark, { page, goal }] as const))
  )
)
const bookmarks = ['bookTaken', 'bookPage2', 'bookPage3', ...chapters.map((page) => 'craft.' + page.id)]
export const journeyMarks = [...byMark.keys(), ...bookmarks]
type Receipt = { page: Chapter; goal: Goal; complete: boolean; unlocked: boolean; current: number }
export class Passport {
  readonly collected = new Set<string>()
  private readonly marks = new Set<string>()
  equipped: Trinket | null = null
  pinned: string | null = null
  revision = 0
  onMark?: (result: Receipt) => void
  onRecord?: (id: string) => void
  progress(id: Trinket) {
    return byId.get(id)?.goals.filter((g) => this.collected.has(g.id)).length ?? 0
  }
  steps(id: string) {
    const g = byGoal.get(id)
    return g
      ? { current: g.marks.filter((mark) => this.marks.has(mark)).length, total: g.needed }
      : { current: 0, total: 1 }
  }
  ready(id: Trinket) {
    return !!byId.get(id)?.goals.every((g) => this.collected.has(g.id))
  }
  craft(id: Trinket) {
    return this.ready(id) && this.collect('craft.' + id)
  }
  unlocked(id: Trinket) {
    return this.marks.has('craft.' + id) && this.ready(id)
  }
  get complete() {
    return chapters.every((page) => this.unlocked(page.id))
  }
  pin(id: string | null) {
    if (id !== null && (!isKeepsake(id) || !this.collected.has(id))) return false
    if (id !== this.pinned) {
      this.pinned = id
      this.revision++
    }
    return true
  }
  equip(id: Trinket | null) {
    if (id !== null && !this.unlocked(id)) return false
    if (this.equipped !== id) {
      this.equipped = id
      this.revision++
    }
    return true
  }
  collect(mark: string, silent = false) {
    const match = byMark.get(mark)
    if (this.marks.has(mark) || (match ? this.collected.has(match.goal.id) : !bookmarks.includes(mark)))
      return false
    this.marks.add(mark)
    this.revision++
    if (!silent) this.onRecord?.(mark)
    if (!match) return true
    const { page, goal } = match
    const { current, total } = this.steps(goal.id)
    const complete = current >= total
    if (complete) this.collected.add(goal.id)
    if (!silent)
      this.onMark?.({ page, goal, current, complete, unlocked: complete && this.unlocked(page.id) })
    return true
  }
  ride(id: string, score = 0) {
    if (id === 'hillSki') return score >= 3 && this.collect('slalom')
    if (id === 'skyShip' || id === 'skyGlider') return this.collect('airTour')
    if (id === 'ridgeFox' || id === 'ridgeWhale' || id === 'ridgeLamb') return this.collect('carousel')
    return this.collect(id)
  }
  dream(
    p: { taken: boolean; folded: boolean; page: number; star: boolean; completed: boolean },
    silent = false
  ) {
    if (p.taken) this.collect('bookTaken', silent)
    if (p.folded) this.collect('paperStairs', silent)
    if (p.page >= 2) this.collect('bookPage2', silent)
    if (p.star) this.collect('treeStar', silent)
    if (p.page >= 3) this.collect('bookPage3', silent)
    if (p.completed) this.collect('whaleHome', silent)
  }
  bookmark() {
    const completed = this.marks.has('whaleHome')
    const third = completed || this.marks.has('bookPage3')
    const star = third || this.marks.has('treeStar')
    const second = star || this.marks.has('bookPage2')
    const folded = second || this.marks.has('paperStairs')
    return {
      version: 1,
      taken: folded || this.marks.has('bookTaken'),
      folded,
      page: third ? 3 : second ? 2 : 1,
      star,
      completed,
    }
  }
  save() {
    return { version: 1, marks: [...this.marks], equipped: this.equipped, pinned: this.pinned }
  }
  restore(raw: unknown) {
    this.collected.clear()
    this.marks.clear()
    this.equipped = null
    this.pinned = null
    this.revision++
    const data = raw as Partial<ReturnType<Passport['save']>> | null
    if (data?.version !== 1 || !Array.isArray(data.marks)) return
    for (const mark of data.marks.slice(0, byMark.size * 2)) this.collect(mark, true)
    this.equip(data.equipped ?? null)
    this.pin(data.pinned ?? null)
  }
}
