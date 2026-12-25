import type { GameId, MahjongMode, TableInfo } from './protocol.ts'
import { modes, restartNote, startingPoints, type Rules } from '../mahjong/protocol.ts'
import { levels, bots, eye, galleryBadge, privateBadge, settings, switchFill } from '../arcade/widgets.ts'
const paths = {
  rooms: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  back: 'M20 12H4m7-7-7 7 7 7',
  close: 'M5 5l14 14M5 19 19 5',
  sound: 'M4 9h4l5-5v16l-5-5H4zM16 9q3 3 0 6M19 6q6 6 0 12',
  mute: 'M4 9h4l5-5v16l-5-5H4zM17 10l5 5m0-5-5 5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM8.9 9.2a3.15 3.15 0 1 1 5.2 2.43C12.86 12.66 12 12.89 12 14.5M12 17.7v.1',
  score: 'M4 20V10h5v10m0 0V4h6v16m0 0v-7h5v7M2 20h20',
  copy: 'M9 9h11v12H9zM5 16H3V3h11v2',
  next: 'M9 5l7 7-7 7',
  check: 'M4 12l5 5L20 6',
  plus: 'M12 5v14M5 12h14',
  wait: 'M6 3h12m0 18H6M7 3v3q0 3 5 6-5 3-5 6v3m10 0v-3q0-3-5-6 5-3 5-6V3',
  cross: 'M3 6h3q4 0 6 6t7 6h2m-3-3 3 3-3 3M3 18h3q2 0 3-2m6-8q1-2 4-2h2m-3-3 3 3-3 3',
  enter: 'M11 4h9v16h-9M3 12h12m-4-4 4 4-4 4',
  home: 'M3 11l9-8 9 8m-2-2v12h-5v-7h-4v7H5V9',
}
export type Icon = keyof typeof paths
export function icon(k: Icon) {
  return `<svg class="mj-ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[k]}"/></svg>`
}
export function escape(s: string) {
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}
export function tool(action: string, title: string, path: Icon) {
  return `<button type="button" class="mj-tool" data-mj="${action}" title="${escape(title)}" aria-label="${escape(title)}">${icon(path)}</button>`
}
export const blossom = '<span aria-hidden="true" class="mj-flower">✿</span>'
export const sparkle =
  '<div class="mj-shine" aria-hidden="true">' +
  Array.from(
    { length: 22 },
    (_, n) =>
      `<i style="left:${(n * 39 + 1) % 100}%;top:${(n * 19) % 100}%;animation-delay:-${n % 7}s;animation-duration:${7 + (n % 6)}s"></i>`
  ).join('') +
  '</div>'
export function lobby(
  join: boolean,
  backTo: number | null,
  game: TableInfo['type'] | 'property',
  title: string,
  subtitle: string,
  mark: (n: number) => string
) {
  const entry = (id: string, label: string, path: Icon, k: number) =>
    `<button type="button" class="mj-entry" data-mj="${id}"><span class="mj-symbol">${mark(k)}${icon(path)}</span><span>${label}</span>${icon('next')}</button>`
  return `<div class="mj-welcome">
 <h1>${title}</h1><div class="mj-subhead">${subtitle}</div>
 <div class="mj-menu">
 ${
   join
     ? `<form class="mj-join"><label for="mj-code">输入六位房间号</label>
 <input type="text" id="mj-code" name="number" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" placeholder="000000">
 <button class="mj-gold" type="submit">加入房间 ${icon('enter')}</button>
 <button class="mj-minor" type="button" data-arc="code" title="仅限公开房间，可查看所有玩家的手牌" data-kind="${game}">${eye} 观战</button>
 <button data-mj="back" class="mj-minor" type="button">返回大厅</button></form>`
     : backTo
       ? `<p class="mj-back-note">房间 ${backTo} 正在为你托管本局</p>` +
         entry('return', '回到牌桌', 'enter', 33)
       : entry('create', '创建房间', 'plus', 33) +
         entry('rooms', '房间大厅', 'rooms', 31).replace(
           'data-mj="rooms"',
           `data-arc="browse" data-kind="${game}"`
         ) +
         entry('code', '输入房间号', 'enter', 32) +
         entry('random', '随机加入', 'cross', 9) +
         '<small class="mj-available" aria-live="polite"></small>'
 }
 </div></div>`
}
export function roomCode(t: TableInfo) {
  return `${t.private ? privateBadge : galleryBadge}<button class="mj-code" data-mj="copy" type="button" title="复制房间号" aria-label="复制房间号 ${t.code}">房间 <b>${t.code}</b>${icon('copy')}</button>`
}
export function modePicker(game: GameId) {
  if (game !== 'mahjong') return ''
  const option = (mode: MahjongMode) =>
    `<option value="${mode}">${modes[mode]} · ${startingPoints[mode].toLocaleString('zh-CN')} 点${mode === 'hanchan' ? ' · 南四局结束' : ''}</option>`
  return `<label class="arc-difficulty">对局模式<select name="mode">${option('endless')}${option('hanchan')}</select></label>`
}
export function createSettings(game: GameId, root: Element) {
  const options = settings(root)
  if (game !== 'mahjong') return options
  const mode: MahjongMode =
    root.querySelector<HTMLSelectElement>('select[name=mode]')?.value === 'hanchan' ? 'hanchan' : 'endless'
  return { ...options, mode }
}
export function resetNotice(t: Pick<TableInfo, 'type' | 'scoreReset'> & Rules) {
  if (!t.finished && !t.scoreReset) return ''
  const nextStake = startingPoints[t.mode ?? 'endless'].toLocaleString('zh-CN')
  if (t.finished) return `${restartNote}东一局重抽庄，每人 ${nextStake} 点，本场和立直棒清零。`
  return t.type === 'mahjong'
    ? `阵容有变。下局若按当前名单发牌，全桌重置为每人 ${nextStake} 点。东一局重抽庄，本场和立直棒清零。`
    : '阵容有变。下局若按当前名单发牌，全桌累计分清零。'
}
export function ready(t: TableInfo, canInvite = false) {
  const n = t.seats.filter(Boolean).length,
    yes = t.seats.filter((s) => s?.ready).length
  const empty = n < t.seats.length
  const mine = t.seats[t.self]?.ready
  const invite =
    empty && canInvite && !t.private
      ? `<button data-mj="invite" class="mj-minor">${icon('plus')} 邀请附近玩家</button>`
      : ''
  const start =
    !empty || t.fill || !invite
      ? `<button data-mj="ready" class="${mine ? 'mj-minor' : 'mj-gold'}" ${empty && !t.fill ? 'disabled' : ''}>${mine ? '取消准备' : t.finished ? '准备新半庄' : t.number ? '确认下一局' : '确认开局'}</button>`
      : ''
  return `<div class="mj-ready-row"><p>${empty && !t.fill ? '等待入座' : '已确认'}　<b>${empty && !t.fill ? n : yes} / ${empty && t.fill ? n : t.seats.length}</b></p>
  ${empty && t.fill ? '<small class="arc-grade">机器人 · ' + levels[t.difficulty ?? 'normal'] + '</small>' : ''}${empty ? switchFill(t) : ''}${invite}${start}</div>`
}
export function seats(
  t: TableInfo,
  face: (i: number) => string,
  badge: (i: number) => string,
  canInvite = false,
  title = t.number ? '再来一局' : '等待牌友'
) {
  const notice = resetNotice(t)
  const needed =
    t.fill && t.seats.includes(null)
      ? '在座玩家全部确认后，机器人补齐空位'
      : (t.seats.length === 3 ? '三' : '四') + '人全部确认后发牌'
  return `<div class="mj-panel mj-wait"><h2>${blossom} ${title} ${blossom}</h2>
 <div class="mj-wait-info">${roomCode(t)}${notice ? `<div class="mj-reset" role="status">${notice}</div>` : `<div>${needed}</div>`}</div>
 <div class="mj-seats">${t.seats
   .map(
     (s, i) => `<div class="mj-seat ${!s ? 'empty' : s.ready ? 'ok' : ''} ${t.self === i ? 'me' : ''}">
 <b class="mj-wind">${badge(i)}</b>
 ${
   s
     ? `${face(i)}<strong>${escape(s.name)}${i === t.self ? '<small>我</small>' : ''}</strong><span class="mj-points">${s.points}</span>
 <span>${s.ready ? icon('check') + ' 已准备' : '待确认'}</span>`
     : `${t.fill ? bots + '<span>开局补位</span>' : icon('plus') + '<span>等待入座</span>'}`
 }
 </div>`
   )
   .join('')}</div>
 ${ready(t, canInvite)}</div>`
}
