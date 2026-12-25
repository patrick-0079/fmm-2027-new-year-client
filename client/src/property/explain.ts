import { escape } from '../tables/panels.ts'
import {
  cards,
  cash,
  title,
  type Table,
  type Play,
  type Board,
  type Action,
  type Bill,
  type Quote,
  type News,
} from './protocol.ts'

// Everything in this module derives from the public board and the current
// seat's legal menu. It must never predict the outcome of a random event.
export const eventDetail: Record<News, string> = {
  red: '在场玩家各得 500',
  trade: '本轮商铺、商场租金 +30%',
  grant: '最低资产者各得 1,000',
  dark: '本轮租金减半，灯光熄灭',
  gifts: '在场玩家各抽 1 张，满手折现 300',
  renew: '各随机翻新一栋可升级的建筑',
  stars: '12 秒选卡，满手替换首张',
  fireworks: '下一轮经过钟楼得 3,000',
  fair: '本轮商铺、商场租金 +20%',
  harvest: '每人 100，每块未抵押地产再得 30',
  storm: '三处道路落下雪球，触发或清扫后消失',
}
const details = [
  '选 1～6 点，代替本次掷骰。冰冻时不可用。',
  '代替本次掷骰。冰冻时不可用。',
  '本回合倒走，岔路方向也会反转。',
  '点选钟楼和脚下以外的设施。冰冻时不可用。',
  '选择不同格的对手。反弹时取消换位。',
  '抵达对方未抵押的地产时响应。不会消耗对方的双租。',
  '下次收租生效，不叠加。',
  '只抵扣新购地价，不抵扣升级费。',
  '只能升级自己未抵押且未满级的地块。',
  '立即生效，不影响本次掷骰。',
  '前方六格，不能选钟楼或已有陷阱的格子。仅护盾可挡，不能反弹。',
  '不能对受保护或已有控制的对手叠加。冰冻时只能走一格，不能换乘或滑行。',
  '目标须为未抵押的 1～3 级敌方建筑。反弹后自己的首栋合格建筑降级。',
  '不能对受保护或已有控制的对手叠加。',
  '对手须有手牌。随机获得，不能指定牌面。',
  '被直接攻击、踩路障或撞上雪球时响应。',
  '只回应直接攻击，无法反弹路障、雪球或再次反弹。',
  '同时清除主路和岔路上的路障、雪球。',
  '影响转盘和小镇新闻，不指定奖励。',
  '冰冻时掷骰前使用。沉默或休息生效前可在 5 秒内使用，同样占本回合出卡机会。',
]
export function cardDetail(id: number) {
  const phase = [5, 15, 16].includes(id) ? '被动响应' : id === 19 ? '掷骰前 / 解控' : '掷骰前'
  return phase + ' · ' + details[id] + ([4, 11, 12, 13, 14].includes(id) ? ' 对方可用护盾或反弹。' : '')
}

export function whyCard(p: Play, self: number, id: number) {
  const me = p.players[self]
  if (me.bust) return '已破产，无法用卡'
  if (me.auto) return '当前托管中，先取消托管'
  if ([5, 15, 16].includes(id)) return '这张卡在对应事件时响应，自动使用可在棋局设置中调整。'
  if (p.actor !== self) return '请等自己的回合'
  if (p.used) return '本回合已主动用过一张卡'
  if (p.phase !== 'roll') return '请在掷骰前使用'
  if (me.silent) return '沉默中，本回合不能主动用卡'
  if (me.freeze && [0, 1, 3, 4].includes(id)) return '冰冻中，本次只能走一格'
  return (
    (
      {
        4: '没有位于不同格的对手',
        6: '双租已生效',
        7: '已有买地折扣',
        8: '没有未抵押且可升级的己方地产',
        10: '前方没有合格空位',
        11: '对手已受控制或正在保护期',
        12: '没有可降级的敌方建筑',
        13: '对手已受控制或正在保护期',
        14: '对手没有手牌',
        18: '幸运星尚未用完',
      } as Record<number, string>
    )[id] ?? '暂无合格目标'
  )
}
export const boardCard = (id: number) => [3, 8, 10, 12].includes(id)

// Keep the original server choice index. A plot number is never an action index.
export function boardChoices(t: Table, slot: number) {
  const p = t.play,
    result = new Map<number, number>()
  if (!p || t.watch || p.actor !== t.self || !boardCard(p.hand[slot])) return result
  p.choices.forEach((a, index) => {
    if (a.op === 'card' && a.slot === slot) result.set(a.target, index)
  })
  return result
}

export function markTargets(p: Play, slot: number) {
  const id = p.hand[slot]
  const squares = new Set<number>(),
    players = new Set<number>()
  for (const a of p.choices) {
    if (a.op !== 'card' || a.slot !== slot) continue
    if (boardCard(id)) squares.add(a.target)
    if ([4, 11, 13, 14].includes(id)) {
      players.add(a.target)
      squares.add(p.players[a.target].pos)
    }
  }
  return { squares, players }
}

function relevantTrap(p: Play, k: number) {
  const trap = p.traps.find(([idx]) => idx === k)
  if (!trap) return false
  const player = p.players[p.turn]
  return (player.protected ?? 0) < p.round && (trap[1] === 6 || player.team !== p.players[trap[1]]?.team)
}
export function pathPreview(p: Play, b: Board, start: number) {
  const tiles = new Set<number>(),
    ends = new Set<number>(),
    risks = new Set<number>(),
    blocked = new Set<number>()
  // The chooser only knows their own shields. Keep the remaining count per
  // path, since two different detours may rejoin before another roadblock.
  const shields = p.hand.filter((card) => card === 15).length
  let next = [{ k: start, shields }]
  for (let step = 1; step <= p.remaining && next.length; step++) {
    const branches: typeof next = []
    for (const route of next) {
      const k = route.k
      let left = route.shields
      tiles.add(k)
      if (relevantTrap(p, k)) {
        risks.add(k)
        if (!left || !p.autoGuard) {
          ends.add(k)
          blocked.add(k)
        }
        if (!left) continue
        left--
      }
      if (step === p.remaining) {
        ends.add(k)
        continue
      }
      const node = b.tiles[k]
      if (p.reverse)
        b.tiles.forEach((v, j) => {
          if (v.next === k || v.alt === k) branches.push({ k: j, shields: left })
        })
      else {
        branches.push({ k: node.next, shields: left })
        if (node.alt !== null) branches.push({ k: node.alt, shields: left })
      }
    }
    next = branches
  }
  return { tiles, ends, risks, blocked }
}
function fee(p: Play, k: number, i = p.turn) {
  const deed = p.plots.find((x) => x[0] === k)
  if (!deed) return ''
  if (deed[3]) return '已抵押 · 免租'
  if (p.players[deed[1]].team === p.players[i].team) return '己方免租'
  const discount = Math.floor((deed[4] * (p.subsidies?.[i] ?? 0)) / 100)
  return '应付 ' + cash(deed[4] - discount) + (discount ? '（补贴 ' + discount + '）' : '')
}
export function forkLabel(p: Play, b: Board, tile: number) {
  const { ends, risks, blocked } = pathPreview(p, b, tile)
  const warning = [...risks].filter((k) => !blocked.has(k))
  const shields = warning.length
    ? `<small class="st-risk">${warning.map((k) => k + 1).join('、')} 号有陷阱 · 自动用盾</small>`
    : ''
  return (
    shields +
    [...ends]
      .map(
        (k) =>
          `<small class="${blocked.has(k) ? 'st-risk' : ''}">${blocked.has(k) ? (ends.size > 1 ? '可能被拦在' : '将停在') : ends.size > 1 ? '可能到' : '到达'} ${k + 1} 号 · ${title(b.tiles[k], b.map)} ${fee(p, k)}</small>`
      )
      .join('')
  )
}
export function quoteLines(t: Table, p: Play, k: number, q: Quote, grade: number) {
  const [, base, cost, after, loan, repay, mask] = q
  const owned = p.plots.find((o) => o[0] === k),
    owner = owned?.[1] ?? p.turn
  const account = p.players[owner],
    mine = t.self === owner && !t.watch
  const label = owned ? (owned[3] ? '赎回' : owned[2] < 3 ? '升级' : '满级') : '买入'
  const preview = !owned ? '买后' : owned[3] ? '赎回后' : '升级后'
  const net = account.cash - cost
  const modifiers = [
    p.inflation !== 100 ? '物价 ×' + (p.inflation / 100).toFixed(2) : '',
    mask & 1 ? '齐街 +25%' : '',
    mask & 2 ? '下次双租' : '',
    [1, 2].includes(grade) && p.trade ? '繁荣 +30%' : '',
    [1, 2].includes(grade) && p.fair ? '商业庆典 +20%' : '',
    p.dark ? '停电 −50%' : '',
    p.final ? '庆典 +10%' : '',
  ]
  const note = !owned
    ? '按当前行动者试算'
    : t.watch
      ? '行动者「' + escape(t.seats[p.turn]?.name ?? '旅人') + '」 · ' + fee(p, k, p.turn)
      : '你在此停留 · ' + fee(p, k, t.self)
  return `<p class="st-amount">基础租金 ${cash(base)} ｜ ${owned ? '当前 ' + cash(owned[4]) : '未售 · 不收租'}</p>
 <p>${note}${modifiers.some(Boolean) ? ' · ' + modifiers.filter(Boolean).join(' · ') : ''}</p>
 ${
   cost
     ? `<p>${label} ${cash(cost)} · ${preview}租金 ${cash(after)}${owned && !owned[3] ? '（+' + cash(after - owned[4]) + '）' : ''}</p>
 <p class="${net < 0 ? 'st-risk' : ''}">${mine ? '你的' : escape(t.seats[owner]?.name ?? '业主') + '的'}现金 ${cash(account.cash)} → ${net < 0 ? '还差 ' + cash(-net) : cash(net)}</p>`
     : '<p>已达最高等级</p>'
 }
 ${owned ? `<p>抵押得 ${cash(loan)} · 赎回需 ${cash(repay)}</p>` : ''}`
}
export function billLines(v: Bill, name: string) {
  const tx = (list: [number, number][]) => list.map(([k, n]) => k + 1 + ' 号地 +' + cash(n)).join('、')
  return {
    summary: `${name} · ${v.owner === null ? '转盘' : '租金'}实付 ${cash(v.paid)}${v.paid < v.due ? ' · 破产' : ''}`,
    detail: `应付 ${cash(v.due + v.rebate)}${v.rebate ? ' − 补贴 ' + cash(v.rebate) : ''} · 现金 ${cash(v.cash)} · 存款 ${cash(v.savings)}${v.mortgaged.length ? ' · 抵押 ' + tx(v.mortgaged) : ''}${v.sold.length ? ' · 变卖 ' + tx(v.sold) : ''} · 余额 ${cash(v.balance)}${v.paid < v.due ? ' · 未偿 ' + cash(v.due - v.paid) : ''}`,
  }
}
export function receipt(v: Bill, name: string) {
  const { summary, detail } = billLines(v, name)
  return `<details class="st-bill"><summary>${escape(summary)}</summary><p>${escape(detail)}</p></details>`
}
export function caution(a: Action, p: Play, seat: number) {
  if (a.op === 'wish' && p.hand.length >= 6)
    return '将失去第一张「' + cards[p.hand[0]][0] + '」，换成「' + cards[a.card][0] + '」。'
  if (a.op === 'mortgage')
    return (
      '抵押 ' +
      (a.tile + 1) +
      ' 号地后不能收租，并可能失去街区加成。赎回需 ' +
      cash(p.market.find((q) => q[0] === a.tile)?.[5] ?? Math.floor((a.value * 11) / 10)) +
      ' 金币。'
    )
  if ((a.op === 'upgrade' || a.op === 'buy') && p.players[seat].cash - a.cost < 500)
    return '付款后现金只剩 ' + cash(p.players[seat].cash - a.cost) + '，仍要继续吗？'
  return ''
}
