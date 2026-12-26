import { bayLandmarks, bayMarks } from './bay-plan.ts'
import { bloomLocations } from './bloom-plan.ts'
import { hearth } from './camp.ts'
import {
  dreamNames,
  dreamLocations,
  dreamX,
  dreamZ,
  type DreamChapter,
  type DreamAction,
} from './dream-layout.ts'
import { ridgeMarks } from './ridge-layout.ts'
import { skyMarks } from './sky-plan.ts'
import { tideMarks } from './tide-plan.ts'
import { globalPoint, TOWER, origins } from './rules.ts'
import { shopData } from './surfaces.ts'
import {
  pineStream,
  millTop,
  treeTop,
  cellarEnd,
  grottoY,
  atticDeck,
  roofDeck,
  cellarDepth,
} from './valley-plan.ts'

export type Sheet = 'main' | 'mine' | 'grotto' | 'sky' | 'reef' | 'bloom' | DreamChapter
export type Point = { x: number; z: number }
export type Site = Point & {
  name: string
  tip: string
  // Optional floor disambiguates overlapping entrances and destinations.
  y?: number
  approach?: Point
  major: boolean
}
export type District = Point & { name: string; span: number; sites: Site[]; sheet: Sheet }

// The ink symbol may sit on a solid fountain, building or tree. Guide the
// walker to the interaction or doorstep without moving the cartographic pin.
const approaches: Record<string, Point> = {
  古树花环: { x: 35.14, z: -2 },
  风车山脊: { x: -65.96, z: -2 },
  海湾广场: { x: -1.86, z: 100.73 },
  屋顶书街: { x: -36, z: 61.73 },
  相册书屋: { x: -20.59, z: 53.1 },
  守岁灯塔: { x: -35.35, z: 131.24 },
  灯塔观景台: { x: -36.55, z: 126.83 },
}
function place(name: string, x: number, z: number, tip: string, y?: number, major = false): Site {
  return { name, x, z, tip, y, major, approach: approaches[name] }
}
function district(
  name: string,
  x: number,
  z: number,
  span: number,
  sites: Site[],
  sheet: Sheet = 'main'
): District {
  return { name, x, z, span, sites, sheet }
}

const bookTips: Record<DreamAction, [string, string]> = {
  dreamHome1: ['红丝带书签', '合上立体书，回到相册书屋。'],
  dreamHome2: ['红丝带书签', '合上立体书，回到相册书屋。'],
  dreamHome3: ['红丝带书签', '合上立体书，回到相册书屋。'],
  dreamIndex2: ['第二页', '第一次要从窗台前往，之后可以从这里重读。'],
  dreamIndex3: ['第三页', '第一次要从星星门前往，之后可以从这里重读。'],
  dreamFold: ['信纸阶梯', '在星星蜡烛间折起信纸，再走上书桌。'],
  dreamTrain: ['玩具火车', '到地毯西南侧的蓝色站台，乘车绕小屋一圈。'],
  dreamBoat: ['茶杯纸船', '上书桌后往左走，在杯沿跳上纸船。'],
  dreamLight: ['星星夜灯', '沿着书桌往北走，摸一摸台灯底下的金色开关。'],
  dreamWindow: ['星光窗台', '从桌子向东过铅笔桥，沿粉色毛线走到窗台。'],
  dreamBack1: ['上一页', '穿过蓝色书签，回到灯火小屋。'],
  dreamBack2: ['上一页', '穿过蓝色书签，回到树梢乐园。'],
  dreamSeed: ['蒲公英', '抓住种子，顺风升到树梢的栈道。'],
  dreamLeaf: ['树叶滑翔', '到树梢栈道的南边，乘叶子飞回地面。'],
  dreamWheel: ['星星摩天轮', '从树梢栈道向东走，坐满一圈，给小树送星星。'],
  dreamWind: ['风车小屋', '沿着树干绕半圈，从北边的栈桥走向西侧云岛。'],
  dreamNest: ['云端信箱', '在地面西南侧打开信箱，读一封给明年的信。'],
  dreamSea: ['星星门', '坐完摩天轮，穿过树梢栈道上的光圈。'],
  dreamBubble: ['上升气泡', '跳进大气泡，或者顺左侧的小气泡走到码头。'],
  dreamJelly: ['水母灯群', '在海面东侧唤醒一群水母。'],
  dreamEcho: ['回声海螺', '沿着西边的星光，寻找一只粉色大海螺。'],
  dreamWhale: ['白鲸码头', '从气泡上到云码头，向北登上白鲸。'],
}
export function chapterDistrict(page: DreamChapter) {
  return district(
    dreamNames[page],
    dreamX,
    dreamZ[page],
    68,
    dreamLocations
      .filter((a) => a.chapter === page)
      .map((a) => {
        const [name, tip] = bookTips[a.id]
        return place(
          name,
          a.x,
          a.z,
          tip,
          Math.max(0, a.y - 1),
          ['dreamFold', 'dreamWindow', 'dreamWheel', 'dreamSea', 'dreamWhale'].includes(a.id)
        )
      }),
    page
  )
}

const bloomTips: Record<string, string> = {
  蝶翼花冠: '沿营地向西的灯路走，从花冠南边靠近花蕊。',
  云上花屿: '从营地向北，沿花瓣阶梯走上浮岛。',
  星空湖: '沿灯路向东北走，在星空湖西岸上桥。',
  藤蔓拱廊: '往东南走，跟随藤蔓寻找发光的拱门。',
  守望塔: '从营地向西南走，从北侧阶梯登上塔顶。',
}
export const meadow = district(
  '花海',
  6,
  4,
  88,
  [
    place('花海营地', hearth.x, hearth.z, '跟着金色地灯回到篝火旁。', undefined, true),
    ...bloomLocations.map(([name, x, z]) => place(name, x, z, bloomTips[name])),
  ],
  'bloom'
)

const bayTips: Record<string, string> = {
  面包坡: '从月铃坡南下，沿石板坡去找飘着麦香的街角。',
  屋顶书街: '在西街找通往屋顶的楼梯，从高处看小镇。',
  星湾图书馆: '沿书街向南到图书馆，找一找书架间的蓝色藏书。',
  运河夜市: '过运河的北桥，在摊位间尝尝夜宵。',
  机巧街: '沿运河东岸向南，水车和齿轮就在街边。',
  玩具工厂: '沿机巧街往南，进工厂启动玩具流水线。',
  钟楼总站: '从钟楼往东，在大厅唤醒机械鲸。东南角有通往矿洞的列车。',
  白鲸大剧院: '过西边的剧院桥，在舞台上拉幕、调灯光、放出谢幕彩带。',
  海湾广场: '从钟楼向南过桥，在喷泉旁合影、看烟花。',
  面包坡阁楼: '从小镇北门往西，在烘焙街东侧寻找高处的暖窗。',
  冬日温室: '在面包坡西边，沿外墙寻找一间开满冬花的温室。',
  积雪屋顶: '顺着屋顶书街的台阶，走向相册书屋上方。',
  旋梯书廊: '进星湾图书馆，到大厅里找旋转楼梯。',
  星图露台: '从图书馆的楼梯登高，在东侧露台俯瞰书街。',
  临河餐厅: '穿过夜市，去运河东北侧的餐厅。',
  水车河灯: '沿运河西岸向南走，到水车旁放一盏河灯。',
  车站天桥: '顺着钟楼总站的台阶，登上二层天桥。',
  剧院拱桥: '沿图书馆南边的小路，向南过拱桥去看演出。',
  桥下小径: '在剧院桥下寻找横穿水面的踏脚石。',
  剧院包厢: '白鲸大剧院二楼的包厢可以俯瞰舞台。',
  海边观景台: '从海湾广场向南走，沿海边栏杆欣赏烟花。',
}
const bay = bayLandmarks.map(([name, x, z]) =>
  place(
    name,
    x,
    z,
    bayTips[name],
    bayMarks.find((a) => a[0] === name)?.[5],
    ['海湾广场', '白鲸大剧院', '星湾图书馆', '运河夜市'].includes(name)
  )
)
for (const [name, x, z, , , y] of bayMarks) {
  if (!bay.some((a) => a.name === name)) bay.push(place(name, x, z, bayTips[name], y))
}
const shops = shopData.map(([x, z, , , name, id]) => {
  const pos = globalPoint('town', x, z)
  const tip =
    id === 'books'
      ? '在书屋地上捡起小书，再打开一次，就能走进书里。'
      : id === 'pyro'
        ? '沿运河东岸走，在焰火铺挑选烟花。'
        : '沿镇上的暖色石板路，走到店门前。'
  return place(name, pos.x, pos.z, tip, 0, id === 'books' || id === 'pyro')
})

const ridgeTips: Record<string, string> = {
  星轨游乐园: '穿过小镇东侧的游乐园入口。',
  星环摩天轮: '从游乐园大门沿主路向东走，在西侧登车。',
  山谷过山车: '从摩天轮往东北，沿轨道找到登车站。',
  旋转木马: '在游乐园西北角的彩棚下挑选坐骑。',
  星糖碰碰车: '从摩天轮向西南走，在场地北侧上车。',
  气球射击: '沿着旋转木马向东走，去找彩色气球。',
  月镜迷宫: '游乐园西边，入口在迷宫北侧。',
  布丁幽灵宅: '穿过月镜迷宫旁的小路，前往乐园西南角。',
  流光漂流: '在碰碰车场地东边登船，穿过发光的水洞。',
  松林营地: '从勇气花园东南出口沿路往南。',
  星灯山索道: '在乐园北边的车站搭缆车上山。',
  半山木屋: '从松林东侧的两道台阶登上半山平台。',
  星瀑吊桥: '先走松林南侧的登山梯，从半山南面上桥。',
  山顶星树: '可在游乐园北边搭缆车，或沿半山阶梯上山。',
  雪橇坡: '上山后往东，在雪坡顶的出发台乘雪橇。',
  旧矿场: '从山脚西入口沿灯带下矿，或从镇上钟楼总站穿过矿道。',
  旧矿车: '从旧矿场向南，乘矿车穿过晶洞到地下星湖。',
  流光水晶洞: '从旧矿场向东走，下第一段台阶。',
  地下星湖: '从旧矿场向东下两段台阶，或乘坐旧矿车。',
  遗忘车站: '在乐园北侧搭列车，或沿地下星湖西边的通道向北。',
  山顶升降梯: '从遗忘车站向东走，乘升降梯直达山顶。',
}
export function underground(x: number, y: number, z: number) {
  return x >= 78 && x <= 122 && z >= 23 && z <= 55.5 && y < 8.6
}
const ridge = ridgeMarks.map(([name, x, z, , , y]) =>
  place(name, x, z, ridgeTips[name], y, ['山顶星树', '星环摩天轮', '星灯山索道', '山谷过山车'].includes(name))
)
const mineSite = ({ x, y, z }: Site) => underground(x, y ?? 0, z)
export const mineDoor = place('星晶矿洞', 77, 43, '从松林营地往东，走山腰亮着灯的拱门。', 4, true)
export const mine = district(
  '矿洞地下层',
  95,
  43,
  66,
  [
    place('西侧洞口', 77, 43, '向西回到山脚的松林，向东是旧矿场。', 4, true),
    ...ridge.filter(mineSite),
    place('列车隧道', 82, 55, '从车站西边的轨道旁向南走，通往游乐园。', 0),
  ],
  'mine'
)

const seaTips: Record<string, string> = {
  潮汐湾: '在海湾广场南侧出发，沿东栈道看海。',
  守岁灯塔: '从海湾广场南边的西栈道出发，在第一个岔口右转。',
  灯塔观景台: '在守岁灯塔里上楼，登上观景台校准透镜。',
  星帆号: '沿东栈道向南，在第二处分岔向东登船。',
  玻璃海廊: '沿西栈道一直向南走下台阶，进入玻璃长廊。',
  珊瑚遗迹: '从玻璃海廊下到海底，往西寻找珊瑚拱门。',
  月贝花园: '从东侧栈道沿台阶向西下到海底，再往北走。',
  水母森林: '从东侧栈道入海，到台阶东侧寻找水母灯。',
  登云长阶: '沿东栈道向南，在第一处分岔向东，走向高空。',
  晨钟云岛: '走上登云长阶，在望海台转向北，登上云岛。',
  流星天桥: '从晨钟云岛往南过桥，通往浮鲸空港。',
  浮鲸空港: '从晨钟云岛往南过桥，在东边登上飞船。',
  飞鱼跳台: '从浮鲸空港向西走，过小桥抵达跳台。',
  流金船埠: '沿海湾广场南边的东栈道走到底，向东乘船。',
}
const tide = tideMarks.map(([name, x, z, , , y]) => place(name, x, z, seaTips[name], y, y <= 0))
const clouds = skyMarks.map(([name, x, z, , , y]) => place(name, x, z, seaTips[name], y, true))
export const skyStair = clouds.find((a) => a.name === '登云长阶')!
export const sky = district(
  '云上航线',
  89,
  155,
  97,
  clouds.filter((a) => a.y !== 0),
  'sky'
)
export const reef = district(
  '潮汐湾海底',
  3,
  161,
  114,
  tide.filter((a) => (a.y ?? 0) < 0),
  'reef'
)
export const westStair = place('西侧入海阶梯', -18, 137, '从守岁灯塔东侧下到玻璃海廊。', 0)
export const eastStair = place('东侧入海阶梯', 20, 172, '沿东栈道走到星帆号南边，从台阶向西下海。', 0)
export const northFlight = place('瀑后石阶', 92, -21.97, '瀑后遗迹西侧，沿灯笼往南下到灯河码头。', 0)
export const southFlight = place('东岸石阶', 101, 13.24, '从峡谷石桥往东南走，沿石阶向北下到灯河。', 0)
export const grotto = district(
  '地下灯河',
  96.5,
  -5,
  49,
  [
    place('灯河码头', 94.38, -6.92, '在灯河西岸，去看看长阶底下的锦鲤灯。', grottoY, true),
    place('地心莲台', 96.5, 10.5, '沿灯河往南，过最后一座桥，唤醒莲花。', grottoY, true),
    place('拾光石窟', 96.46, -25.12, '从灯河码头过桥往北走，在石壁前许个愿。', grottoY, true),
    place('上行至瀑后遗迹', 92, -21.97, '从西岸中段的石阶底下往北上行。', 0),
    place('上行至峡谷石桥', 101, 13.24, '从东岸中段的石阶底下往南上行。', 0),
  ],
  'grotto'
)
export const districts = [
  district('初雪花园', 0, -10, 64, [
    place('花拱门', 0, 11.09, '穿过花园南端的拱门，越过连接小镇的桥。'),
    place('爱心广场', 0, 1, '花园中央的爱心广场适合相约看烟花。', 0, true),
    place('晚安小屋', 0, -27, '从广场向北，沿台阶走进小屋。', undefined, true),
    place('秘密阁楼', 5.34, -29.48, '从小屋西侧的木梯上到阁楼外廊，穿过阁楼找星图箱。', atticDeck),
    place('屋顶星台', -10.75, -19.82, '从小屋西侧向上，经过阁楼再从外廊登上最后一段木梯。', roofDeck),
    place('气球摊', -9.65, -1.3, '爱心广场的西侧有一家气球摊。'),
    place('露天大屏', 11.58, -2.7, '从广场往东走，到屏幕前的木台落座。'),
    place('花园木桥', 18.4, -8.4, '向东穿过木桥，进入勇气花园。'),
  ]),
  district('初雪松林', 0, -52, 46, [
    place('冬青温室', 7.3, -61, '过东边的溪桥，沿小径寻找玻璃温室。', 0, true),
    place('雪兔地洞', -10.2, -62, '沿小屋西侧进入松林，过西侧溪桥。', 0, true),
    place('松针溪', -10, pineStream, '西桥通往雪兔地洞，东桥通往冬青温室。'),
    place('地窖入口', cellarEnd, -41, '沿松林东边的小径，找向西下去的台阶。', 0),
    place('岁末储藏室', 0.23, -42.28, '从松林东边的台阶向西下到地窖，找到果酱。', -cellarDepth),
  ]),
  district('月铃坡', -50, -8, 64, [
    place('月牙亭', -35, -10.68, '从花园西侧的桥走上月铃坡，再往北。'),
    place('风车山脊', -69, -2, '从月铃坡西北侧上山，沿栈道走到风车旁。', millTop, true),
    place('月相天文台', -61, -23, '走月铃坡西北的登山梯，沿山脊向北。', millTop, true),
    place('追风雪道', -73, 1, '在风车西南侧穿上滑雪板，沿旗门下山。', millTop),
    place('云海栈桥', -72, -12, '走上风车山脊，往西北穿过云海。', millTop),
  ]),
  district('勇气花园', 46, 0, 51, [
    place('古树花环', 40, -2, '向东过木桥，去环形小径围绕的古树旁。'),
    place('勇气之花', 47, -9.736, '在古树东北侧的花圃里寻找它。'),
    place('石桥', 52, 1, '从古树向东过溪，通往果树和风铃。'),
    place('五色风铃', 59.12, 5.46, '从石桥向东南走，找到风铃。'),
    place('苹果树', 60.53, -2.73, '过石桥，沿东岸向北走。'),
  ]),
  district('萤火峡谷', 86, -6, 54, [
    place('树冠邮局', 76, -9, '从勇气花园往东走，上到西岸树冠。', treeTop, true),
    place('星索吊桥', 86, -9, '登上树冠，在两座树屋之间过桥。', treeTop),
    place('萤火树屋', 96, -9, '走过星索吊桥，到河东岸的树屋。', treeTop),
    place('瀑后遗迹', 96, -21, '沿东岸向北，寻找水帘后的遗迹。', 0, true),
    place('峡谷石桥', 86, 8.8, '沿南侧石桥过河，两岸都能通行。', 0),
    northFlight,
    southFlight,
  ]),
  grotto,
  district('迎新小镇', 0, 52, 124, [
    ...bay.filter((a) => a.z < 86),
    ...shops,
    place('迎新钟楼', 0, origins.town.z - TOWER.z, '从北面进钟楼，沿楼梯登上观景台。', undefined, true),
    place('小镇喷泉', 0, origins.town.z, '从初雪花园正南方的入口沿石板路走。'),
  ]),
  district(
    '海湾广场',
    -3,
    100,
    108,
    bay.filter((a) => a.z >= 86)
  ),
  district('星灯山', 90, 43, 78, [mineDoor, ...ridge.filter((a) => !mineSite(a) && a.z < 64)]),
  district('星轨游乐园', 90, 90, 79, [
    ...ridge.filter((a) => a.z >= 64),
    place('列车站台', 87, 72, '在乐园北边坐列车，穿过山腹抵达遗忘车站。', 0),
  ]),
  mine,
  district('潮汐湾', 9, 157, 133, [
    ...tide.filter((a) => (a.y ?? 0) >= 0),
    ...clouds.filter((a) => a.y === 0),
    westStair,
    eastStair,
  ]),
  reef,
  sky,
]
