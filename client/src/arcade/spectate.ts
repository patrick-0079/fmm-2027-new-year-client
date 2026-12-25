import {
  netPoints,
  tableLabel,
  wind,
  type Table as Tiles,
  type Play as TilePlay,
} from '../mahjong/protocol.ts'
import { stickNote } from '../mahjong/panels.ts'
import { patterns, type Table as Cards, type Play as CardPlay } from '../doudizhu/protocol.ts'
import { tile, tiles, fox } from '../mahjong/tiles.ts'
import { row, back, card, portrait } from '../doudizhu/cards.ts'
import { escape, icon, resetNotice } from '../tables/panels.ts'
import { delta, rank } from '../tables/protocol.ts'
import { badgeOf, eye } from './widgets.ts'
import type { GameId } from '../games/catalog.ts'

type DealtHands = { visibleHands: number[][] }
type Gallery<T> = Omit<T, 'play' | 'self' | 'watch'> & { watch: true; self: null }
type OpenTiles = Gallery<Tiles> & {
  play: (Omit<TilePlay, 'tiles' | 'draw' | 'waits' | 'waitInfo' | 'furiten' | 'choices'> & DealtHands) | null
}
type OpenCards = Gallery<Cards> & { play: (Omit<CardPlay, 'cards' | 'tips'> & DealtHands) | null }
export type PublicTable = OpenCards | OpenTiles

const petals = `<svg class="arc-flower" aria-hidden="true" viewBox="0 0 60 60" fill="currentColor">
  ${Array.from({ length: 5 }, (_, n) => `<path transform="rotate(${n * 72} 30 30)" d="M30 27Q14 14 23 5L30 8 37 5Q46 14 30 27"/>`).join('')}
  <circle cx="30" cy="30" r="3.5"/></svg>`
const dial = `<div class="arc-dial">${icon('wait')}<time>…</time></div>`
const crown = `<svg class="arc-crown" viewBox="0 0 26 19" aria-hidden="true" fill="currentColor">
  <path d="M2 3h3v3h3v2h2V5h2V1h3v4h2v3h2V6h3V3h3v6h-2v5H4V9H2zM5 16h17v2H5z"/></svg>`
const format = (v: number) => v.toLocaleString('zh-CN')
const face = (table: PublicTable, i: number) => (table.type === 'mahjong' ? fox(i) : portrait(i))

export function viewerBar(game: GameId, title: string, code: number, close: string) {
  const table = game === 'mahjong' || game === 'doudizhu'
  return `<div class="arc-sign"><i class="arc-mark" aria-hidden="true"></i>
    <div><strong>${escape(title)}</strong><small><span>${eye}观战</span>房间 ${code}</small></div>
    </div>
    <div class="arc-exits"><button type="button" data-arc="manual" title="游戏手册" aria-label="游戏手册">${icon('help')}</button>${table ? '<button type="button" data-arc="sound"></button>' : ''}
      <button type="button" data-arc="stop" aria-label="退出观战 ${escape(close)}">${icon('back')}<span>退出观战</span><kbd>${escape(close)}</kbd></button>
    </div>`
}
function who(t: PublicTable, i: number) {
  const s = t.seats[i]!
  return `<span class="arc-player" title="${escape(s.name)}">${escape(s.name)}</span>${badgeOf(s)}`
}
function score(t: PublicTable, i: number) {
  return `<div class="arc-points">${format(t.seats[i]!.points)} <small>${t.type === 'mahjong' ? '点' : '分'}</small></div>`
}
function totals(t: PublicTable, points: number) {
  return t.type === 'mahjong'
    ? `<b>${points}</b><b>${delta(netPoints(points, t))}</b>`
    : `<b>${delta(points)}</b>`
}
function headings(t: PublicTable) {
  return `<header><span>${t.play || t.finished ? '排名' : '玩家'}</span>${t.play ? '' : '<span>本局增减</span>'}${t.type === 'mahjong' ? '<span>持点</span><span>累计净分</span>' : '<span>累计分</span>'}</header>`
}
function ranking(t: PublicTable) {
  const rows = rank(t.seats).map(
    (s, j) => `<div><b>${j + 1}</b><strong>${who(t, s.i)}</strong>${totals(t, s.points)}</div>`
  )
  return `<section class="arc-report arc-ranking"><h2>${petals}本桌计分${petals}</h2>${headings(t)}${rows.join('')}</section>`
}
function settlement(t: PublicTable) {
  const r = t.report
  if (!r) return `<section class="arc-report"><h2>等待下局</h2></section>`
  const carried = t.type === 'mahjong' ? stickNote(t.report!, !!t.finished) : ''
  const ranking = t.type === 'mahjong' && t.finished ? t.report?.ranking : undefined
  const order = ranking ?? r.names.map((_, i) => i)
  const lines = order
    .map((i, j) => {
      const name = r.names[i]
      const diff = r.delta[i]
      return `<div>${ranking ? `<b>${j + 1}</b>` : face(t, i)}<strong><span class="arc-player" title="${escape(name)}">${escape(name)}</span>${badgeOf({ bot: r.bots?.[i], control: r.controls?.[i] })}</strong>
      <span data-up="${diff > 0}">${delta(diff)}</span>${totals(t, r.points[i])}</div>`
    })
    .join('')
  const deal = t.type === 'doudizhu' ? t.report : null
  const title = t.finished ? '半庄结束 · 最终排名' : deal?.reason || '本局结算'
  const finish = deal?.last?.shape
    ? `<small>${escape(deal.names[deal.winner])} · ${patterns[deal.last.shape.kind]}　底分 ${deal.base} × ${deal.multiple} ＝ ${deal.unit} 分</small>
  <small>${[...(deal.factors ?? []).map(([i, kind]) => escape(deal.names[i]) + ' ' + escape(kind)), escape(deal.spring || '')].filter(Boolean).join(' · ')}</small>`
    : ''
  return `<section class="arc-report"><h2>${petals}${escape(title)}${petals}</h2>${headings(t)}${lines}${finish}${carried ? `<small>${carried}</small>` : ''}<small>${resetNotice(t) || '等待玩家确认下一局'}</small></section>`
}
function mahjong(t: OpenTiles) {
  const p = t.play!
  const counters = `<div class="arc-counter"><b>${tableLabel(t)}</b>
    <span>余 <b>${p.remaining}</b> 张</span><div class="arc-indicator"><span>宝牌指示</span>${tiles(p.dora)}</div>${dial}</div>`
  return {
    counters,
    className: 'arc-mats',
    seal: `<i class="arc-seal" aria-hidden="true">${petals}</i>`,
    rows: p.hands.map((h, i) => {
      const exposed = h.melds.map((m) => '<span class="arc-call">' + tiles(m.tiles) + '</span>').join('')
      const river = h.river.filter((c) => !c.taken)
      const focus = p.turn === i
      const cnt = h.count + h.melds.reduce((n, m) => n + m.tiles.length, 0)
      const move = focus
        ? p.claim === null
          ? '<b class="arc-act">出牌中</b>'
          : '<b class="arc-act">等待应答</b>'
        : ''
      return `<article data-active="${focus}">
       <div class="arc-identity">${face(t, i)}<em data-dealer="${i === t.dealer}">${wind(i, t.dealer)}</em>${who(t, i)}${h.riichi ? '<em class="arc-reach">立直</em>' : ''}${move}${score(t, i)}</div>
       <div class="arc-hand" style="--faces:${Math.max(14, cnt)}">
         <span class="arc-tiles" data-dealt="${i}" aria-label="手牌 ${h.count} 张">${tiles(p.visibleHands[i])}</span>${exposed}
       </div>
       <div class="arc-river"><small>舍牌</small><div>${river.map((c) => tile(c.tile, c.side ? 'arc-side' : '')).join('')}</div></div>
    </article>`
    }),
  }
}
function landlord(t: OpenCards) {
  const p = t.play!,
    main = p.landlord !== null
  const counters = `<div class="arc-counter">
   <b>${main ? '底牌' : '叫分中'}</b><div class="arc-indicator">${p.bottom?.map(card).join('') ?? back.repeat(3)}</div>
   <span>${p.base} 分　<b>×${p.multiple}</b></span>${dial}</div>`
  return {
    counters,
    className: 'arc-decks',
    seal: '',
    rows: p.counts.map((n, i) => {
      const move = p.moves[i],
        bid = p.bids[i],
        boss = p.landlord === i
      const role = main ? (boss ? crown + '地主' : '农民') : i + 1 + ' 号'
      const action = main
        ? move?.shape
          ? patterns[move.shape.kind]
          : move
            ? '不出'
            : ''
        : bid === null
          ? ''
          : bid
            ? bid + ' 分'
            : '不叫'
      const active = p.turn === i
      const current = active ? (main ? '出牌中' : '叫分中') : action
      return `<article data-active="${active}" data-boss="${boss}">
         <div class="arc-identity">${face(t, i)}
           <div class="arc-guest"><div>${who(t, i)}</div><div><em>${role}</em>${score(t, i)}</div></div>
         </div>
         <div class="arc-pocket" data-dealt="${i}" aria-label="手牌 ${n} 张">${row(p.visibleHands[i], 'arc-held')}
           <small>${n} 张</small></div>
         <div class="arc-play">${current ? `<b class="${active ? 'arc-act' : ''}">${current}</b>` : petals}
           ${!active && main && move?.cards.length ? row(move.cards) : ''}</div>
       </article>`
    }),
  }
}

export function spectate(t: PublicTable) {
  if (!t.play) return { className: '', counters: settlement(t), seal: '', rows: [], ranking: '' }
  return { ...(t.type === 'mahjong' ? mahjong(t) : landlord(t)), ranking: ranking(t) }
}

// Keep the other seats and their scroll positions intact during a move.
export function paintGallery(root: HTMLElement, t: PublicTable, previous?: ReturnType<typeof spectate>) {
  const next = spectate(t)
  const felt = root.querySelector('.arc-felt')
  if (!felt || !previous || previous.className !== next.className) {
    root.innerHTML =
      next.counters +
      (next.rows.length
        ? `<div class="arc-felt ${next.className}">${next.rows.join('')}${next.seal}</div>${next.ranking}`
        : '')
  } else {
    if (next.counters !== previous.counters) root.firstElementChild!.outerHTML = next.counters
    if (next.ranking !== previous.ranking) root.lastElementChild!.outerHTML = next.ranking
    next.rows.forEach((html, i) => {
      if (previous.rows[i] === html) return
      const offset = felt.children[i].scrollTop
      felt.children[i].outerHTML = html
      if (offset) felt.children[i].scrollTop = offset
    })
  }
  return next
}
