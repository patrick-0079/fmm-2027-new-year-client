import { isLantern, isTrinket } from '../core/items.ts'
const fortunes = [
  '新芽 · 想做的事，今天就种下第一颗种子',
  '顺风 · 一路有好天气，也有等你回家的人',
  '相遇 · 拐过下个街角，会遇到聊得来的朋友',
  '小满 · 多睡个好觉，醒来正好下第一场雪',
  '有信 · 惦记的人也正在想你',
  '春来 · 去年没开的花，今年会开',
  '长乐 · 忙也有空，闲也有趣',
  '如愿 · 悄悄许过的愿望，正在路上',
  '灯火 · 走得再远，也有一盏灯为你亮着',
  '团圆 · 热汤上桌的时候，大家都在',
]
import { scoreText, type Reply } from './activities.ts'
import { accessoryReply, response } from './responses.ts'
import type { Game } from '../game.ts'
import type { GardenSound } from '../audio.ts'

type Hud = {
  say: (...words: Reply) => void
  tip: (text: string) => void
  wardrobe: () => void
  refresh: () => void
  pickup: () => void
}
// This is the only scene-event subscriber that needs the HUD. The same
// accepted result can be observed without a browser or without audio.
export function feedback(g: Game, audio: GardenSound, hud: Hud) {
  return g.session.subscribe(({ actor, event: e, at }) => {
    const mine = actor === g.session.actor
    if (e.type === 'interact' || e.type === 'impact' || e.type === 'align') {
      const id = e.target
      const state = g.session.scenes[e.zone]
      const a = e.zone === 'meadow' ? g.build.actions.find((q) => q.id === id) : g.play.catalog.target(id)
      const visible = g.away === (e.zone === 'meadow')
      if (a && visible && (mine || Math.hypot(a.x - g.pos.x, a.z - g.pos.z) < 24)) {
        if (e.outcome !== 'wait') g.details.start(a, g.time)
        audio.action(id, e.outcome === 'win', state)
      }
      if (!mine) return
      if (e.type === 'interact' || (e.type === 'impact' && e.zone === 'ridge')) {
        hud.refresh()
        const lines = response(g, state, e)
        if (lines) hud.say(...lines)
      } else if (id.startsWith('snow')) hud.tip('啪嗒！雪人换了条围巾')
      else if (id === 'apple') hud.tip('小心，苹果落下来啦')
      const score = scoreText(state, e)
      if (score) hud.tip(score)
      return
    }
    if (e.type === 'use' && isTrinket(e.item)) {
      if (mine) {
        audio.toy(e.item === 'drum' ? 'thump' : 'shake', 0.146, 0.98)
        if (e.item === 'sticks') hud.tip('新年签 · ' + fortunes[Math.floor(at / 157) % fortunes.length])
      } else if (!g.away) {
        const other = g.session.roster.get(actor)?.pose?.pose
        if (other) {
          const d = Math.hypot(other.x - g.pos.x, other.z - g.pos.z)
          if (d < 15) audio.toy(e.item === 'drum' ? 'thump' : 'shake', 0, 0.68 * (1 - d / 15), true)
        }
      }
      return
    }
    if (!mine) return
    switch (e.type) {
      case 'accessory':
        hud.refresh()
        hud.say(...accessoryReply(g, e.target))
        break
      case 'challenge':
        if (e.game === 'trail') {
          if (e.phase !== 'reset') audio.action('stepStar' + e.current, e.phase === 'finish')
          if (e.phase === 'finish')
            hud.tip(
              '九星连成了！用时 ' +
                (e.elapsedMs! / 1000).toFixed(2) +
                ' 秒 · 最快 ' +
                (e.bestMs! / 1000).toFixed(2) +
                ' 秒'
            )
          if (e.phase === 'reset') hud.tip('回到第一颗星，随时再出发')
        }
        break
      case 'sit':
        if (g.rides?.active) {
          const name = g.rides.active
          hud.tip(
            name === 'hillSki'
              ? '左右转向，前推加速，后拉减速，穿过七道旗门'
              : name === 'ridgeBumper'
                ? '用方向控制碰碰车，互动或跳跃下车'
                : name === 'ridgeSled'
                  ? '左右控制雪橇，互动或跳跃下车'
                  : '可以转头拍照，再次互动或跳跃下车'
          )
        } else hud.tip('按移动键或再次互动即可起身')
        break
      case 'use':
        audio.action(e.item === 'sparkler' ? 'sparks' : 'dress')
        if (isLantern(e.item)) hud.tip(g.lamp ? '点亮了' + g.pack.name(e.item) : '提灯已熄灭')
        break
      case 'shell':
        audio.action('shell')
        hud.tip(g.away ? '听，点点浮光在往水母的方向走' : '贴近海螺，能听见花海远处的潮声')
        break
      case 'collect':
        hud.pickup()
        break
      case 'collection':
        if (e.category === 'rewards' && g.pack.temporary) {
          const source = { clip: 'gift', crown: 'wreath', flowers: 'florist', helium: 'balloons' }[e.id]
          if (g.play.visitOnly(source)) {
            audio.action('stepStar1')
            hud.tip(
              '记下了到访纪念 · ' +
                { clip: '星星发饰', crown: '七色花环', flowers: '冬日雏菊', helium: '绵云气球' }[e.id]
            )
          }
        }
        break
      case 'wardrobe':
        hud.wardrobe()
        break
    }
  })
}
