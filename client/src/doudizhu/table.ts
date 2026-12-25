import { seatStatus } from '../tables/protocol.ts'
import { escape } from '../tables/panels.ts'
import { card, pocket, back, portrait, row } from './cards.ts'
import { badge } from './panels.ts'
import { type Table, type Play, patterns } from './protocol.ts'
import { beats, identify, invalidReason, unplayed, ranks } from './rules.ts'

const action = (id: string, text: string, primary = false, disabled = false) =>
  `<button type="button" data-dd="${id}" class="${primary ? 'mj-gold' : 'mj-minor'}" ${disabled ? 'disabled' : ''}>${text}</button>`
const bidText = (n: number) => (n ? n + ' 分' : '不叫')
const player = (t: Table, i: number) => (i === t.self ? '你' : escape(t.seats[i]!.name))
function seat(t: Table, i: number) {
  const p = t.play!,
    s = t.seats[i]!,
    rel = (i + 3 - t.self) % 3
  const bidding = p.landlord === null,
    count = p.counts[i]
  const status = seatStatus(s)
  const note = bidding
    ? p.bids[i] === null
      ? ''
      : bidText(p.bids[i]!)
    : p.turn !== i && p.moves[i]?.shape === null
      ? '不出'
      : ''
  return `<div class="dd-person seat-${rel} ${p.turn === i ? 'turn' : ''} ${s.away ? 'managed' : ''}">
 <div class="dd-avatar">${portrait(i)}${p.landlord === i ? '<i class="dd-crown"></i>' : ''}</div>
 <div class="dd-who"><strong>${escape(s.name)}</strong><div>${badge(p, i)}<b>${s.points}</b></div></div>
 ${rel ? `<div class="dd-count ${count <= 2 ? 'alert' : ''}"><span aria-hidden="true"></span><b>${count}</b> 张</div>` : ''}
 ${status ? `<small>${status}</small>` : ''}${note && rel ? `<span class="dd-speech">${note}</span>` : ''}</div>`
}
function middle(t: Table) {
  const p = t.play!
  if (p.landlord === null) {
    const round = p.deals === 1 ? '轮流叫分' : p.deals === 2 ? '无人叫分 · 重新发牌' : '最后一次发牌'
    return `<div class="dd-bids"><div class="dd-call-title">${round}</div><div class="dd-call-list">
   ${[0, 1, 2]
     .map((k) => {
       const i = (p.bidder + k) % 3,
         b = p.bids[i]
       return `<div class="${i === p.turn ? 'picking' : ''}">${portrait(i)}<div><strong>${player(t, i)}</strong><span>${b === null ? (i === p.turn ? '叫分中' : '等待') : bidText(b)}</span></div></div>`
     })
     .join('')}</div></div>`
  }
  const prev = p.lead !== null ? p.moves[p.lead] : null
  if (prev?.shape)
    return `<div class="dd-last" data-played="${prev.shape.kind}">
 <div class="dd-caption"><strong>${player(t, prev.seat)}</strong><em>·</em><b>${patterns[prev.shape.kind]}</b></div>
 ${row(prev.cards, 'dd-trick')}</div>`
  const last = p.recent.at(-1)
  return `<div class="dd-lead"><div>${last ? '新一轮' : '地主先出'}</div><small>${last ? '两家不出，重新领牌' : p.bids.every((b) => b === 0) ? '三次无人叫分，首叫者以 1 分当地主' : player(t, p.turn) + ' 拿到三张底牌'}</small></div>`
}
export function selection(p: Play, selected: ReadonlySet<number>) {
  const target = p.lead === null ? null : (p.moves[p.lead]?.shape ?? null)
  const shape = identify([...selected])
  const valid = !!shape && beats(shape, target)
  const strongest =
    target &&
    target.high >=
      (target.kind === 'single'
        ? 14
        : ['straight', 'pairs', 'plane', 'planeSingles', 'planePairs'].includes(target.kind)
          ? 11
          : 12)
  const need = target
    ? target.kind === 'rocket'
      ? '王炸无法压过'
      : target.kind === 'bomb'
        ? strongest
          ? '四个 2 只能用王炸压过'
          : '需更大炸弹或王炸'
        : strongest
          ? '同牌型已最大，需炸弹或王炸'
          : `需 ${target.size} 张${patterns[target.kind]}，主牌大于 ${ranks[target.high]}`
    : ''
  const text = !selected.size
    ? need
    : !shape
      ? invalidReason([...selected])
      : valid
        ? patterns[shape.kind]
        : !target
          ? '请选择手牌'
          : strongest || target.kind === 'rocket' || target.kind !== shape.kind
            ? need
            : target.size !== shape.size
              ? `张数不符 · 需 ${target.size} 张${patterns[target.kind]}`
              : `主牌 ${ranks[shape.high]} 不够大 · 需高于 ${ranks[target.high]}`
  return { valid, text }
}
function controls(t: Table, picked: ReadonlySet<number>) {
  const p = t.play!,
    mine = p.turn === t.self,
    bidding = p.landlord === null
  const status = !mine
    ? player(t, p.turn) + (bidding ? ' 正在叫分' : ' 正在出牌')
    : bidding
      ? '请叫分'
      : p.lead === null
        ? '由你领出'
        : !p.tips.length
          ? '要不起，自动不出'
          : '轮到你出牌'
  const clock = `<div class="dd-clock ${mine ? 'mine' : ''}" role="status"><b class="mj-timer"></b><span>${status}</span></div>`
  if (bidding)
    return (
      clock +
      (mine
        ? `<div class="dd-actions">${action('0', '不叫')}${[1, 2, 3]
            .filter((n) => n > p.base)
            .map((n) => action(String(n), bidText(n), n === 3))
            .join('')}</div>`
        : '')
    )
  const buttons = mine
    ? (p.lead === null ? action('clear', '重选') : action('pass', '不出')) +
      action('hint', '提示', false, !p.tips.length) +
      action('play', '出牌', true, !selection(p, picked).valid)
    : ''
  return clock + `<div class="dd-actions">${buttons}</div><div class="dd-preview" aria-live="polite"></div>`
}
function recorder(p: Play, enabled: boolean) {
  if (!p.out || p.landlord === null) return ''
  const counts = unplayed(p.cards, p.out)
  return `<div class="dd-counting">
   <button type="button" data-dd="recorder" title="按自己的手牌和所有公开出牌计算，不区分两家" aria-expanded="${enabled}">记牌器</button>
   ${
     enabled
       ? `<div class="dd-ledger" aria-label="他家合计剩余张数，含未出的底牌"><small>他家<br>合计</small>${counts
           .map((v, i) => `<span class="${v === 0 ? 'gone' : ''}"><b>${ranks[i]}</b>${v}</span>`)
           .reverse()
           .join('')}</div>`
       : ''
   }
  </div>`
}
export function board(t: Table, picked: ReadonlySet<number>, count = false) {
  const p = t.play!
  const bottom = p.bottom ? p.bottom.map(card).join('') : back.repeat(3)
  return `<div class="dd-night">
 <div class="dd-sky" aria-hidden="true"></div><div class="dd-cloth"><div class="dd-emblem" aria-hidden="true"></div></div>
 <div class="dd-bank">
 <div class="dd-unit"><small>底分</small><strong>${p.base || '—'}</strong></div>
 <div class="dd-bottom" aria-label="底牌">${bottom}</div>
 <div class="dd-unit" title="${p.factors?.map(([i, k], n) => player(t, i) + ' ' + escape(k) + ' ×' + 2 ** (n + 1)).join(' · ') || '暂无翻倍'}"><small>倍数</small><strong>×${p.multiple}</strong></div></div>
 <div class="dd-round">第 ${t.number} 局</div>${recorder(p, count)}
 ${t.seats.map((_, i) => seat(t, i)).join('')}
 <div class="dd-middle">${middle(t)}</div>
 ${controls(t, picked)}
 <div class="dd-hand ${p.landlord === null ? 'bidding' : ''}" role="group" aria-label="手牌，共 ${p.cards.length} 张" style="--len:${Math.max(1, p.cards.length - 1)}">
 ${p.cards.map((c) => pocket(c, picked.has(c))).join('')}</div>
 </div>`
}
