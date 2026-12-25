import { seatStatus, type Control, type Difficulty } from '../tables/protocol.ts'
import type { GameId } from '../games/catalog.ts'
export const eye =
  '<svg class="mj-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.7"/></svg>'
export const robot =
  '<svg viewBox="0 0 24 24" class="mj-ico" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="7" width="16" height="13" rx="3"/><path d="M1 11v5m22-5v5M12 7V3m-2 0h4M9 11v4m6-4v4m-5 2h4"/></svg>'
export const bots = '<span class="arc-bot">' + robot + '机器人</span>'
export function badgeOf(s: { control?: Control; bot?: boolean; away?: boolean }) {
  const status = seatStatus({ ...s, away: !!s.away })
  return status === '机器人' ? bots : status ? '<small class="arc-status">' + status + '</small>' : ''
}
export function switchFill(t: {
  key: number
  type: GameId
  epoch: number
  fill?: boolean
  host?: number
  self: number
}) {
  if (t.host !== t.self) return t.fill ? bots + ' 自动补位' : ''
  return `<button type="button" class="arc-fill" data-arc="fill" data-kind="${t.type}" data-key="${t.key}" data-epoch="${t.epoch}" role="switch" aria-checked="${!!t.fill}">${robot}机器人补位<i></i></button>`
}

export const visibility = (listed = true, hands = true) =>
  `<label class="arc-option"><input type="checkbox" name="listed" ${listed ? 'checked' : ''} /><i></i><span>在房间大厅显示<small>${hands ? '公开房观众可看所有手牌。关闭后仅凭房号参赛，禁止观战' : '关闭后仅凭房号加入，禁止观战'}</small></span></label>`
export const levels: Record<Difficulty, string> = { easy: '简单', normal: '普通', hard: '困难' }
export function levelPicker(d: Difficulty = 'normal') {
  return `<label class="arc-difficulty">机器人难度<select name="difficulty" aria-label="机器人难度">${Object.entries(
    levels
  )
    .map(([v, n]) => `<option value="${v}" ${d === v ? 'selected' : ''}>${n}</option>`)
    .join('')}</select></label>`
}
export const fillOption = `<label class="arc-option"><input type="checkbox" name="autofill"><i></i><span>机器人补位<small>用机器人填满空位</small></span></label>${levelPicker()}`
export const galleryBadge =
  '<small class="arc-private arc-public" title="所有观众均可查看每个座位的手牌">明牌观战</small>'
export const privateBadge = '<small class="arc-private">仅限房号</small>'
export function settings(root: Element) {
  return {
    difficulty: (root.querySelector<HTMLSelectElement>('select[name=difficulty]')?.value ??
      'normal') as Difficulty,
    private: root.querySelector<HTMLInputElement>('[name=listed]')?.checked === false,
    fill: !!root.querySelector<HTMLInputElement>('[name=autofill]')?.checked,
  }
}
