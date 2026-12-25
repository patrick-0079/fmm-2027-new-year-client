import { seatStatus, resultStatus } from '../tables/protocol.ts'
import {
  carryNote,
  delta,
  modes,
  netPoints,
  rank,
  restartNote,
  tableLabel,
  wind,
  roundName,
  type Report,
  type Rules,
  type Table,
} from './protocol.ts'
import { fox, tile, tiles, dora } from './tiles.ts'
import { lobby, seats, icon, blossom, roomCode, escape, resetNotice } from '../tables/panels.ts'
export { ready } from '../tables/panels.ts'
export function menu(join: boolean, backTo: number | null) {
  return lobby(join, backTo, 'mahjong', '花灯雀舍', '四人立直麻将 · 无尽或半庄', tile)
}
export function waiting(t: Table, canInvite = false) {
  const fresh = t.scoreReset || t.finished
  const title = t.finished ? '半庄结束 · 南四局' : tableLabel({ mode: t.mode, round: fresh ? 0 : t.round })
  return seats(t, fox, (i) => (fresh ? '一二三四'[i] : wind(i, t.dealer)), canInvite, title)
}
const standingHead = '<header><span>排名</span><span>持点</span><span>累计净分</span></header>'
function standings(points: number, rules: Rules) {
  return `<b>${points}</b><b>${delta(netPoints(points, rules))}</b>`
}
export function stickNote(r: Report, finished: boolean) {
  if (!finished) return carryNote(r.carried)
  if (!r.finalSticks || r.finalRecipient == null) return ''
  return `终局剩余立直棒 ${r.finalSticks} 根，${escape(r.names[r.finalRecipient])} 获得 +${r.finalSticks * 1000} 点，已计入本局增减和累计净分。`
}
export function scores(t: Table) {
  const r = t.report
  if (t.finished && r?.ranking) {
    const rows = r.ranking.map(
      (i, j) =>
        `<div><em>${j + 1}</em>${fox(i)}<strong>${escape(r.names[i])}</strong><span>${wind(i, r.dealer)}家</span><span>${seatStatus({ control: r.controls?.[i], bot: r.bots?.[i], away: false })}</span>${standings(r.points[i], t)}</div>`
    )
    const note = stickNote(r, true)
    return `<div class="mj-board-head"><span>半庄结束 · 最终排名</span><span>${roundName(r.round)}</span></div>
    <div class="mj-standing">${standingHead}${rows.join('')}</div>
    ${note ? `<p class="mj-carried">${note}</p>` : ''}<p class="mj-reset">${restartNote}</p>`
  }
  const heading = t.scoreReset
    ? `<p class="mj-reset">${resetNotice(t)}</p>`
    : `<div class="mj-board-head"><span>${tableLabel(t)} · ${t.honba} 本场</span><span>场上立直棒　${t.sticks}</span></div>`
  return `${heading}
 <div class="mj-standing">${standingHead}${rank(t.seats)
   .map(
     (s, j) =>
       `<div class="${s.i === t.self ? 'me' : ''}"><em>${j + 1}</em>${fox(s.i)}<strong>${escape(s.name)}${s.i === t.self ? ' <small>我</small>' : ''}</strong><span>${t.scoreReset ? '' : wind(s.i, t.dealer) + '家'}</span><span>${seatStatus(s) || (t.play ? (t.play.hands[s.i].riichi ? '立直' : t.play.turn === s.i ? '本巡' : '') : s.ready ? '已准备' : '待确认')}</span>${standings(s.points, t)}</div>`
   )
   .join('')}</div>
 <div class="mj-board-foot">${roomCode(t)}<span>已完成 ${t.number - (t.play ? 1 : 0)} 局</span></div>`
}
const sets = { chi: '吃', pon: '碰', kan: '明杠', closed: '暗杠', added: '加杠' }
function indicators(label: string, ns: number[]) {
  return ns.length
    ? `<div class="mj-indicators">${label}指示 ${tiles(ns)}　${icon('next')}　${label} ${tiles(ns.map(dora))}</div>`
    : ''
}
function outcome(r: Report) {
  let text = ''
  if (r.wins) {
    for (const w of r.wins) {
      const s = w.score
      text += `<div class="mj-win">
 <div><strong>${escape(r.names[w.seat])}</strong> ${s.yakuman ? (s.yakuman === 1 ? '役满' : s.yakuman + ' 倍役满') : s.han + ' 番 ' + s.fu + ' 符　' + s.limit}
 <b>${w.points} 点</b></div>
 <div class="mj-winning-tiles">${tiles(w.tiles)}<span class="mj-finish-tile" data-mark="和">${tile(w.win)}</span>${w.melds.map((m) => `<span data-mark="${sets[m.kind]}">${tiles(m.tiles)}</span>`).join('')}</div>
 <p>${s.yaku.map(([y, n]) => escape(y) + ' ' + n + (s.yakuman ? ' 倍' : ' 番')).join('　')}</p>
 ${s.fuParts?.length ? `<p class="mj-fu">${s.fuParts.map(([k, n]) => escape(k) + ' ' + n).join(' ＋ ')} ＝ ${s.fu} 符</p>` : ''}
 <p>${w.payments?.flatMap((v, i) => (v < 0 ? [escape(r.names[i]) + (w.liable?.[0] === i ? '（包牌）' : '') + ' 支付 ' + -v] : [])).join('　')}${w.bonus ? '　含本场 ' + w.bonus : ''}</p>
 <p class="mj-award">和牌 ${w.points}${w.award ? ' ＋ 立直棒 ' + w.award : ''}${r.deposits[w.seat] ? ' − 本人立直 1000' : ''} ＝ 净得 ${delta(r.delta[w.seat])}</p></div>`
    }
    if (r.dora)
      text +=
        indicators('宝牌', r.dora) +
        indicators('里宝牌', r.ura ?? []) +
        (r.ura?.length ? '<p class="mj-carried">里宝牌仅计入立直和牌者</p>' : '')
  }
  if (r.reason === '荒牌流局')
    text += `<p class="mj-carried">${r.ready?.length && r.ready.length < 4 ? '未听者合付 3,000 点，听牌者平分。' : '全员听牌或全员未听，无听牌罚符。'}</p>`
  if (r.reason === '流局满贯') text += '<p class="mj-carried">全是幺九字牌且没有被鸣，按满贯自摸支付。</p>'
  return text
}
export function result(r: Report, t: Rules = {}) {
  const placing = r.ranking ?? rank(r.points.map((points) => ({ points }))).map((s) => s.i)
  const order = t.finished ? placing : r.names.map((_, i) => i)
  const note = stickNote(r, !!t.finished)
  const title = t.finished
    ? '半庄结束 · 最终排名'
    : modes[t.mode ?? 'endless'] +
      ' · ' +
      (r.wins && r.wins.length > 1 ? r.wins.length + ' 家' : '') +
      r.reason
  return `<div class="mj-panel mj-summary"><h2>${blossom} ${title} ${blossom}</h2>
 <p>${roundName(r.round)} · ${r.honba} 本场　${t.finished ? r.reason : r.repeat ? '连庄' : '轮庄'}${r.reason === '荣和' ? '　' + escape(r.names[r.from!]) + ' 放铳' : ''}</p>
 <div class="mj-report-scroll" tabindex="0" aria-label="本局得分与结算明细"><div class="mj-deltas">${order
   .map(
     (i) => `<div>
 <strong>${placing.indexOf(i) + 1} · ${escape(r.names[i])}${resultStatus(r, i)}</strong><small>${r.nagashi?.includes(i) ? '满贯' : r.ready ? (r.ready.includes(i) ? '听牌' : '未听') : r.wins?.some((w) => w.seat === i) ? r.reason : wind(i, r.dealer) + '家'}</small>
 <b class="${r.delta[i] > 0 ? 'gain' : r.delta[i] < 0 ? 'loss' : ''}"><small>本局</small> ${delta(r.delta[i])}</b><span>累计净分 ${delta(netPoints(r.points[i], t))}</span><span>持点 ${r.points[i]}</span>${r.deposits[i] ? '<small>含供托 −1000</small>' : ''}</div>`
   )
   .join('')}</div>
 ${note ? `<p class="mj-carried">${note}</p>` : ''}${outcome(r)}</div>
 ${t.finished ? `<p class="mj-restart">${restartNote}</p>` : ''}
 <button class="mj-gold" data-mj="continue" type="button">回到牌桌 ${icon('next')}</button>
 </div>`
}
