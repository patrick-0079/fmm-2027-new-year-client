import { scoreText, type Reply } from './activities.ts'
import { response } from './responses.ts'
import type { Game } from '../game.ts'
import type { GardenSound } from '../audio.ts'

type Hud = {
  say: (...words: Reply) => void
  tip: (text: string) => void
  visit: (id: string) => void
  wardrobe: () => void
  refresh: () => void
  pickup: () => void
}
// This is the only scene-event subscriber that needs the HUD. The same
// accepted result can be observed without a browser or without audio.
export function feedback(g: Game, audio: GardenSound, hud: Hud) {
  return g.session.subscribe(({ actor, event: e }) => {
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
      if (e.type === 'interact') {
        hud.refresh()
        const lines = response(g, state, e)
        if (lines) hud.say(...lines)
      } else if (id.startsWith('snow')) hud.tip('啪嗒！雪人换了条围巾')
      else if (id === 'apple') hud.tip('小心，苹果落下来啦')
      const score = scoreText(state, e)
      if (score) hud.tip(score)
      return
    }
    if (!mine) return
    switch (e.type) {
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
        hud.tip('按移动键或再次互动即可起身')
        break
      case 'use':
        audio.action(e.item === 'sparkler' ? 'sparks' : 'dress')
        if (e.item === 'lantern') hud.tip(g.lamp ? '点亮了提灯' : '提灯已熄灭')
        break
      case 'shell':
        audio.action('shell')
        hud.tip(g.away ? '听，点点浮光在往水母的方向走' : '贴近海螺，能听见花海远处的潮声')
        break
      case 'collect':
        hud.pickup()
        break
      case 'collection':
        if (e.category === 'stamps') hud.visit(e.id)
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
