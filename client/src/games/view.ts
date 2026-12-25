import type { Game } from './catalog.ts'
import { icon } from '../tables/panels.ts'

const people = `<svg viewBox="0 0 22 17" fill="currentColor" aria-hidden="true"><path d="M5 1h4v1h1v5H9v1H5V7H4V2h1zM4 10h6v1h2v2h1v3H1v-3h1v-2h2z"/><path d="M13 3h4v1h1v4h-1v1h-4V8h-1V4h1zm0 8h5v1h2v2h1v2h-6v-4h-2z" opacity=".77"/></svg>`

function card(g: Game) {
  return `<button type="button" class="game-choice" data-game="${g.id}">
    <span class="game-art" aria-hidden="true"><span></span></span>
    <span class="game-caption">
      <strong>${g.name}</strong>
      <span class="game-desc">${people}<span>${g.seats}</span><i></i>${g.genre}</span>
      ${icon('next')}
    </span>
    <kbd aria-hidden="true"></kbd>
  </button>`
}
export function content(choices: readonly Game[]) {
  return `<header class="games-heading">
    <button type="button" class="games-tool" data-games="back">${icon('back')}</button>
    <h1 id="games-title">小游戏</h1>
    <button type="button" class="games-tool" data-games="sound"></button>
  </header>
  <div class="game-choices">${choices.map(card).join('')}</div>`
}
