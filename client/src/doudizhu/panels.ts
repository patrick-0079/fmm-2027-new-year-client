import { seatStatus, resultStatus } from '../tables/protocol.ts'
import { escape, icon, lobby, seats, roomCode, blossom, resetNotice } from '../tables/panels.ts'
import { rank, delta } from '../tables/protocol.ts'
import { mini, portrait, row } from './cards.ts'
import { patterns, type Table, type Report, type Play } from './protocol.ts'

export function menu(join: boolean, backTo: number | null) {
  return lobby(join, backTo, 'doudizhu', '花火斗地主', '三人经典场', (i) =>
    mini(i === 33 ? 2 : i === 32 ? 3 : 1)
  )
}
export function waiting(t: Table, canInvite = false) {
  return seats(t, portrait, (i) => '一二三'[i], canInvite)
}
export function role(p: Pick<Play, 'landlord'>, i: number) {
  return p.landlord === null ? '待定' : p.landlord === i ? '地主' : '农民'
}
export function badge(p: Pick<Play, 'landlord'>, i: number) {
  return `<span class="dd-badge ${p.landlord === null ? '' : p.landlord === i ? 'boss' : 'ally'}">${role(p, i)}</span>`
}
export function scores(t: Table) {
  const p = t.play
  const info = p?.landlord != null ? `底分 ${p.base}　× ${p.multiple} 倍` : p ? '叫分中' : '等待开局'
  return `<div class="mj-board-head"><span>第 ${t.number + (p ? 0 : 1)} 局</span><span class="${t.scoreReset ? 'mj-reset' : ''}">${resetNotice(t) || info}</span></div>
 <div class="mj-standing"><header><span>排名</span><span>累计分</span></header>${rank(t.seats)
   .map(
     (s, j) =>
       `<div class="${s.i === t.self ? 'me' : ''}"><em>${j + 1}</em>${portrait(s.i)}
 <strong>${escape(s.name)}${s.i === t.self ? ' <small>我</small>' : ''}</strong>
 ${p ? badge(p, s.i) : '<span></span>'}<span>${p ? [seatStatus(s), p.counts[s.i] + ' 张'].filter(Boolean).join(' · ') : seatStatus(s) || (s.ready ? '已准备' : '待确认')}</span><b>${delta(s.points)}</b></div>`
   )
   .join('')}</div>
 ${
   p && p.recent.length
     ? `<div class="dd-history"><h3>最近出牌</h3>${p.recent
         .slice()
         .reverse()
         .map(
           (m) =>
             `<div><strong>${escape(t.seats[m.seat]!.name)}</strong><b>${m.shape ? patterns[m.shape.kind] : '不出'}</b>${row(m.cards)}</div>`
         )
         .join('')}</div>`
     : ''
 }
 <div class="mj-board-foot">${roomCode(t)}<span>已完成 ${t.number - (p ? 1 : 0)} 局</span></div>`
}
export function result(r: Report) {
  const bossWins = r.landlord === r.winner
  const placing = rank(r.points.map((points) => ({ points })))
  const factors = [...(r.factors ?? []), ...(r.spring ? [[r.winner, r.spring] as const] : [])]
  return `<div class="mj-panel mj-summary dd-summary">
 <h2>${blossom} ${r.reason} ${blossom}</h2>
 <p>第 ${r.number} 局　${escape(r.names[r.winner])} 率先出完手牌</p>
 <div class="dd-factor">底分 ${r.base}　×　${r.multiple} 倍　＝　<b>${r.unit} 分</b>${r.bombs || r.rockets || r.spring ? `<span class="dd-mult">　·　${[r.bombs ? '炸弹 × ' + r.bombs : '', r.rockets ? '王炸' : '', r.spring].filter(Boolean).join(' · ')}</span>` : ''}</div>
 <div class="mj-report-scroll" tabindex="0" aria-label="本局得分、翻倍与剩余手牌"><div class="mj-deltas">${r.names
   .map(
     (n, i) => `<div class="${(i === r.landlord) === bossWins ? 'victor' : ''}">
 ${badge(r, i)}<strong>${placing.findIndex((s) => s.i === i) + 1} · ${escape(n)}${resultStatus(r, i)}</strong>
 <small>${r.unit} 分 × ${i === r.landlord ? 2 : 1} 份</small><b class="${r.delta[i] > 0 ? 'gain' : 'loss'}"><small>本局</small> ${delta(r.delta[i])}</b><span>累计分 ${delta(r.points[i])}</span></div>`
   )
   .join('')}</div>
 ${factors.length ? `<div class="dd-factors">${factors.map(([i, k], j) => `<span>${escape(r.names[i])} · ${escape(k)}　×${2 ** j} → ×${2 ** (j + 1)}</span>`).join('')}</div>` : ''}
 <div class="dd-final-hand"><span>制胜一手</span>${row(r.last.cards, 'finish')}</div>
 <section class="dd-left">${r.left.map((cards, i) => (!cards.length ? '' : `<div><span>${escape(r.names[i])}</span>${row(cards)}</div>`)).join('')}</section>
 </div><button type="button" class="mj-gold" data-mj="continue">回到牌桌 ${icon('next')}</button></div>`
}
