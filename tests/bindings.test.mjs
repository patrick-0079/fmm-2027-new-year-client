import test from 'node:test'
import assert from 'node:assert/strict'
import { Keymap, defaults, group } from '../src/core/bindings.ts'
test('Rebinding retires the old physical key and refuses collisions across shared contexts', () => {
  const k = new Keymap()
  for (const a of k.actions) assert.equal(k.bind(a.id, a.code), '')
  assert.match(k.bind('bag', 'KeyW'), /向前/)
  assert.match(k.bind('bag', 'KeyX'), /关闭/)
  assert.equal(k.bind('bag', 'KeyJ'), '')
  assert.equal(k.command('KeyB', 'play'), '')
  assert.equal(k.command('KeyJ', 'play'), 'KeyB')
  assert.equal(k.command('KeyJ', 'backpack'), 'KeyB')
  assert.equal(k.command('KeyJ', 'wardrobe'), 'KeyJ')
  assert.equal(k.bind('camera', 'KeyS').includes('向后'), true)
  assert.equal(k.bind('download', 'KeyJ'), '')
  assert.equal(k.command('KeyJ', 'photo-page'), 'KeyS')
  for (const key of ['Tab', 'ControlLeft', 'Escape', 'F5', 'AltLeft', 'MetaRight', '<unsafe>', '__proto__'])
    assert.ok(k.bind('camera', key))
})
test('Swaps survive persistence and invalid or conflicting stored controls are discarded', () => {
  const k = new Keymap()
  assert.equal(k.bind('forward', 'KeyI'), '')
  assert.equal(k.bind('backward', 'KeyW'), '')
  assert.equal(k.bind('forward', 'KeyS'), '')
  const restored = new Keymap(defaults, k.saved())
  assert.equal(restored.command('KeyS'), 'KeyW')
  assert.equal(restored.command('KeyW'), 'KeyS')
  restored.reset()
  assert.deepEqual(restored.saved(), {})
  assert.deepEqual(new Keymap(defaults, { forward: 'KeyQ', use: 'KeyF', wave: 'Escape' }).saved(), {})
})
test('An activity extends controls without imposing its own bindings on the garden', () => {
  const ext = group(
    'snow',
    ['fight'],
    [
      ['throw', 'throw', 'KeyQ'],
      ['score', 'scoreboard', 'Tab'],
    ]
  )
  const k = new Keymap([...defaults, ...ext])
  assert.equal(k.bind('throw', 'KeyW'), '')
  assert.equal(k.command('KeyW', 'fight'), 'KeyQ')
  assert.equal(k.command('KeyW', 'play'), 'KeyW')
  assert.match(k.bind('score', 'KeyW'), /throw/)
  assert.match(k.bind('throw', 'KeyX'), /关闭/)
})

test('legacy End shortcuts survive the passport upgrade and reset restores the new default', () => {
  const keys = new Keymap(defaults, { wave: 'End' })
  assert.equal(keys.command('End'), 'KeyF')
  assert.equal(keys.command('F8'), 'End')
  assert.equal(new Keymap(defaults, keys.saved()).command('End'), 'KeyF')
  keys.reset()
  assert.equal(keys.command('End'), 'End')
})

test('existing bag and wave keys survive both new defaults, including a second save', () => {
  const keys = new Keymap(defaults, { wave: 'End', bag: 'Quote', camera: 'Backslash' })
  for (const current of [keys, new Keymap(defaults, keys.saved())]) {
    assert.equal(current.command('Quote'), 'KeyB')
    assert.equal(current.command('Quote', 'backpack'), 'KeyB')
    assert.equal(current.command('End'), 'KeyF')
    assert.equal(current.command('Backslash'), 'KeyP')
    assert.equal(current.command('F8'), 'End')
    assert.equal(current.command('F2'), 'Quote')
    assert.equal(current.code('Quote'), 'F2')
    assert.equal(current.command('KeyB'), '')
  }
  keys.reset()
  assert.equal(keys.command('Quote'), 'Quote')
  assert.equal(keys.command('KeyB'), 'KeyB')
})
