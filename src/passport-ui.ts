import type { Game } from './game.ts'
import { chapters, type Trinket, type Chapter } from './core/passport.ts'
import { keyName } from './bindings.ts'
import { keepsakeUse } from './souvenirs.ts'
import { craftToy } from './workshop.ts'
import { postcard, prizeIcon, souvenirIcon } from './passport-art.ts'
import './passport.css'

type Goal = Chapter['goals'][number]

function art() {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  return canvas
}

export function passportUI(g: Game, root: HTMLElement, onClose: () => void, notify: (s: string) => void) {
  const panel = root.closest('dialog')!
  root.innerHTML = `
    <div id="pass-rail">
      <div id="pass-summary" aria-live="polite">
        <span>纪念品 <strong></strong></span>
        <span>玩具 <strong></strong></span>
      </div>
      <div id="pass-tabs" role="tablist" aria-label="游园册分区"></div>
      <button type="button" id="pass-parade" aria-label="召唤星鲸巡游" hidden>
        <canvas aria-hidden="true"></canvas><span>星鲸巡游</span>
      </button>
    </div>
    <div id="pass-paper" role="tabpanel">
      <div id="pass-banner">
        <canvas aria-hidden="true"></canvas>
        <span id="pass-number"></span>
        <strong id="pass-group"></strong>
        <span id="pass-stamp" hidden>集齐</span>
      </div>
      <div id="pass-items" role="group" aria-label="纪念品"></div>
      <div id="pass-task">
        <b>挑战</b>
        <div id="pass-challenges" role="group" aria-label="游园挑战"></div>
      </div>
      <div id="pass-clue" aria-live="polite">
        <b></b><span></span>
        <div id="pass-use" hidden>
          <button id="pass-play" type="button"></button>
          <button id="pass-unpin" type="button" hidden>取消常用</button>
        </div>
      </div>
      <div id="pass-prize">
        <canvas aria-hidden="true"></canvas>
        <div><strong></strong><p></p></div>
        <button type="button" aria-pressed="false"></button>
      </div>
    </div>`
  const at = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  const nav = at('#pass-tabs'),
    paper = at('#pass-paper')
  const panorama = at<HTMLCanvasElement>('#pass-banner canvas')
  const reward = at<HTMLCanvasElement>('#pass-prize canvas')
  const parade = at<HTMLButtonElement>('#pass-parade')
  parade.onclick = () => {
    if (!g.passport.complete) return
    onClose()
    document.getElementById('parade-wish')!.click()
  }
  const equip = at<HTMLButtonElement>('#pass-prize button')
  const use = at('#pass-use'),
    play = at<HTMLButtonElement>('#pass-play'),
    unpin = at<HTMLButtonElement>('#pass-unpin')
  const rail = at('#pass-rail')
  const items = at('#pass-items'),
    tasks = at('#pass-challenges')
  const [souvenirs, toys] = root.querySelectorAll('#pass-summary strong')
  const tabs = new Map<Trinket, HTMLButtonElement>()
  const buttons = new Map<Goal, HTMLButtonElement>()
  let chapter = chapters[0]
  const pages = new WeakMap<object, Chapter>()
  let chosen: Goal
  let visible = false,
    revision = -1
  let workshop: (() => void) | undefined

  function leaveWorkshop() {
    const dispose = workshop
    workshop = undefined
    dispose?.()
    rail.inert = paper.inert = false
  }

  function detail(goal: Goal) {
    chosen = goal
    for (const [key, b] of buttons) b.setAttribute('aria-pressed', String(key === goal))
    const done = g.passport.collected.has(goal.id)
    const playable = goal.kind === 'find' && done
    const pinned = g.passport.pinned === goal.id
    const fire = goal.kind === 'find' && goal.id.endsWith('3')
    at('#pass-clue b').textContent = playable ? (fire ? '奇异烟花' : '玩法') : done ? '已完成' : '线索'
    at('#pass-clue span').textContent = playable ? keepsakeUse(goal.id) : goal.hint
    use.hidden = !playable
    unpin.hidden = !pinned
    if (playable) {
      const repeat = document.body.classList.contains('touch') ? '点常用按钮' : '按 ' + keyName('PageUp')
      play.textContent = pinned ? '使用' : '使用并设为常用'
      play.title = '使用' + goal.name + '，之后可' + repeat + '再用'
      play.setAttribute('aria-label', play.title)
    }
  }
  function update() {
    const pass = g.passport
    revision = pass.revision
    let earned = 0,
      total = 0,
      found = 0
    for (const group of chapters) {
      const complete = pass.unlocked(group.id)
      const craftable = !complete && pass.ready(group.id)
      const count = pass.progress(group.id)
      if (complete) earned++
      for (const goal of group.goals)
        if (goal.kind === 'find') {
          total++
          if (pass.collected.has(goal.id)) found++
        }
      const tab = tabs.get(group.id)!
      const active = chapter === group
      tab.tabIndex = active ? 0 : -1
      tab.setAttribute('aria-selected', String(active))
      tab.classList.toggle('earned', complete)
      tab.classList.toggle('ready', craftable)
      tab.classList.toggle('equipped', pass.equipped === group.id)
      tab.querySelector('small')!.textContent = complete
        ? '✓'
        : craftable
          ? '可合成'
          : count + '/' + group.goals.length
      const summary =
        group.name +
        '，' +
        count +
        ' / ' +
        group.goals.length +
        (pass.equipped === group.id ? '，已佩戴' : complete ? '，已合成' : craftable ? '，可合成' : '')
      tab.setAttribute('aria-label', summary)
      tab.title = summary
    }
    souvenirs.textContent = found + '/' + total
    toys.textContent = earned + '/' + chapters.length
    parade.hidden = !pass.complete
    if (!parade.hidden) {
      if (!parade.dataset.painted) {
        prizeIcon(at<HTMLCanvasElement>('#pass-parade canvas'), 'whale')
        parade.dataset.painted = '1'
      }
      parade.title = '召唤星鲸巡游，回到游戏后也可按 ' + keyName('PageDown')
    }
    const unlocked = pass.unlocked(chapter.id)
    const ready = pass.ready(chapter.id)
    at('#pass-stamp').hidden = !ready
    at('#pass-stamp').textContent = unlocked ? '制成' : '集齐'
    at('#pass-number').textContent =
      '第 ' +
      (chapters.indexOf(chapter) + 1) +
      ' 站　' +
      pass.progress(chapter.id) +
      ' / ' +
      chapter.goals.length
    for (const [goal, b] of buttons) {
      const done = pass.collected.has(goal.id)
      const { current, total } = pass.steps(goal.id)
      const step = total > 1 ? ' ' + Math.min(current, total) + '/' + total : ''
      b.classList.toggle('earned', done)
      b.classList.toggle('pinned', goal.id === pass.pinned)
      const kind = b.classList.contains('fire') ? '，奇异烟花' : ''
      b.setAttribute(
        'aria-label',
        goal.name +
          kind +
          step +
          (done
            ? goal.kind === 'find'
              ? goal.id === pass.pinned
                ? '，常用'
                : '，查看玩法'
              : '，已完成'
            : '，查看线索')
      )
      if (goal.kind === 'challenge') b.querySelector('small')!.textContent = done ? '✓' : step
    }
    detail(chosen)
    const wearing = pass.equipped === chapter.id
    const remaining = chapter.goals.length - pass.progress(chapter.id)
    at('#pass-prize strong').textContent = chapter.reward
    at('#pass-prize p').textContent = ready
      ? chapter.description
      : '收齐这页的纪念品并完成挑战，就能合成这件玩具。'
    equip.disabled = !ready
    equip.setAttribute('aria-pressed', String(wearing))
    equip.textContent = !ready ? '还差 ' + remaining + ' 项' : !unlocked ? '合成' : wearing ? '取下' : '佩戴'
  }
  function turn(next: Chapter) {
    chapter = next
    paper.setAttribute('aria-labelledby', tabs.get(next.id)!.id)
    at('#pass-group').textContent = chapter.name
    paper.style.setProperty('--pass-theme', postcard(panorama, chapter.id))
    prizeIcon(reward, chapter.id)
    items.replaceChildren()
    tasks.replaceChildren()
    buttons.clear()
    for (const goal of chapter.goals) {
      const b = document.createElement('button')
      b.type = 'button'
      b.dataset.goal = goal.id
      b.onclick = () => detail(goal)
      if (goal.kind === 'find') {
        const icon = art()
        b.classList.toggle('fire', goal.id.endsWith('3'))
        souvenirIcon(icon, chapter.id, items.childElementCount)
        b.append(icon, goal.name)
        items.append(b)
      } else {
        b.append(goal.name, document.createElement('small'))
        tasks.append(b)
      }
      buttons.set(goal, b)
    }
    chosen =
      chapter.goals.find((a) => g.passport.pinned === a.id) ??
      chapter.goals.find((a) => !g.passport.collected.has(a.id)) ??
      chapter.goals[0]
    update()
  }

  function makeTabs() {
    for (const group of chapters) {
      const tab = document.createElement('button')
      tab.type = 'button'
      tab.id = 'pass-' + group.id
      tab.setAttribute('role', 'tab')
      tab.setAttribute('aria-controls', 'pass-paper')
      const icon = art(),
        label = document.createElement('span')
      prizeIcon(icon, group.id)
      label.textContent = group.name
      tab.append(icon, label, document.createElement('small'))
      tab.onclick = () => turn(group)
      tabs.set(group.id, tab)
      nav.append(tab)
    }
  }
  nav.onkeydown = (e) => {
    let next = chapters.indexOf(chapter)
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next++
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next--
    else if (e.key === 'Home') next = 0
    else return
    e.stopPropagation()
    e.preventDefault()
    turn(chapters[(next + chapters.length) % chapters.length])
    tabs.get(chapter.id)!.focus()
  }
  play.onclick = () => {
    if (chosen.kind !== 'find' || !g.passport.pin(chosen.id)) return
    onClose()
    g.useSouvenir()
  }
  unpin.onclick = () => {
    if (chosen.id !== g.passport.pinned || !g.passport.pin(null)) return
    update()
    play.focus({ preventScroll: true })
  }
  equip.onclick = () => {
    const pass = g.passport
    if (workshop || !pass.ready(chapter.id)) return
    if (!pass.unlocked(chapter.id)) {
      rail.inert = paper.inert = true
      panel.scrollTop = 0
      workshop = craftToy(g, chapter, root, () => {
        leaveWorkshop()
        update()
        if (pass.unlocked(chapter.id)) onClose()
        else equip.focus({ preventScroll: true })
      })
      return
    }
    const puttingOn = pass.equipped !== chapter.id
    if (!pass.equip(puttingOn ? chapter.id : null)) return
    update()
    if (!puttingOn) return
    onClose()
    notify(
      '已佩戴' +
        chapter.reward +
        '，' +
        (document.body.classList.contains('touch') ? '点玩具按钮' : '按 ' + keyName('Quote')) +
        '来玩。'
    )
  }
  return {
    switchProfile(from: object, to: object) {
      pages.set(from, chapter)
      chapter = pages.get(to) ?? chapters[0]
    },
    show() {
      panel.classList.add('passport-mode')
      if (!tabs.size) makeTabs()
      visible = true
      turn(chapter)
      panel.scrollTop = 0
    },
    refresh() {
      if (!visible || revision === g.passport.revision) return
      // A restored profile may already own this toy, or lack the stamps
      // that opened the workbench. A stale dial must not craft for it.
      if (workshop && (!g.passport.ready(chapter.id) || g.passport.unlocked(chapter.id))) {
        leaveWorkshop()
        tabs.get(chapter.id)?.focus({ preventScroll: true })
      }
      update()
    },
    hide() {
      visible = false
      leaveWorkshop()
      panel.classList.remove('passport-mode')
    },
  }
}
