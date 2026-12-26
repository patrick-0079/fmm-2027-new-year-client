import { test } from 'node:test'
import assert from 'node:assert/strict'
import { available, games, opensGame } from '../src/games/catalog.ts'
import { content } from '../src/games/view.ts'
import { defaults, Keymap } from '../../src/core/bindings.ts'
import { acceptInvite, acceptsInviteKey } from '../src/games/invitation-key.ts'

test('invitation acceptance uses a single key, skips held keys, modifiers and IME', () => {
  const keys = new Keymap([...defaults, acceptInvite])
  const press = (overrides) => acceptsInviteKey(keys, { code: 'Digit0', key: '0', ...overrides })
  assert(press())
  assert(press({ code: 'Numpad0' }))
  assert(!press({ code: 'Numpad0', key: 'Insert' }))
  for (const flag of [
    'defaultPrevented',
    'repeat',
    'ctrlKey',
    'altKey',
    'metaKey',
    'shiftKey',
    'isComposing',
  ])
    assert(!press({ [flag]: true }), flag)
  assert(!press({ keyCode: 229 }))
})

test('invite remapping shares conflicts across lobbies and survives save, reload and reset', () => {
  const actions = [
    ...defaults,
    acceptInvite,
    { id: 'music', code: 'KeyM', name: '棋局声音', contexts: ['property'] },
  ]
  const keys = new Keymap(actions)
  assert.match(keys.bind('acceptInvite', 'KeyW'), /已用于.*向前/)
  assert.match(keys.bind('acceptInvite', 'KeyT'), /已用于.*自拍/)
  assert.match(keys.bind('acceptInvite', 'Enter'), /保留/)
  assert.match(keys.bind('music', 'Digit0'), /已用于.*接受/)
  assert.match(keys.bind('acceptInvite', 'End'), /已用于.*游园册/)
  const legacy = new Keymap(actions, { acceptInvite: 'End' })
  assert(acceptsInviteKey(legacy, { code: 'End', key: 'End' }))
  assert.equal(legacy.code('End', 'play'), 'F8')
  const both = new Keymap(actions, { acceptInvite: 'End', bag: 'Quote' })
  assert(acceptsInviteKey(both, { code: 'End', key: 'End' }))
  assert.equal(both.command('Quote'), 'KeyB')
  assert.equal(both.command('F8'), 'End')
  assert.equal(both.command('F2'), 'Quote')
  assert.equal(keys.bind('bag', 'F2'), '')
  assert.equal(keys.bind('bag', 'KeyB'), '')
  assert.equal(keys.bind('acceptInvite', 'F8'), '')
  const restored = new Keymap(actions, keys.saved())
  for (const scope of ['play', 'camera', 'lobby', 'mahjong', 'doudizhu', 'property']) {
    assert.equal(restored.code('Digit0', scope), 'F8')
    assert.equal(restored.command('Digit0', scope), '')
  }
  assert(!acceptsInviteKey(restored, { code: 'Digit0', key: '0' }))
  assert(acceptsInviteKey(restored, { code: 'F8', key: 'F8' }))
  restored.reset()
  assert(acceptsInviteKey(restored, { code: 'Digit0', key: '0' }))
})

test('launcher shows healthy game capabilities independently and keeps a stable order', () => {
  const order = ['mahjong', 'doudizhu', 'snow', 'property']
  for (let mask = 0; mask < 1 << order.length; mask++) {
    const enabled = order.filter((_, index) => (mask & (1 << index)) !== 0)
    const clubs = Object.fromEntries([...enabled].reverse().map((id) => [id, { show() {} }]))
    const choices = available(clubs)
    const menu = content(choices)
    assert.deepEqual(
      choices.map((g) => g.id),
      enabled
    )
    assert.deepEqual(
      [...menu.matchAll(/data-game="(\w+)"/g)].map((m) => m[1]),
      enabled
    )
    for (const g of games) assert.equal(menu.includes(g.name), enabled.includes(g.id))
  }
})

test('one choice per game with unambiguous hotkeys, seats, and no room or match actions', () => {
  const menu = content(games)
  assert.equal(new Set(games.map((g) => g.shortcut)).size, games.length)
  assert(opensGame('KeyN'))
  assert(!opensGame('KeyX'))
  for (const game of games) {
    assert(opensGame(game.shortcut))
    assert.notEqual(game.shortcut, 'KeyN')
    assert(menu.includes(game.seats) && menu.includes(game.genre))
  }
  assert.doesNotMatch(menu, /data-path=|data-mode=|data-mj=|data-play=/)
})
