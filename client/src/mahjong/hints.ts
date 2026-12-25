import type { Table, Action, Wait } from './protocol.ts'
import { tile, tileName, face } from './tiles.ts'

export function waitingAfter(options: Action[], index: number) {
  const c = options[index]
  if (!c || (c.kind !== 'discard' && c.kind !== 'riichi')) return null
  const a = options.find((d) => d.kind === 'discard' && d.tile === c.tile)
  if (a?.kind !== 'discard' || !a.info) return []
  // Declaring riichi supplies a yaku, but never cancels furiten.
  return c.kind === 'riichi' ? a.info.map(([k, n, f]): Wait => [k, n, f | 3]) : a.info
}

export function waitPanel(waits: Wait[], title: string, current: number | null = null) {
  if (!waits?.length) return ''
  const f = waits[0][2]
  const cause = [
    f & 4 && '舍牌振听 · 改听且不再含自己打过的牌后解除',
    f & 8 && '同巡振听 · 下次摸牌解除',
    f & 16 && '立直振听 · 本局只能自摸',
    waits.some((w) => w[2] & 32) && '暗杠仅国士无双能抢',
    waits.some((w) => !(w[2] & 3)) && '牌形成立但缺役，宝牌不能单独作役',
  ]
    .filter(Boolean)
    .join('　')
  return `<div class="mj-insight">
    <header>${title} <small>未见张数 · 含牌山及他家暗牌</small></header>
    <div>${waits
      .map(([k, n, mask]) => {
        const legal = mask & 1 && !(mask & 60)
        return `<span class="${current !== null && face(current) === k ? 'present' : ''} ${legal ? 'ron' : mask & 2 ? 'draw' : 'none'}">
         ${tile(k)}<span>未见 ${n}<b>${legal ? '可荣和' : mask & 2 ? '仅自摸' : mask & 32 ? '不可抢' : '当前无役'}</b></span>
       </span>`
      })
      .join('')}</div>
    ${cause ? `<footer>${cause}</footer>` : ''}
  </div>`
}

export function hint(t: Table, index: number) {
  const p = t.play!,
    c = p.choices[index]
  if (!c) return ''
  if (c.kind === 'discard' || c.kind === 'riichi') {
    const waits = waitingAfter(p.choices, index)
    if (!waits?.length) return ''
    const hand = p.hands[t.self]
    const low =
      c.kind === 'discard' &&
      t.seats[t.self]!.points < 1000 &&
      !hand.riichi &&
      hand.melds.every((m) => m.kind === 'closed')
    return (
      waitPanel(waits, (c.kind === 'riichi' ? '立直打 ' : '打 ') + tileName(c.tile)) +
      (low ? '<div>持点不足 1,000，不能立直。</div>' : '')
    )
  }
  if (c.kind === 'chi' || c.kind === 'pon' || c.kind === 'kan') {
    const closed = p.hands[t.self].melds.every((m) => m.kind === 'closed')
    const k = face(p.claim!)
    const honor =
      c.kind !== 'chi' &&
      (k >= 31 || k === 27 + (Math.floor(t.round / 4) % 4) || k === 27 + ((t.self - t.dealer + 4) % 4))
    return `<div class="mj-call-advice">${closed ? '副露后不能立直、平和或门清自摸。' : '已有副露。'}${honor ? '此组可作役牌，仍需完成和牌牌形。' : c.kind === 'chi' ? '可留意三色同顺、一气通贯或染手。' : '可留意对对和、役牌或染手。'}<br>吃碰后不得立即打回同牌，吃牌还受换吃限制。</div>`
  }
  return c.kind === 'pass' && p.choices.some((o) => o.kind === 'ron')
    ? p.hands[t.self].riichi
      ? '放过荣和后本局只能自摸'
      : '放过荣和将振听至下次摸牌'
    : ''
}
