import { getHost, storageKey } from '../../../src/host.ts'
import { command } from '../../../src/bindings.ts'
import { games, type GameId } from '../games/catalog.ts'
import { icon } from '../tables/panels.ts'
import { book } from './book.ts'
import { lessons, key } from './lessons.ts'
import './guide.css'

const seen = new Set<GameId>()
let opened: { game: GameId; close: (remember?: boolean) => void } | undefined
export const readingGuide = () => !!opened
export function closeGuide(id?: GameId, remember = false) {
  if (opened && (!id || opened.game === id)) opened.close(remember)
}
export function firstVisit(game: GameId) {
  if (seen.has(game) || opened || document.querySelector('dialog[open]')) return
  try {
    if (
      localStorage.getItem(getHost() ? storageKey('winter.guide.1.' + game) : 'winter.guide.1.' + game) ===
      'read'
    )
      return
  } catch {
    /* local session */
  }
  showBook(game, undefined, undefined, true)
}

export function showBook(game: GameId, clock?: () => string, onReturn?: () => void, first = false) {
  if (opened) return
  const root = document.createElement('dialog')
  const owner = games.find((g) => g.id === game)!
  const arena = game === 'snow' ? document.querySelector('.ice-battle:not([hidden])') : null
  const touch = arena ? arena.classList.contains('ice-touch') : document.body.classList.contains('touch')
  const chapters = book(game, touch)
  const slides = lessons(game, touch)
  const signal = new AbortController()
  const scope = game === 'snow' ? (clock ? 'fight' : 'lobby') : game
  root.className = 'winter-book'
  root.dataset.game = game
  root.setAttribute('aria-labelledby', 'wb-title')
  root.setAttribute('closedby', 'none')
  root.oncancel = (e) => e.preventDefault()
  const dismiss = (remember = false) => {
    if (opened?.game !== game) return
    opened = undefined
    if (first && remember) {
      seen.add(game)
      try {
        localStorage.setItem(
          getHost() ? storageKey('winter.guide.1.' + game) : 'winter.guide.1.' + game,
          'read'
        )
      } catch {
        /* session only */
      }
    }
    clearInterval(timer)
    signal.abort()
    root.close()
    root.remove()
    onReturn?.()
  }
  opened = { game, close: dismiss }
  let page = 0,
    section = 0,
    tutorial = first
  const tick = () => {
    if (!clock) return
    const strip = root.querySelector('output')
    if (!strip) return
    const value = clock()
    strip.hidden = !value
    if (strip.textContent !== value) strip.textContent = value
  }
  const timer = clock ? window.setInterval(tick, 200) : 0
  const paint = () => {
    const [name, text, tip, art] = slides[page]
    const n = page + 1,
      total = slides.length
    root.dataset.view = tutorial ? 'lesson' : 'guide'
    root.innerHTML = `<div class="wb-box">
   <div class="wb-head"><i></i><h2 id="wb-title">${owner.name}</h2><span>${tutorial ? '新手教学' : '游戏手册'}</span><output hidden></output>
    <button class="wb-x" type="button" data-wb="close" title="${touch ? '关闭' : '关闭 · ' + key('KeyX', game)}" aria-label="关闭手册">${icon('close')}</button>
   </div>
   ${
     tutorial
       ? `<section class="wb-page">
    <div class="wb-art" aria-hidden="true">${art}</div>
    <div class="wb-copy" aria-live="polite"><small>第 ${n} 课　/　共 ${total} 课</small><h3>${name}</h3><p>${text}</p><aside>${tip}</aside></div>
   </section>
   <footer><button class="wb-skip" type="button" data-wb="skip">${first ? '跳过教学' : '返回手册'}</button>
    <div class="wb-dots">${slides.map((_, i) => `<i class="${page === i ? 'on' : ''}"></i>`).join('')}</div>
    <button type="button" data-wb="prev" ${page ? '' : 'disabled'}>上一页</button>
    <button class="wb-go" type="button" data-wb="next">${n === total ? (first ? '进入大厅' : '返回手册') : '下一页'} ${icon('next')}</button></footer>`
       : `<section class="wb-manual">
    <nav aria-label="手册分类">${chapters.map(([s], i) => `<button type="button" data-wb="${i}" aria-pressed="${i === section}">${s}</button>`).join('')}
    <button type="button" data-wb="replay">重看教学 ${icon('next')}</button></nav>
    <article tabindex="0" class="wb-article" aria-label="${chapters[section][0]}">${chapters[section][1]}</article>
   </section>`
   }
  </div>`
    tick()
    root
      .querySelector<HTMLElement>(tutorial ? '[data-wb=next]' : 'nav button[aria-pressed=true]')
      ?.focus({ preventScroll: true })
  }
  const next = (delta: number) => {
    if (!tutorial) return
    if (page + delta >= slides.length) {
      if (first) return dismiss(true)
      tutorial = false
    } else page = Math.max(0, page + delta)
    paint()
  }
  root.onclick = (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-wb]')
    if (!b || b.disabled) return
    const op = b.dataset.wb!
    if (op === 'close') dismiss(true)
    else if (op === 'next') next(1)
    else if (op === 'prev') next(-1)
    else if (op === 'skip') {
      if (first) return dismiss(true)
      tutorial = false
      paint()
    } else if (op === 'replay') {
      page = 0
      tutorial = true
      paint()
    } else {
      section = +op
      paint()
    }
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (!root.open || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
      if (!root.contains(e.target as Node) && document.querySelector('dialog[open]:not(.winter-book)')) return
      e.stopImmediatePropagation()
      if (command(e, scope) === 'KeyX') {
        e.preventDefault()
        if (!e.repeat) dismiss(true)
      } else if (tutorial && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
        e.preventDefault()
        if (!e.repeat) next(e.code === 'ArrowRight' ? 1 : -1)
      }
    },
    { capture: true, signal: signal.signal }
  )
  document.body.append(root)
  paint()
  root.showModal()
  root.querySelector<HTMLElement>(tutorial ? '[data-wb=next]' : 'nav button')?.focus({ preventScroll: true })
}

export function actionClock(name: string, deadline: number, now: number) {
  const left = Math.max(0, Math.ceil((deadline - now) / 1000))
  return (name || '对局进行中') + ' · ' + left + ' 秒'
}
