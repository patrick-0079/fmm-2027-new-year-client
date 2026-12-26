import type { Game } from './game.ts'
import { chapters, type Chapter } from './core/passport.ts'
import { prizeIcon, souvenirIcon } from './passport-art.ts'
import './workshop.css'

// Put the three stars at the top of their brass rings. No timers or resource
// costs, so keyboard users and touch users can take the same route.
export function craftToy(g: Game, chapter: Chapter, root: HTMLElement, done: () => void) {
  const sheet = document.createElement('div')
  sheet.id = 'star-workshop'
  sheet.setAttribute('role', 'group')
  sheet.setAttribute('aria-label', '星灯手作台')
  sheet.innerHTML = `
    <div class="craft-heading"><small>星灯手作台</small><h3></h3></div>
    <div class="craft-result"><canvas aria-hidden="true"></canvas></div>
    <div class="craft-line" aria-live="polite"></div>
    <div class="craft-dials"></div>
    <div class="craft-actions">
      <button type="button">返回游园册</button>
      <button type="button" class="accent" disabled>合成并佩戴</button>
    </div>`
  sheet.querySelector('h3')!.textContent = chapter.reward
  const prize = sheet.querySelector('canvas')!
  prizeIcon(prize, chapter.id)
  const [back, finish] = sheet.querySelectorAll('button')
  const readout = sheet.querySelector<HTMLElement>('.craft-line')!
  const ingredients = chapter.goals.filter((goal) => goal.kind === 'find')
  const turns = ingredients.map((_, i) => 1 + ((i + chapters.indexOf(chapter)) % 3))
  const buttons = ingredients.map(({ name }, i) => {
    const dial = document.createElement('button')
    dial.type = 'button'
    dial.innerHTML = '<span><i aria-hidden="true">✦</i><canvas aria-hidden="true"></canvas></span><b></b>'
    dial.querySelector('b')!.textContent = name
    souvenirIcon(dial.querySelector('canvas')!, chapter.id, i)
    sheet.querySelector('.craft-dials')!.append(dial)
    dial.onclick = () => {
      if (turns[i] === 4) return
      turns[i]++
      update()
      if (turns[i] === 4) {
        const next = turns.findIndex((q) => q < 4)
        ;(next < 0 ? finish : buttons[next]).focus({ preventScroll: true })
      }
    }
    return dial
  })
  function update() {
    let aligned = 0
    for (const [i, button] of buttons.entries()) {
      const q = turns[i]
      button.setAttribute(
        'aria-label',
        ingredients[i].name + '，' + (q === 4 ? '已点亮' : '再转' + (4 - q) + '次')
      )
      button.style.setProperty('--dial', q * 90 + 'deg')
      button.setAttribute('aria-pressed', String(q === 4))
      if (q === 4) aligned++
    }
    prize.style.opacity = String(0.32 + aligned * 0.2267)
    const ready = aligned === 3
    sheet.classList.toggle('complete', ready)
    finish.disabled = !ready
    readout.textContent = ready
      ? '三颗星已点亮，原来的藏品都可以保留。'
      : '轻点转盘，把星星转到正上方。已点亮 ' + aligned + ' / 3'
  }
  back.onclick = done
  finish.onclick = () => {
    if (finish.disabled || !g.passport.craft(chapter.id)) return
    g.pack.syncJourney(g.passport)
    g.passport.equip(chapter.id)
    done()
    if (g.passport.complete)
      g.expeditionNotice('七盏星灯都亮了', '星鲸巡游已放进背包。把它放到快捷栏，随时可以召唤。')
    else g.expeditionNotice('合成了' + chapter.reward, '已放进背包。' + chapter.description)
  }
  root.append(sheet)
  update()
  buttons[0]?.focus({ preventScroll: true })
  return () => {
    back.onclick = finish.onclick = null
    for (const button of buttons) button.onclick = null
    sheet.remove()
  }
}
