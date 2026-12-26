import type { SceneRead, Transaction } from './core/timeline.ts'
import type { Outcome, SceneEvent } from './core/scene-events.ts'
import { isRide, rideDocks } from './rides.ts'

export const balloons = ['ridgeBalloon1', 'ridgeBalloon2', 'ridgeBalloon3', 'ridgeBalloon4', 'ridgeBalloon5']
export const prisms = ['ridgePrism1', 'ridgePrism2', 'ridgePrism3']
const shared = new Set([
  ...balloons,
  ...prisms,
  'ridgeRange',
  'ridgeTicket',
  'ridgeMirror',
  'ridgeGhost',
  'ridgeFire',
  'ridgeCabin',
  'ridgeWhistle',
  'ridgeLake',
  'ridgeSummit',
])
export const aligned = (s: SceneRead) => prisms.every((id, i) => s.count(id) % 4 === i + 1)
export function ridgeScope(id: string) {
  if (shared.has(id)) return 'scene' as const
  if (isRide(id) || id === 'ridgeStation') return 'personal' as const
}

export function ridgeDecide(tx: Transaction, id: string): Outcome | undefined {
  if (!ridgeScope(id)) return
  tx.tick(id)
  if (id === 'ridgeRange') {
    for (const key of [...balloons, 'ridgePerfect']) tx.write(key, null)
  }
  if (balloons.includes(id)) {
    if (tx.count(id) > 1) return 'repeat'
    if (balloons.some((key) => !tx.count(key))) return 'hit'
    tx.tick('ridgePerfect')
    return 'win'
  }
  if ((prisms.includes(id) || id === 'ridgeSummit') && aligned(tx)) {
    tx.tick('ridgeIllumination')
    return 'win'
  }
  return 'ok'
}

export function ridgeRelated(id: string, key: string) {
  if (!ridgeScope(id)) return false
  if (key === id) return true
  if (id === 'ridgeRange') return balloons.includes(key) || key === 'ridgePerfect'
  if (balloons.includes(id)) return key === 'ridgePerfect'
  return (prisms.includes(id) || id === 'ridgeSummit') && key === 'ridgeIllumination'
}

export function ridgeReply(s: SceneRead, event: SceneEvent): [string, string, string] | undefined {
  const { target: id, outcome } = event
  if (isRide(id)) {
    const hint =
      id === 'ridgeBumper'
        ? '朝想去的方向移动，碰碰场上的小伙伴！'
        : id === 'ridgeSled'
          ? '左右移动可以微调滑行方向。'
          : '环顾四周，试试拿起相机。'
    return [rideDocks[id].title, hint + '再次互动或跳跃可回到站台。', 'heart']
  }
  if (balloons.includes(id)) {
    const score = balloons.filter((k) => s.count(k) > 0).length
    return [
      '星糖射击',
      score === 5
        ? '五只气球都变成了糖果！回到取球台就能再来一局。'
        : (outcome === 'repeat' ? '这只气球已经打中了。' : '啪！') + ' 已击破 ' + score + ' / 5',
      'balloons',
    ]
  }
  if (prisms.includes(id) || id === 'ridgeSummit') {
    if (outcome === 'win')
      return ['点亮星轨', '星光沿山脊向远方跑去。回到山顶星树下，还能再看一次。', 'firework']
    if (id === 'ridgeSummit')
      return ['山顶星树', '树根连着一座水晶洞。到东边的升降梯下到遗忘车站，顺着蓝灯去转动三枚棱镜。', 'moon']
    const i = prisms.indexOf(id)
    const n = s.count(id) % 4
    const count = prisms.filter((k, j) => s.count(k) % 4 === j + 1).length
    const direction = ['北', '东', '南', '西']
    return [
      ['粉晶', '蓝晶', '紫晶'][i] + '棱镜  ·  ' + count + ' / 3',
      '光束朝' +
        direction[n] +
        '。' +
        (n === i + 1 ? '星星亮了，去找下一枚吧！' : '继续转到' + direction[i + 1] + '边的金星。'),
      'moon',
    ]
  }
  switch (id) {
    case 'ridgeTicket':
      return [
        '星轨游乐园',
        '取好一张星星票！北边是旋转木马和登山索道，南边有幽灵宅、迷宫和漂流。每个站台都可以直接上车。',
        'heart',
      ]
    case 'ridgeMirror':
      return ['镜子背面', '你发现了月亮留下的后门。沿着空心星的反方向走，就能从另一边出去。', 'moon']
    case 'ridgeGhost':
      return ['布丁幽灵宅', '布丁只想在沙发上打个盹，可沙发和茶几都开始跳舞了。', 'rabbit']
    case 'ridgeFire':
      return [
        '松果篝火',
        '投进一颗松果，火星像一小群萤火虫。沿北面的暖色小灯走，藏着一条登山小路。',
        'firework',
      ]
    case 'ridgeCabin':
      return ['半山木屋', '小屋升起了炊烟。过了南边的吊桥，沿着山路就能走到星树下面。', 'cake']
    case 'ridgeWhistle':
      return ['末班车的汽笛', '没有目的地的火车，开往童年最热闹的一站。去站台上坐坐吧。', 'bell']
    case 'ridgeLake':
      return ['地下星湖', '轻敲一下水面。那一大片星星怎么游起来了？', 'moon']
    case 'ridgeRange':
      return ['星糖射击', '瞄准五只气球投雪球。打中后会变成糖果，重新互动就能再玩一轮。', 'balloons']
    case 'ridgeStation':
      return ['旧矿道', '穿过这条矿道，就回到镇上的车站了。', 'bell']
  }
}
