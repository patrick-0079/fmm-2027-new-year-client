import {
  activityIds,
  buds,
  stamps,
  stampFor,
  litBuds,
  pads,
  targets,
  type SceneEvent,
} from '../core/scene-events.ts'
import type { SceneRead } from '../core/timeline.ts'
export type Reply = [string, string, string]
export function scoreText(s: SceneRead, event: SceneEvent) {
  const id = event.target
  if (targets.includes(id)) {
    const score = targets.filter((k) => s.count(k) > 0).length
    if (event.outcome === 'repeat') return '这圈已经亮了，试试下一圈'
    return score === 3 ? '三环全亮！到取球台按 E 再来一轮' : '飞雪穿环  ' + score + ' / 3  ·  试试还没亮的环'
  }
  if (pads.includes(id))
    return '冬日风铃  ·  ' + ['宫', '商', '角', '徵', '羽'][pads.indexOf(id)] + '  ·  雪球也能敲响风铃'
  if (event.type === 'align') {
    const next = buds.find((b) => !s.count(b.key))
    if (!next) return '三色花灯全开！抬头看古树南侧的星河，到观星台可再次点亮'
    return '借景寻星  ' + litBuds(s) + ' / 3  ·  下一盏「' + next.name + '」在' + next.hint
  }
  return ''
}
export function activityText(s: SceneRead, event: SceneEvent): Reply | undefined {
  const id = event.target
  if (!activityIds.has(id)) return
  const n = s.count(id)
  if (event.outcome === 'wait') return ['栗子烤炉', '面团正在鼓起来。炉灯变成金色再按 E 出炉。', 'cake']
  const on = !!(n % 2)
  switch (id) {
    case 'oven':
      return [
        '栗子烤炉',
        on
          ? '面包进炉了！等上方的炉灯亮起，再按 E 取出。'
          : '刚出炉的栗子包，趁热分给朋友吧。按 E 可以再烤一盘。',
        'cake',
      ]
    case 'trailGuide':
      return [
        '雪夜踏星',
        '店外通往钟楼的小路上有一串礼盒。踩上第一颗星，朝金星跳，看看多久能爬上最高处。',
        'firework',
      ]
    case 'arrange':
      return [
        '冬日花台',
        [
          '山茶和白梅，像窗台上的一点胭脂。',
          '向日葵和雏菊，给冬天借一点阳光。',
          '蓝铃和紫罗兰，花束里藏了一片夜色。',
        ][(n - 1) % 3] + ' 再按 E 换花材。',
        'flower',
      ]
    case 'imprint': {
      const [icon, name] = stamps[stampFor(s)!]
      return [
        '纪念戳台',
        '印好了「' + name + '」。下一张贺卡会用这枚邮票，去柜台写几句吧。再按 E 换图案。',
        icon,
      ]
    }
    case 'loom':
      return [
        '织花机',
        '梭子一过，织出了「' + ['梅子格纹', '晴空星屑', '暖橙菱花'][(n - 1) % 3] + '」。再按 E 换一匹。',
        'coat',
      ]
    case 'popup':
      return [
        '雪国立体书',
        [
          '第一页，雪夜里有一座始终亮着灯的小屋。',
          '第二页，一棵小树把星星举到了天上。',
          '最后一页，一只小鲸鱼从天空游进了梦里。',
        ][(n - 1) % 3] + ' 再按 E 翻页。',
        'book',
      ]
    case 'capsule':
      return [
        '雪兔扭蛋机',
        '扭出了一只' + ['桃花兔', '薄荷熊', '柠檬猫'][(n - 1) % 3] + '！再按 E 试试别的颜色。',
        'rabbit',
      ]
    case 'vinyl':
      return [
        '黑胶唱机',
        '正在播放「' + ['烛光小步舞', '蓝雪回旋曲', '烟花散场后'][(n - 1) % 3] + '」。再按 E 换一首。',
        'moon',
      ]
    case 'projector':
      return ['星空灯', on ? '抬头，屋梁下多了一片旋转的星空。按 E 关灯。' : '星星睡回了小玻璃球里。', 'moon']
    case 'photoLights':
      return [
        '团圆合照',
        on
          ? '两侧的星灯亮了。站到广场的金星上，第三人称按 U 架起相机，站好后按 P 拍照。再按 E 熄灯。'
          : '收起了合照灯饰，按 E 可以重新点亮。',
        'firework',
      ]
    case 'skyLantern':
      return ['放飞心愿', '第 ' + n + ' 盏灯向钟楼飘去了。还可以从观景台找找它。', 'moon']
    case 'drum':
      return [
        '迎春鼓',
        n % 4 === 0 ? '咚！四面鼓纹都亮了，抬头看看彩带。' : '咚！敲满四下，唤醒彩带。  ' + (n % 4) + ' / 4',
        'firework',
      ]
    case 'wheel':
      return [
        '溪边水车',
        on ? '水闸开了。去桥北岸边放一只莲灯，试试看水流的方向。' : '水车慢慢停下了，溪水也缓了下来。',
        'flower',
      ]
    case 'lotus':
      return [
        '溪上莲灯',
        s.count('wheel') % 2
          ? '顺着水车送来的急流，莲灯很快就会穿过石桥。'
          : '小灯顺着溪流慢慢漂走了。对岸有座可以开动的水车。',
        'flower',
      ]
    case 'constellation':
      if (litBuds(s) === buds.length) {
        return ['勇气星河', '三盏花灯正一起发光。抬头看星河！到花灯前按 E 可以重玩。', 'moon']
      }
  }
  const bud = buds.find((b) => b.id === id)
  const next = buds.find((b) => !s.count(b.key))
  if (!next) return ['借景寻星', '三色花灯都亮了。在任意花灯旁按 E 重新开始。', 'moon']
  if (bud && !s.count(bud.key))
    return [
      bud.name + '花灯',
      '拿好相机，顺着脚印退到雪地上的相机图案，让光环套住星星，稳住片刻。按 V 可切到第一人称。',
      'flower',
    ]
  return [
    '借景寻星',
    '「' + next.name + '」在' + next.hint + '。到雪地的相机标记处，把近处的光环与远处的星星对齐。',
    'flower',
  ]
}

const wishes = [
  ['初晴', '第一缕阳光会落在你最喜欢的那扇窗上。'],
  ['顺风', '等风来的时候，记得把纸飞机带上。'],
  ['相逢', '留一张空椅子吧。有人正沿着雪地里的脚印走来。'],
  ['小满', '热可可要留一点空，才装得下棉花糖。'],
  ['星河', '今晚路过月铃坡的时候，抬头看看。'],
]
export function fairTalk(id: string, n: number): [string, string, string] | undefined {
  switch (id) {
    case 'range':
      return [
        '飞雪穿环',
        '退到雪地的金圈附近，对准环心按 Q 或右键扔雪球。离开两步以上，穿过空心才算。',
        'snowball',
      ]
    case 'musicbox':
      return ['雪兔八音盒', '发条拧了半圈。两只小兔子在唱片上，滑完了今年最后一支圆舞曲。', 'rabbit']
    case 'cocoa':
      return [
        '热可可小车',
        [
          '这杯浮着一块心形棉花糖。捧一会儿，指尖就暖了。',
          '多放了一点肉桂。杯子边上挂着一根薄荷糖杖。',
          '烤棉花糖在杯沿转了一圈，沉下去，又浮起来了。',
        ][(n - 1) % 3],
        'heart',
      ]
    case 'fortune': {
      const [name, text] = wishes[(n - 1) % wishes.length]
      return ['新年签 · ' + name, text, 'letter']
    }
    case 'windmill':
      return ['迎风的花', '把手放开，花瓣就跟着风跑了。再拨一次，它会往另一边转。', 'flower']
    case 'telescope':
      return ['寻星镜', '镜头尽头有一座会游动的小岛。抬头，找找它的尾巴。', 'moon']
    case 'firefly':
      return ['萤火罐', '瓶盖轻轻一响。几粒小小的光会陪你走一段路。', 'moon']
  }
}
