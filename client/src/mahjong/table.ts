import { seatStatus } from '../tables/protocol.ts'
import { modes, roundName, wind, type Table, type Meld } from './protocol.ts'
import { back, dora, face, fox, tile, tileName, tiles } from './tiles.ts'
import { escape } from '../tables/panels.ts'

const labels = {
  tsumo: '自摸',
  ron: '荣和',
  abort: '九种九牌',
  closed: '暗杠',
  added: '加杠',
  kan: '杠',
  pon: '碰',
  chi: '吃',
  pass: '过',
  riichi: '立直',
  discard: '打出',
}
import { listen, waitingAfter, hint } from './hints.ts'
export { waitingAfter, hint }

function meld(m: Meld, who: number) {
  if (m.kind === 'closed')
    return `<span class="mj-meld">${
      back +
      tiles(
        m.tiles
          .filter((t) => t >= 34)
          .concat(m.tiles.filter((t) => t < 34))
          .slice(0, 2)
      ) +
      back
    }</span>`
  const rest = m.tiles.slice()
  rest.splice(rest.indexOf(m.called), 1)
  const index = m.kind === 'chi' ? 0 : [0, rest.length, 1, 0][(m.from - who + 4) % 4]
  const marks = rest.map((t) => tile(t))
  marks.splice(index, 0, tile(m.called, 'called'))
  return `<span class="mj-meld">${marks.join('')}</span>`
}
function acts(t: Table, riichi: boolean) {
  const p = t.play!,
    options = p.choices
  if (riichi) return '<button type="button" data-mj="cancel-riichi">取消立直</button>'
  let shown = false
  return options
    .map((c, i) => {
      if (c.kind === 'discard') return ''
      if (c.kind === 'riichi') {
        if (shown) return ''
        shown = true
        return '<button type="button" data-mj="riichi" class="mj-gold">立直</button>'
      }
      return `<button type="button" data-choice="${i}" class="mj-call ${c.kind}">${labels[c.kind]}${'tiles' in c ? tiles(c.tiles) : 'tile' in c ? tile(c.tile) : ''}</button>`
    })
    .join('')
}
function info(t: Table, i: number) {
  const p = t.play!,
    s = t.seats[i]!,
    rel = (i + 4 - t.self) % 4
  const tag = seatStatus(s) || (p.hands[i].riichi ? '立直' : '')
  return `<div class="mj-person side${rel} ${p.turn === i ? 'active' : ''}">
 ${fox(i)}<div><strong>${escape(s.name)}</strong><b>${s.points}</b></div><span class="mj-wind ${i === t.dealer ? 'east' : ''}">${wind(i, t.dealer)}</span>
 ${tag ? `<small>${tag}</small>` : ''}</div>`
}
function side(t: Table, i: number) {
  const p = t.play!,
    h = p.hands[i],
    rel = (i + 4 - t.self) % 4
  const river = h.river.filter((r) => !r.taken)
  const latest = p.event?.seat === i && ['出牌', '立直'].includes(p.event.kind)
  return (
    info(t, i) +
    `
 <div class="mj-direction side${rel}">
 <div class="mj-river ${river.length > 24 ? 'very-long' : river.length > 18 ? 'long' : ''}">${river.map((r, j) => tile(r.tile, (r.side ? 'sideways ' : '') + (latest && j === river.length - 1 ? 'last' : '') + (rel === 0 && p.waitInfo?.some((w) => w[2] & 4 && w[0] === face(r.tile)) ? ' blocks-ron' : ''))).join('')}</div>
 ${rel ? `<div class="mj-far">${back.repeat(h.count)}${h.melds.map((m) => meld(m, i)).join('')}</div>` : ''}</div>`
  )
}
function palm(t: Table, riichi: boolean) {
  const p = t.play!,
    h = p.hands[t.self]
  const options = p.choices
  return `<div class="mj-hand ${options.length ? 'acting' : ''}">${p.tiles
    .map((tileId, j) => {
      const selected = options.findIndex(
        (c) => c.kind === (riichi ? 'riichi' : 'discard') && 'tile' in c && c.tile === tileId
      )
      const drawn = p.draw !== null && j === p.tiles.length - 1
      const allowed = selected >= 0 && (!h.riichi || drawn)
      const bonus = p.dora.some((t) => dora(t) === face(tileId))
      return `<button type="button" class="mj-pocket ${drawn ? 'drawn' : ''} ${riichi && allowed ? 'lit' : ''}" ${allowed ? `data-choice="${selected}"` : `aria-disabled="true" tabindex="-1" title="${riichi ? '打出这张不能立直' : !options.length ? '等待轮到你出牌' : h.riichi ? '立直后只能摸切' : '吃碰后不能立即打出同牌或换吃牌'}"`} aria-label="${escape((allowed ? (riichi ? '立直打出' : '打出') : '') + tileName(tileId))}">${tile(tileId, bonus ? 'bonus' : '')}</button>`
    })
    .join('')}${h.melds.map((m) => meld(m, t.self)).join('')}</div>`
}
export function board(t: Table, riichi: boolean, expanded = false) {
  const p = t.play!,
    my = p.choices.length > 0,
    mine = p.turn === t.self
  const main = riichi
    ? '选择立直要打出的牌'
    : p.claim !== null
      ? my
        ? '请选择操作'
        : '等待响应'
      : mine
        ? '轮到你出牌'
        : escape(t.seats[p.turn]!.name) + ' 出牌中'
  const current = p.event
  const clock = '<b class="mj-timer"></b>'
  const waiting = p.waits.length ? listen(p.waitInfo, p.claim ?? p.draw, expanded) : ''
  return `<div class="mj-felt"><div class="mj-inlay"></div>
 <div class="mj-dora"><div>宝牌指示牌</div><div>${tiles(p.dora) + back.repeat(5 - p.dora.length)}</div></div>
 <div class="mj-mat">
 <div class="mj-center">
 ${[0, 1, 2, 3].map((rel) => `<i class="side${rel} ${p.turn === (rel + t.self) % 4 ? 'active' : ''}">${wind((rel + t.self) % 4, t.dealer)}</i>`).join('')}
 <b><small>${modes[t.mode ?? 'endless']}</small>${roundName(t.round)}</b><strong>余 <em>${p.remaining}</em> 张</strong>
 <div><span title="本场"><i class="mj-stick"></i>${t.honba}</span><span title="场上立直棒"><i class="mj-stick red"></i>${t.sticks}</span></div>
 </div>
 ${[0, 1, 2, 3].map((i) => side(t, i)).join('')}
 </div>
 ${current ? `<div class="mj-event">${tile(current.tile)}<span>${escape(t.seats[current.seat]!.name)}<b>${current.kind}</b></span></div>` : ''}
 <div class="mj-prompt ${my ? 'mine' : ''}" aria-live="polite">${clock}<span>${main}</span></div>
 <div class="mj-hint" hidden></div>${waiting}
 <div class="mj-reply">
  ${
    p.claim !== null && my
      ? `<div class="mj-offer"><div class="mj-claim">${tile(p.claim)}</div>
    ${p.choices.some((c) => ['chi', 'pon', 'kan'].includes(c.kind)) ? `<div class="mj-call-note">${p.hands[t.self].melds.every((m) => m.kind === 'closed') ? '吃碰明杠后不能立直' : '已副露，和牌仍需有役'}</div>` : ''}</div>`
      : ''
  }
  <div class="mj-actions">${acts(t, riichi)}</div>
 </div>
 ${palm(t, riichi)}
 </div>`
}
