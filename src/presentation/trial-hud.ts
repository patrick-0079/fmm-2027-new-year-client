import type { Game } from '../game.ts'
import { parcels, buds, litBuds, focusDuration } from '../core/trials.ts'
import { targets, rangeSpot } from '../core/hoops.ts'
import { isLauncher } from '../core/items.ts'

function instruction(g: Game, touch: boolean) {
  const { zone, pos: p, trail, focus, pack } = g
  if (zone === 'town') {
    const start = parcels[0].world
    if (!trail.current && Math.hypot(p.x - start.x, p.z - start.z) > 3.5) return
    const count = trail.current
    const note =
      count === parcels.length
        ? '九星连成！回到起点可以重玩'
        : count
          ? (touch ? '跳跃' : '空格跳跃') + ' · 落在下一颗星的礼盒上'
          : '踩上第一颗星开始'
    return ['雪夜踏星  ' + count + ' / ' + parcels.length, note]
  }
  if (
    zone === 'garden' &&
    (pack.hand === 'snowball' || isLauncher(pack.hand)) &&
    Math.hypot(p.x - rangeSpot.x, p.z - rangeSpot.z) < 5.85
  ) {
    const count = targets.filter((k) => g.session.scenes.garden.count(k) > 0).length
    return [
      '飞雪穿环  ' + count + ' / ' + targets.length,
      count === targets.length ? '到取球台再来一轮' : (touch ? '使用' : 'Q / 右键') + ' · 退到金圈，瞄准环心',
    ]
  }
  const b = focus.near
  if (zone !== 'courage' || !b || g.seated) return
  const s = g.session.scenes.courage,
    n = litBuds(s)
  const cam = pack.hand === 'camera'
  if (n === buds.length || s.count(b.key)) {
    if (!cam || s.age(b.key) > 3.36) return
    return [
      '借景寻星  ' + n + ' / ' + buds.length,
      n === buds.length ? '抬头看古树南边的星河' : b.name + '花开了！',
    ]
  }
  const d = Math.hypot(p.x - b.star.x, p.z - b.star.z)
  if (!cam && d > 7.8) return
  return [
    '借景寻星  ' + n + ' / ' + buds.length,
    !cam
      ? (touch ? '拿起相机' : 'P 拿起相机') + ' · 寻找雪地标记'
      : g.tripod.placed
        ? touch
          ? '收起三脚架'
          : 'U 收起三脚架'
        : g.selfie
          ? touch
            ? '退出自拍'
            : 'T 退出自拍'
          : focus.held
            ? '对齐了，稳住…'
            : !g.first
              ? touch
                ? '切换到第一人称更容易'
                : 'V 切到第一人称更容易'
              : d < 4.72
                ? '顺脚印后退，找相机图案'
                : '移动视点，让星星落在环心',
  ]
}

// A single contextual cue; never opens a modal or intercepts input.
export function trialHud(g: Game, root: HTMLElement) {
  const name = root.querySelector('strong')!,
    tip = root.querySelector('span')!
  const touch = document.body.classList.contains('touch')
  return () => {
    const info = instruction(g, touch)
    if (root.hidden === !!info) root.hidden = !info
    if (!info) return
    if (name.textContent !== info[0]) name.textContent = info[0]
    if (tip.textContent !== info[1]) tip.textContent = info[1]
    const value = Math.round((100 * g.focus.held) / focusDuration) + '%'
    if (root.style.getPropertyValue('--lock') !== value) root.style.setProperty('--lock', value)
  }
}
