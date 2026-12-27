import assert from 'node:assert/strict'
import { checkCameraLayout } from './browser-support.mjs'

const ids = ['joystick', 'crouch', 'jump', 'use', 'action']
const pad = (id) => '[data-pad="' + id + '"]'

async function boxes(page, edit) {
  const selectors = ids.map((id) => (edit ? pad(id) : '#' + id))
  const rects = await page.evaluate(
    (items) => {
      const rect = (s) => {
        const r = document.querySelector(s).getBoundingClientRect()
        return [r.x, r.y, r.width, r.height].map(Math.round)
      }
      return items.map(rect)
    },
    [...selectors, edit ? '#layout-belt' : '#belt']
  )
  for (const [i, [x, y, w, h]] of rects.entries()) {
    if (!edit && ids[i] === 'action' && !w) continue
    assert(w && h && x >= 0 && y >= 0, selectors[i] + ' visible')
    assert(x + w <= page.viewportSize().width && y + h <= page.viewportSize().height)
    for (const [u, v, a, b] of rects.slice(0, i)) {
      assert(x + w <= u || u + a <= x || y + h <= v || v + b <= y, JSON.stringify(rects))
    }
  }
  return rects
}

export async function touchLayout(page, touch) {
  const tap = (s) => page.tap(s)
  const edit = async () => {
    await tap('#menu')
    await tap('#edit-touch')
    await page.waitForSelector('#layout-keys button')
  }
  const save = async () => {
    await tap('#layout-save')
    await tap('#resume')
    await page.waitForSelector('#panel', { state: 'hidden' })
  }
  const reload = async () => {
    await page.reload()
    await page.waitForFunction(() => window.game?.worldLoaded)
    if (await page.isVisible('#accept')) await tap('#accept')
  }
  // At tablet height, Save and Cancel sit above the settings dialog.
  // Their trailing click must not dismiss the next page.
  await page.setViewportSize({ width: 1024, height: 768 })
  await reload()
  await edit()
  await tap('#layout-cancel')
  await page.waitForSelector('#options:visible')
  await tap('#edit-touch')
  await save()
  await page.setViewportSize({ width: 812, height: 375 })
  await reload()
  const original = await boxes(page, false)
  await edit()
  assert.equal(await page.locator('#layout-scenes button').count(), 1)
  const initial = await boxes(page, true)
  await touch.down(0, pad('joystick'))
  await touch.move(0, 120, -36)
  await touch.cancel()
  await page.waitForFunction(
    (x) => document.querySelector('[data-pad=joystick]').getBoundingClientRect().x === x,
    initial[0][0]
  )
  assert.deepEqual(await boxes(page, true), initial)
  await tap('#layout-mirror')
  assert((await boxes(page, true))[0][0] > 600)
  await tap('#layout-cancel')
  await tap('#resume')
  assert.deepEqual(await boxes(page, false), original)
  await edit()
  for (const [i, id] of ids.entries()) {
    const [dx, dy] = [
      [0, -54],
      [66, -10],
      [-20, 28],
      [-48, 8],
      [-55, -64],
    ][i]
    const [x, y] = initial[i]
    await touch.down(0, pad(id))
    await touch.move(0, dx, dy)
    await touch.up(0)
    await page.waitForFunction(
      ([id, x, y]) => {
        const r = document.querySelector('[data-pad="' + id + '"]').getBoundingClientRect()
        return r.x !== x || r.y !== y
      },
      [id, x, y]
    )
    assert.equal(await page.locator('[aria-pressed=true][data-pad]').getAttribute('data-pad'), id)
  }
  await tap(pad('jump'))
  for (const [id, n] of [
    ['size', 120],
    ['fade', 35],
  ]) {
    await page.locator('#layout-' + id).evaluate((el, n) => {
      el.value = String(n)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, n)
  }
  await tap('#layout-mirror')
  const saved = await boxes(page, true)
  assert(saved[0][0] > 600)
  assert.equal(saved[2][2], 82)
  await save()
  const verify = async () => {
    const actual = await boxes(page, false)
    assert.deepEqual(actual.slice(0, 4), saved.slice(0, 4))
    assert.equal(await page.locator('#jump').evaluate((el) => getComputedStyle(el).opacity), '0.65')
  }
  await verify()
  await reload()
  await verify()
  for (const [width, height] of [
    [520, 320],
    [568, 320],
    [320, 568],
    [1280, 720],
    [812, 375],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    await boxes(page, false)
  }
  await verify()
  await tap('#belt [data-item="lantern"]')
  await touch.down(0, '#joystick', 0, -24)
  await touch.tap(1, '#crouch')
  await touch.tap(1, '#use')
  await page.waitForFunction(() => game.crouching && game.lamp && game.speed > 0)
  await touch.tap(1, '#crouch')
  await touch.tap(1, '#jump')
  await page.waitForFunction(() => !game.grounded)
  await touch.up(0)
  const yaw = await page.evaluate(() => game.yaw)
  await touch.down(0, { x: 269, y: 210 })
  await touch.move(0, 48, 0)
  await touch.up(0)
  await page.waitForFunction((old) => Math.abs(game.yaw - old) > 0.05, yaw)
  await page.evaluate(() => game.teleport(15.6, 27.6, -0.5094, -0.106, 0.0695))
  await page.waitForFunction(() => game.near()?.id === 'post')
  await page.waitForSelector('#action')
  assert.deepEqual((await boxes(page, false))[4], saved[4])
  await tap('#action')
  await page.waitForSelector('#mailbox')
  await tap('#back')
  await tap('#equip-camera')
  await tap('#shutter')
  await page.waitForSelector('#last-shot')
  for (const [width, height] of [
    [520, 320],
    [320, 568],
    [812, 375],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    await checkCameraLayout(page, '#last-shot')
  }
  await tap('#equip-camera')
  await page.waitForSelector('#viewfinder', { state: 'hidden' })
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await verify()
  await edit()
  await tap('#layout-reset')
  await save()
  await reload()
  assert.deepEqual(await boxes(page, false), original)
  console.log('OK custom touch layout: drag all keys, mirror, preview, resize, reload, play, reset')
}
