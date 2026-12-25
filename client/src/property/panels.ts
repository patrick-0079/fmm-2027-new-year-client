import { boardCard, boardChoices, forkLabel, cardDetail, quoteLines, receipt } from './explain.ts'
import { keyName } from '../../../src/bindings.ts'
import { escape, icon, lobby, tool, type Icon } from '../tables/panels.ts'
import { avatar, dice, family, sigil, symbol } from './art.ts'
import {
  cards,
  cash,
  maps,
  palette,
  styles,
  plotNames,
  timeText,
  title,
  type Table,
  type Settings,
  type Action,
  type Board,
  type Play,
  type Piece,
  type Result,
} from './protocol.ts'

import type { Difficulty } from '../tables/protocol.ts'
import { seatStatus } from '../tables/protocol.ts'
import {
  levelPicker,
  levels,
  visibility,
  switchFill,
  galleryBadge,
  privateBadge,
  bots,
  badgeOf,
} from '../arcade/widgets.ts'
export const key = (code: string) => escape(keyName(code, 'property'))
export const flag = (i: number) => `<i class="st-dot" style="--owner:${palette[i]}"></i>`
export const who = (t: Table, i: number) => escape(t.seats[i]?.name ?? '旅人')
export const team = (i: number, teams: boolean) =>
  teams ? `<b class="st-team" data-side="${i % 2}">${i % 2 ? '蓝' : '红'}</b>` : ''
const ctrl = (a: string, label: string, svg: string, k?: string) =>
  `<button type="button" class="mj-tool" data-mj="${a}" title="${label}${k ? ' · ' + key(k) : ''}" aria-label="${label}">${svg}${k ? `<kbd>${key(k)}</kbd>` : ''}</button>`
export function header(sound: boolean, t?: Table, live = false) {
  const btn = (a: string, label: string, p: Icon, k?: string) => ctrl(a, label, icon(p), k)
  return `<div>${t?.watch ? '<button class="mj-tool" title="退出观战" data-arc="stop">' + icon('back') + '</button>' : btn('back', t ? '退出房间' : '返回', 'back', 'KeyX')}${live ? `<div class="st-area">${maps[t!.play!.map]}<small></small></div>` : ''}</div>
 ${live ? '<div class="st-timer" title="本局剩余时间"><b data-time></b><small></small></div>' : ''}
 <div>${live ? ctrl('owners', '房产归属', symbol('home')) + ctrl('overview', '查看全图', symbol('wide')) + ctrl('follow', t?.watch ? '跟随行动玩家' : '回到自己', symbol('center'), 'Home') + btn('scores', t?.watch ? '资产排行与全员手牌' : '资产排行', 'score', 'Tab') + ctrl('hide', '隐藏界面', symbol('hide'), 'KeyH') + (t?.watch ? '' : ctrl('settings', '棋局设置', symbol('settings'), 'KeyO')) : ''}
 ${t?.watch ? '' : btn('rules', '游戏手册', 'help')}${btn('sound', sound ? '关闭声音' : '开启声音', sound ? 'sound' : 'mute', 'KeyM')}</div>`
}
export const welcome = (code: boolean, back: number | null) =>
  lobby(code, back, 'property', '星愿大富翁', '二至六人 · 地产棋局', (n) =>
    dice(n === 33 ? 1 : n === 32 ? 4 : 6)
  )
    .replaceAll('mj-code', 'st-number')
    .replace('回到牌桌', '回到棋局')
type Field = keyof Settings
const regions = {
  random: ['随机地图', '开局揭晓'],
  town: ['迎新小镇', '48 格 · 钟楼庆典'],
  meadow: ['月光花海', '56 格 · 月光传送'],
  ice: ['冰雪乐园', '44 格 · 暴风雪'],
}
const labels = { off: '关闭', normal: '普通', party: '欢乐', fast: '快速', slow: '缓慢' }
export function builder(s: Settings, listed = true, difficulty: Difficulty = 'normal') {
  function field(
    k: Field,
    name: string,
    choices: (string | number | boolean)[],
    render: (x: string) => string = (x) => x
  ) {
    return `<div class="st-field"><label>${name}</label><div>${choices.map((x) => `<button type="button" data-option="${k}" data-value="${x}" aria-pressed="${s[k] === x}">${render(String(x))}</button>`).join('')}</div></div>`
  }
  return `<section class="st-window st-builder"><div class="st-title"><div><small>星愿大富翁</small><h2>创建房间</h2></div>${tool('back', '返回', 'close')}</div>
 <div class="st-choices">${Object.entries(regions)
   .map(
     ([m, [name, sub]]) =>
       `<button data-option="map" data-value="${m}" aria-pressed="${s.map === m}"><i></i><b>${name}</b><small>${sub}</small></button>`
   )
   .join('')}</div>
 <div class="st-config">${field('seats', '人数', [2, 3, 4, 5, 6])}${field('minutes', '时间', [15, 30, 60, 0], (v) => (v === '0' ? '不限' : v + ' 分'))}
 ${field('cash', '资金', [5000, 10000, 20000], (v) => cash(+v))}${field('teams', '玩法', [false, true], (v) => (v === 'true' ? '红蓝组队' : '个人赛'))}
 ${field('cards', '道具', ['off', 'normal', 'party'], (v) => labels[v as keyof typeof labels])}${field('inflation', '物价', ['off', 'slow', 'normal', 'fast'], (v) => labels[v as keyof typeof labels])}</div>
 <div class="st-footer">${visibility(listed)}${levelPicker(difficulty)}${field('fill', '机器人补位', [false, true], (v) => (v === 'true' ? '开启' : '关闭'))}</div>
 <div class="st-build-bottom"><p>${s.fill ? '真人全部确认后，空位由机器人补齐。' : '等 ' + s.seats + ' 人到齐并全部确认后开局。'}${s.teams ? '红蓝交替分队。' + (s.seats % 2 ? `两队按人均资产排名，少一人的队伍交租减免 ${s.seats === 3 ? 40 : 30}%。` : '') : ''}</p><button class="mj-gold" data-mj="build">创建房间 ${icon('next')}</button></div></section>`
}
export function waiting(t: Table, people: (Piece | null)[], invite: boolean) {
  const s = t.rules,
    empty = t.seats.filter((v) => !v).length,
    n = t.seats.filter((v) => v?.ready).length
  return `<section class="st-window st-wait"><div class="st-title"><div><small>星愿大富翁 · ${s.teams ? '红蓝组队' : '个人赛'}</small><h2>${t.number ? '下一局' : '等待玩家'}</h2></div>
 ${t.private ? privateBadge : galleryBadge}<button type="button" data-mj="copy" class="mj-code" title="复制房号">房间 <b>${t.code}</b>${icon('copy')}</button></div>
 <div class="st-rulebar"><b>${maps[s.map]}</b><span>${s.minutes ? s.minutes + ' 分钟' : '不限时'}</span><span>${cash(s.cash)} 金币</span><span>道具 · ${labels[s.cards]}</span><span>物价 · ${labels[s.inflation]}</span><span>机器人 · ${levels[t.difficulty ?? 'normal']}</span></div>
 <div class="st-seats" style="--n:${s.seats}">${t.seats.map((v, i) => `<div style="--owner:${palette[i]}" class="${v ? (v.ready ? 'ok' : '') : 'free'}">${team(i, s.teams)}${v ? avatar(i, people[i]) : icon('plus')}<strong>${v ? who(t, i) + (!t.watch && t.self === i ? ' (我)' : '') : s.fill ? bots : '等待加入'}</strong><small>${v ? (v.ready ? '已确认' : '待确认') : '座位 ' + (i + 1)}</small></div>`).join('')}</div>
 <div class="st-footer"><p>${s.fill ? '机器人补位' : '已入座 ' + (s.seats - empty) + ' / ' + s.seats}　已确认 ${n} 人</p>
 <div>${empty && !t.watch ? switchFill(t) : ''}${!t.watch && empty && !t.private && invite ? `<button data-mj="invite" class="${s.fill ? 'mj-minor' : 'mj-gold'}">${icon('plus')} 邀请附近玩家</button>` : ''}
 ${!t.watch && (s.fill || !empty) ? `<button data-mj="ready" class="${t.seats[t.self]?.ready ? 'mj-minor' : 'mj-gold'}">${t.seats[t.self]?.ready ? '取消准备' : s.fill && empty ? '确认并补位' : t.number ? '确认下一局' : '确认开局'}</button>` : ''}</div></div></section>`
}
export function ranking(
  names: string[],
  points: number[],
  teams: boolean,
  winners: number[] = [],
  self = -1,
  robots: boolean[] = [],
  gallery?: { hands: number[][]; people: (Piece | null)[]; actor: number },
  controls?: (import('../tables/protocol.ts').Control | undefined)[]
) {
  const order = points.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v)
  const total = [0, 0]
  points.forEach((n, i) => (total[i % 2] += n))
  const score = (side: number) =>
    '总计 ' +
    cash(total[side]) +
    ' · 人均 ' +
    (total[side] / Math.floor((points.length + 1 - side) / 2)).toLocaleString('zh-CN', {
      maximumFractionDigits: 2,
    })
  return `<div class="st-ranking${gallery ? ' st-all-hands' : ''}">${teams ? `<div class="st-sides"><b>红队　${score(0)}</b><b>蓝队　${score(1)}</b></div>` : ''}
 ${order
   .map(({ v, i }, n) =>
     gallery
       ? `<div class="st-line" style="--owner:${palette[i]}" data-turn="${i === gallery.actor}" data-dealt="${i}">
   <em>${n + 1}</em>
   <span class="st-icon">${avatar(i, gallery.people[i])}</span>
   <div class="st-funds">
     <strong>${team(i, teams)}<b title="${escape(names[i])}">${escape(names[i])}</b>${badgeOf({ bot: robots[i], control: controls?.[i] })}</strong>
     <span><i class="st-coin"></i>${cash(v)}</span>
   </div>
   <div class="st-show-cards">${dealt(gallery.hands[i])}</div>
   </div>`
       : `<div class="st-standing ${i === self ? 'me' : ''}"><em>${n + 1}</em>${flag(i)}${team(i, teams)}<strong>${escape(names[i])}${badgeOf({ bot: robots[i], control: controls?.[i] })}${winners.includes(i) ? ' ★' : ''}</strong><b>${cash(v)}</b></div>`
   )
   .join('')}</div>`
}
export function result(r: Result, watch = false) {
  const all = r.winners.map((i) => escape(r.names[i])).join('、')
  const name = r.teams
    ? new Set(r.winners.map((i) => i % 2)).size === 2
      ? '红蓝平局'
      : (r.winners[0] % 2 ? '蓝' : '红') + '队获胜'
    : all + (r.winners.length > 1 ? ' 并列第一' : ' 获胜')
  return `<section class="st-window st-result"><small>${maps[r.map]} · ${r.reason} · ${timeText(r.duration)} · ${r.round} 轮</small><h2>${name}</h2>${ranking(r.names, r.points, r.teams, r.winners, -1, r.bots, undefined, r.controls)}
  <div class="st-ledger"><p>总资产为现金、存款和地产净值之和。破产者记零。${r.teams ? (r.points.length % 2 ? '按开局人数比较人均资产。蓝队补贴 ' + (r.subsidies?.[1] ?? 0) + '%。' : '红蓝各队按总资产排名。') : ''}</p>
  ${r.bust?.some(Boolean) ? `<p>破产 · ${r.names.flatMap((n, i) => (r.bust[i] ? [escape(n)] : [])).join('、')}</p>` : ''}
  ${r.bills?.some(Boolean) ? '<p>各玩家最近一笔扣款</p>' + r.bills.map((bill, i) => (bill ? receipt(bill, r.names[i]) : '')).join('') : ''}</div>${watch ? `<p>等待玩家确认下一局</p>` : `<button class="mj-gold" data-mj="continue">回到房间 ${icon('next')}</button>`}</section>`
}
export function stats(t: Table, p: Play, people: (Piece | null)[], pinned?: number) {
  return p.players
    .map((a, i) => {
      const active = p.actor === i
      const s = t.seats[i]!
      const state = a.bust
        ? '已破产'
        : s.away
          ? seatStatus(s)
          : a.auto
            ? '托管'
            : a.freeze
              ? '冰冻'
              : a.silent
                ? '沉默'
                : a.rest
                  ? '休息'
                  : a.rent2
                    ? '双租'
                    : a.sale
                      ? '折扣'
                      : a.lucky
                        ? '幸运'
                        : ''
      return `<button class="st-person ${active ? 'focus' : ''} ${a.bust ? 'bust' : ''}" style="--owner:${palette[i]}" data-focus="${i}" ${t.watch ? `aria-pressed="${i === pinned}"` : ''} data-bot="${!!s.bot}" title="${t.watch ? '跟随 ' : ''}${who(t, i)} · 总资产 ${cash(a.assets)} · 存款 ${cash(a.savings)} · ${a.count} 张卡"><span>${avatar(i, people[i])}${s.bot && !s.away ? '<em>机器人</em>' : ''}</span><div><strong>${team(i, t.rules.teams)}${who(t, i)}${!t.watch && t.self === i ? ' · 我' : ''}</strong><div><i class="st-coin"></i>${cash(a.cash)}<small>${state}${t.watch ? ' ' + a.count + ' 张' : ''}</small></div></div></button>`
    })
    .join('')
}
function dealt(hand: number[]) {
  if (!hand.length) return '<small>暂无手牌</small>'
  return hand
    .map(
      (id) =>
        `<span class="st-held" style="--card:${family(id)}" title="${cards[id][1]}">${sigil(id)}<b>${cards[id][0]}</b></span>`
    )
    .join('')
}
export function galleryHand(t: Table, p: Play, i: number) {
  const hand = p.visibleHands?.[i]
  if (!hand || t.rules.cards === 'off') return ''
  return `<div class="st-watching" style="--owner:${palette[i]}" data-dealt="${i}" title="点选玩家查看手牌，按住 ${key('Tab')} 查看所有手牌"><strong>${flag(i)}${who(t, i)}${badgeOf(t.seats[i]!)}<small>手牌 · ${hand.length}</small></strong><div>${dealt(hand)}</div></div>`
}
export function pocket(p: Play) {
  return p.hand
    .map(
      (id, i) =>
        `<button style="--card:${family(id)}" data-slot="${i}" title="${cards[id][0]} · ${cards[id][1]} ${cardDetail(id)}"><kbd>${key('Digit' + (i + 1))}</kbd>${sigil(id)}<strong>${cards[id][0]}</strong></button>`
    )
    .join('')
}

export function describe(tile: number, b: Board, t: Table, p: Play) {
  const d = b.tiles[tile],
    o = p.plots.find((q) => q[0] === tile)
  if (!d) return ''
  const label = `<small>第 ${tile + 1} 格 · ${title(d, b.map)}</small>`
  if (d.site !== 'plot') {
    const pawn = p.players[t.watch ? p.turn : t.self]
    const fallback =
      t.rules.cards === 'off'
        ? '道具已关闭，改领 400 金币。'
        : pawn.count >= 6
          ? '手牌已满，改领 400 金币。'
          : ''
    const info = {
      clock: '经过获得 ' + (p.doubleClock ? '3,000' : '1,500') + '，存款另计 4% 利息。',
      red: '获得 300～1,200 金币。',
      shop: fallback || '随机出售三种道具，可选购一张。满手时改领 400 金币。',
      wish: '得到一项随机增益。',
      slide: '向前滑行 2～4 格。冰冻时不滑行。',
      station: '传送至其他车站。' + (b.map === 'meadow' ? '也可传送到许愿喷泉。' : '') + '冰冻时不能换乘。',
      bank: '存取金币、抵押或赎回地产。',
      lodge: '下回合休息。若下回合仍有控制保护，改领 400 金币。',
      news: '触发一次全场事件。',
      wheel: '随机获得奖励或扣除金币。',
      card: fallback || '随机获得一张道具。满手时改领 400 金币。',
    }[d.site]
    const subject = t.watch && (d.site === 'shop' || d.site === 'card') ? '按当前行动者手牌 · ' : ''
    return label + '<p>' + subject + info + '</p>'
  }
  const q = p.market?.find((q) => q[0] === tile)
  const street = b.tiles.flatMap((s, j) => (s.site === 'plot' && s.block === d.block ? [j + 1] : []))
  return (
    label +
    `<h3>${plotNames[d.grade]} · ${styles[o?.[2] ?? 0]}</h3><p>${o ? flag(o[1]) + who(t, o[1]) + (o[3] ? ' · 已抵押' : '') : '尚未出售'}　地价 ${cash(b.prices[d.grade])}</p>
  ${q ? quoteLines(t, p, tile, q, d.grade) : ''}
  <p>同街 ${street.join('、')} 号 · 全部持有且未抵押加租 25%</p>`
  )
}
export function actionText(a: Action, t: Table, p: Play, b: Board) {
  const tile = (k: number) => k + 1 + ' 号 · ' + title(b.tiles[k], b.map)
  switch (a.op) {
    case 'roll':
      return '掷骰子'
    case 'skip':
      return p.phase === 'defend' ? '不使用' : '跳过'
    case 'buy':
      return '购买 · ' + cash(a.cost)
    case 'upgrade':
      return '升级 · ' + cash(a.cost)
    case 'item':
      return cards[a.card][0] + ' · ' + a.cost
    case 'guard':
    case 'wish':
      return cards[a.card][0]
    case 'road':
    case 'ride':
      return tile(a.tile)
    case 'withdraw':
      return '取款 ' + cash(a.value)
    case 'deposit':
      return '存入 ' + cash(a.value)
    case 'mortgage':
      return '抵押 ' + (a.tile + 1) + ' 号地 +' + cash(a.value)
    case 'payoff':
      return '赎回 ' + (a.tile + 1) + ' 号地 −' + cash(a.cost)
    case 'card': {
      const id = p.hand[a.slot]
      if (id === 0) return a.target + ' 点'
      if (boardCard(id)) return tile(a.target)
      if ([4, 11, 13, 14].includes(id)) return who(t, a.target)
      return '使用'
    }
  }
}
export function actionButtons(p: Play, t: Table, b: Board, slot = -1) {
  if (slot === -1 && p.phase === 'shop' && p.offers && p.choices.length) {
    const items = p.offers.map(([card, cost]) => {
      const i = p.choices.findIndex((a) => a.op === 'item' && a.card === card)
      const missing = cost - p.players[t.self].cash
      return `<button ${i < 0 ? 'disabled' : 'data-act="' + i + '"'} title="${cards[card][1]} ${cardDetail(card)}">${sigil(card)}${cards[card][0]} · ${cost}${i < 0 ? '<small>现金还差 ' + cash(missing) + '</small>' : ''}</button>`
    })
    const skip = p.choices.findIndex((a) => a.op === 'skip')
    if (skip >= 0) items.push(`<button data-act="${skip}" class="st-skip">跳过</button>`)
    return items.join('')
  }
  return p.choices
    .map((a, i) => {
      if (a.op === 'roll' || (a.op === 'card' ? a.slot !== slot : slot !== -1)) return ''
      const iconId = a.op === 'wish' || a.op === 'item' || a.op === 'guard' ? a.card : null
      const sub = a.op === 'road' ? forkLabel(p, b, a.tile) : ''
      return `<button data-act="${i}" class="${a.op === 'road' ? 'st-fork' : a.op === 'skip' ? 'st-skip' : ''}" ${iconId !== null ? `title="${cards[iconId][1]} ${cardDetail(iconId)}"` : ''}>${iconId !== null ? sigil(iconId) : ''}${actionText(a, t, p, b)}${sub}</button>`
    })
    .join('')
}
function targetPanel(t: Table, p: Play, b: Board, slot: number) {
  const id = p.hand[slot]
  const choices = boardChoices(t, slot)
  const list = Array.from(choices, ([k, index]) => {
    const lot = p.plots.find(([i]) => i === k)
    const owner = lot ? flag(lot[1]) + who(t, lot[1]) + ' · ' + styles[lot[2]] : title(b.tiles[k], b.map)
    return `<button data-act="${index}"><b>${k + 1} 号</b><span>${owner}</span></button>`
  }).join('')
  const prompt =
    id === 12
      ? '点选金框建筑，降一级'
      : id === 8
        ? '点选金框地产，升一级'
        : id === 10
          ? '点选金框地块放路障'
          : '点选金框设施前往'
  return `<div class="st-aim"><strong>${cards[id][0]}</strong>
    <p>${prompt}</p>
    <button type="button" data-mj="cancel-target">取消 <kbd>${key('KeyX')}</kbd></button>
    <details><summary>目标列表 · ${choices.size}</summary><div>${list}</div></details>
    <details><summary>用卡说明</summary><small>${cardDetail(id)}</small></details>
  </div>`
}
export function actions(t: Table, p: Play, b: Board, slot = -1) {
  const turn = !t.watch && t.self === p.actor,
    mine = p.players[t.self],
    a = p.players[p.actor],
    k = a.pos
  const alert = p.phase === 'meteor' ? '选一张心愿卡' : turn ? '轮到你了' : who(t, p.actor)
  const state = {
    roll: '准备掷骰',
    walking: '移动中',
    fork: '选择路线',
    plot: p.plots.some((o) => o[0] === k) ? '升级建筑' : '购买地产',
    shop: '道具商店',
    bank: '选择一项业务',
    station: b.map === 'meadow' ? '月光传送' : '观光车站',
    defend:
      p.threat === 19
        ? a.rest
          ? '休息前解控'
          : '沉默前解控'
        : p.threat === 10
          ? p.source === 6
            ? '撞上雪球'
            : '遇到路障'
          : p.threat === 5
            ? '即将交租'
            : '受到' + cards[p.threat ?? 0][0],
    end: '本回合结束',
    rest: '小屋休息',
    meteor: '星愿流星雨',
  }[p.phase]
  const canRoll = t.watch ? -1 : p.choices.findIndex((a) => a.op === 'roll')
  const rolled = p.motion.who === p.turn && p.motion.dice.length && p.phase === 'walking'
  const head = `<div class="st-turn"><b>${alert}</b><span data-turn-time></span></div><div class="st-track"><i></i></div>`
  if (t.watch) return head + `<p class="st-state">${state}</p>`
  if (slot >= 0) return head + targetPanel(t, p, b, slot)
  const cancel = mine.auto ? `<button class="st-manual" data-mj="manual">取消托管</button>` : ''
  let body = ''
  if (canRoll >= 0) {
    body = `<button class="st-roll" data-act="${canRoll}">${dice(5)}<b>掷骰子</b><kbd>${key('Space')}</kbd></button>`
  } else if (p.choices.length) {
    body =
      `<strong>${state}</strong>` +
      (p.phase === 'plot'
        ? describe(k, b, t, p)
        : p.phase === 'defend'
          ? p.threat === 19
            ? '用铃后本回合不可再主动用卡'
            : p.threat === 10
              ? '护盾可挡下，剩余 ' + p.remaining + ' 步'
              : p.threat === 5
                ? describe(k, b, t, p)
                : '来自 ' +
                  who(t, p.source ?? p.turn) +
                  (p.threat === 12 ? ' · ' + ((p.targetTile ?? 0) + 1) + ' 号地' : '')
          : p.phase === 'fork'
            ? '还剩 ' + p.remaining + ' 步'
            : p.phase === 'meteor' && mine.count === 6
              ? '将替换第一张道具'
              : '') +
      `<div class="st-buttons">${actionButtons(p, t, b)}</div>`
  } else {
    body = `<div class="st-current">${rolled ? `<div class="st-dice">${p.motion.dice.map(dice).join('')}</div>` : ''}<span>${p.phase === 'meteor' ? '等待其他玩家' : state}</span><small>${k + 1} 号 · ${title(b.tiles[k], b.map)}</small></div>`
  }
  const status = [
    a.silent ? '不能主动用卡' : '',
    a.protected ? '控制保护至第 ' + a.protected + ' 轮' : '',
    a.freeze ? '冰冻 · 只走一格' : '',
    p.reverse ? '反向移动' : '',
    p.used && canRoll >= 0 ? '本回合已用卡' : '',
    mine.auto ? '托管中' : '',
  ].filter(Boolean)
  return head + body + (status.length ? `<small>${status.join(' · ')}</small>` : '') + cancel
}
export function optionValues(p: Play, self: number) {
  return {
    autoRent: p.autoRent,
    autoGuard: p.autoGuard,
    shieldFirst: p.shieldFirst,
    auto: p.players[self].auto,
  }
}
export function options(values: ReturnType<typeof optionValues>) {
  const tog = (id: keyof typeof values, s: string) =>
    `<button class="st-toggle" data-option="${id}" role="switch" aria-checked="${values[id]}"><span>${s}</span><i></i></button>`
  return (
    tog('autoRent', '自动使用免租卡') +
    tog('autoGuard', '自动防御攻击和路障') +
    tog('shieldFirst', '优先护盾 · 关闭时优先反弹') +
    tog('auto', '托管我的回合') +
    '<p>关闭自动防御或免租时，有 5 秒选择是否用卡。超时保留卡片，托管时自动决策。路障和雪球只能用护盾挡下。</p>'
  )
}
