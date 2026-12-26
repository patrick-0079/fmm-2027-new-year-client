import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { beijing, TestClock, deviceNotice, festivalFrame, MIDNIGHT, SHOW } from '../src/rules.ts'

test('Beijing clock, day/night transitions and the absolute 2027 instant', () => {
  assert.equal(new Date(MIDNIGHT).toISOString(), '2026-12-31T16:00:00.000Z')
  assert.equal(beijing(MIDNIGHT - 1).input, '2026-12-31T23:59:59')
  assert.equal(beijing(MIDNIGHT).clock, '00:00')
  const phase = (h) => beijing(MIDNIGHT + h * 3600000)
  assert.equal(phase(3).day, 0)
  assert.ok(phase(6).day > 0 && phase(6).day < 1)
  assert.equal(phase(12).day, 1)
  assert.ok(phase(18).dusk > 0.6)
  assert.equal(phase(22).day, 0)
})

test('both clocks, dimming and exact countdown boundaries', () => {
  const frame = (s) => festivalFrame(MIDNIGHT + s * 1000)
  assert.equal(frame(-86400 * 11).text, '264:00:00')
  assert.equal(frame(-10.001).tv, '')
  assert.equal(frame(-10).tv, '00:00:10')
  assert.equal(frame(-3).text, '00:00:03')
  assert.equal(frame(-4).dim, 0)
  assert.equal(frame(-2.8).dim, 1)
  assert.equal(frame(-0.001).tv, '00:00:01')
  for (const s of [0, 1, 10, 31.999, 32, 85500]) {
    assert.equal(frame(s).tv, '2027')
    assert.equal(frame(s).text, '2027')
  }
  assert.equal(SHOW, 60)
  assert.equal(frame(32).dim, 1)
  assert.equal(frame(57).dim, 1)
  assert.ok(frame(59).dim > 0 && frame(59).dim < 1)
  assert.equal(frame(SHOW).dim, 0)
  assert.equal(frame(74).seconds, 74)
})

test('skipping midnight does not start a second show later', () => {
  assert.equal(festivalFrame(MIDNIGHT - 11000).text, '00:00:11')
  assert.equal(festivalFrame(MIDNIGHT + 86000).seconds, 86)
  assert.equal(festivalFrame(MIDNIGHT + 121000).dim, 0)
  assert.equal(festivalFrame(MIDNIGHT + 121000).seconds, 121)
})

test('debug freeze, scrub, resume and reset do not mutate the system clock', () => {
  const c = new TestClock()
  c.set(MIDNIGHT - 1500, 1000)
  assert.equal(c.now(2000), MIDNIGHT - 500)
  c.pause(true, 2500)
  assert.equal(c.now(30000), MIDNIGHT)
  c.set(MIDNIGHT + 32000, 32000)
  assert.equal(c.now(37000), MIDNIGHT + 32000)
  c.pause(false, 37000)
  assert.equal(c.now(39000), MIDNIGHT + 34000)
  c.reset()
  assert.equal(c.now(40000), 40000)
  assert.equal(c.override, null)
})

test('device prompts allow a landscape tablet and an ultrawide up to 2.4:1', () => {
  assert.equal(deviceNotice(1024, 768, true, false), '')
  assert.equal(deviceNotice(768, 1024, true, false), 'rotate')
  assert.equal(deviceNotice(800, 400, true, true), 'phone')
  assert.equal(deviceNotice(800, 800, false, false), 'narrow')
  assert.equal(deviceNotice(2400, 1000, false, false), '')
  assert.equal(deviceNotice(2500, 1000, false, false), 'wide')
})

test('HD screen warning uses physical pixels, neither orientation nor the playable viewport', () => {
  const check = (width, height, scale) => deviceNotice(520, 320, true, false, { width, height, scale })
  assert.equal(check(1279, 720, 1), 'resolution')
  assert.equal(check(719, 1600, 1), 'resolution')
  assert.equal(check(640, 359, 2), 'resolution')
  assert.equal(check(1280, 720, 1), '')
  assert.equal(check(360, 640, 2), '')
  assert.equal(check(520, 320, 3), '')
  assert.equal(check(0, 0, 1), '')
})
