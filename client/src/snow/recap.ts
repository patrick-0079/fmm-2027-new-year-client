import type { Start, Result, Round } from './protocol.ts'
import { escape } from '../tables/panels.ts'

export const reasons = {
  time: '时间到',
  score: '达到目标',
  leave: '玩家离场',
  load: '加载未完成',
  show: '跨年活动',
}
export const goals = {
  practice: '击倒雪人 · 60 秒',
  duel: '击倒对手 · 60 秒',
  team: '全队先达 10 次击倒 · 90 秒',
  free: '先达 5 次击倒 · 90 秒',
}

export function recap(start: Start, result: Result, self = -1) {
  const lines = result.lines
  if (!lines) return ''
  const name = (id: number) => escape(start.players.find((p) => p.id === id)?.name ?? '已离场')
  const side = (id: number) => start.players.find((p) => p.id === id)?.team
  const sorted = [...lines].sort(
    (a, b) =>
      Number(result.winners.includes(b[0])) - Number(result.winners.includes(a[0])) ||
      b[1] - a[1] ||
      b[2][0] - a[2][0] ||
      b[2][3] - a[2][3] ||
      a[2][1] - b[2][1]
  )
  const isTeam = start.mode === 'team'
  const row = (
    [id, wins, [kos, deaths, shots, hits, blocked], team, bot, left]: (typeof sorted)[number],
    index: number
  ) => {
    const label = name(id)
    const prefix = isTeam ? (team === 1 ? '红 · ' : '蓝 · ') : ''
    return `<tr data-side="${isTeam ? team : 0}" class="${id === self ? 'is-me' : ''}"><td title="${label}">${index + 1}　${prefix}${bot && !label.includes('[机器人]') ? '[机器人] ' : ''}${label}${left ? ' · 退' : ''}</td>
    <td>${wins}</td><td>${kos} / ${deaths}</td><td>${hits} / ${shots}</td><td>${shots ? ((100 * hits) / shots).toFixed(1) + '%' : '—'}</td><td>${hits} ♥</td><td>${blocked}</td></tr>`
  }
  const round = ({ round, reason, winners, score }: Round) => {
    const line =
      start.mode === 'practice'
        ? '真人平均 ' +
          (score[1] ? (score[0] / score[1]).toLocaleString('zh-CN', { maximumFractionDigits: 1 }) : '—') +
          ' ♥　雪人 ' +
          score[2] +
          ' ♥'
        : isTeam
          ? '红 ' + score[0] + ' ∶ ' + score[1] + ' 蓝'
          : start.mode === 'free'
            ? '最高击倒 ' + score[0]
            : '余血 ' + score.join(' ∶ ')
    const winner = !winners.length
      ? reason === 'leave'
        ? '未决'
        : '平局'
      : isTeam
        ? side(winners[0]) === 1
          ? '红队'
          : '蓝队'
        : start.mode === 'practice'
          ? winners.includes(0)
            ? '雪人'
            : '玩家'
          : winners.map(name).join('、')
    return `<div><b>第 ${round} 局</b> <span>${reasons[reason]} · ${line}</span><strong>${winner}</strong></div>`
  }
  return `<table class="ice-figures"><tbody><tr><td>整场战绩</td><td>胜局</td><td>击倒 / 阵亡</td><td>命中 / 投掷</td><td>命中率</td><td>伤害</td><td>被挡</td></tr>${sorted.map(row).join('')}</tbody></table>
 <small class="ice-explain">每次有效命中扣 1 ♥，对方护盾挡下的雪球只计入投掷与被挡。胜者优先，再按胜局、击倒、命中降序及阵亡升序排列。</small>
 <div class="ice-rounds">${[...(result.rounds ?? [])].reverse().map(round).join('')}${(result.rounds?.[0]?.round ?? 0) > 1 ? '<small>列出最近 32 局</small>' : ''}</div>`
}
