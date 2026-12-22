import type { Motion } from './district.ts'
import type { Game } from './game.ts'
import type { Action } from './blocks.ts'

export const tune = [1, 3, 5, 3, 2] as const
export const pitches = [392, 440, 493.88, 587.33, 659.255]
export const pads = ['tone1', 'tone2', 'tone3', 'tone4', 'tone5']
export const targets = ['target1', 'target2', 'target3']

export function resetRange(m: Motion) {
  for (const id of [...targets, 'bullseye']) m.events.delete(id)
}
export function strike(m: Motion, id: string) {
  if (targets.includes(id)) {
    const score = targets.filter((k) => m.state.count(k) > 0).length
    if (score === 3) {
      if (!m.state.count('bullseye')) m.trigger('bullseye')
      return '三靶全中！靠近摊位按 E 再来一轮'
    }
    return '雪花靶  ' + score + ' / 3  ·  再试试没亮的靶子'
  }
  if (!pads.includes(id)) return ''
  const note = pads.indexOf(id) + 1
  const i = m.state.count('phrase')
  const step = note === tune[i] ? i + 1 : note === tune[0] ? 1 : 0
  m.events.set('phrase', { time: m.state.t, n: step === tune.length ? 0 : step })
  if (step === tune.length) {
    m.trigger('tuneWin')
    return '五音都对了，听花丛里的回声！'
  }
  return '花园五音  ·  ' + tune.map((n, i) => (i < step ? '◆' : n)).join('  ')
}

const wishes = [
  ['初晴', '第一缕阳光会落在你最喜欢的那扇窗上。'],
  ['顺风', '等风来的时候，记得把纸飞机带上。'],
  ['相逢', '留一张空椅子吧。有人正沿着雪地里的脚印走来。'],
  ['小满', '热可可要留一点空，才装得下棉花糖。'],
  ['星河', '今晚路过月铃坡的时候，抬头看看。'],
]
export function fairTalk(g: Game, a: Action, n: number): [string, string, string] | undefined {
  switch (a.id) {
    case 'range':
      resetRange(g.motion)
      g.pack.equip('snowball')
      return ['雪花靶场', '雪球拿好啦。往后退几步，对准三块靶子按 R 或右键。手持礼炮也可以试试。', 'snowball']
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
