// Two loopback sessions. The only process controller is the explicit local
// simulation in tests/assurance/preview.sh. Never contact a deployed site.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { preview } from 'vite'
import { launch, watch } from '../../tests/browser-support.mjs'
import { driver } from './driver.mjs'
import { Decoder } from '../src/protocol/wire.ts'

const { FMM_TEST_RESTART_ID: id, FMM_PASS_A, FMM_PASS_B } = process.env
assert(/^[a-f0-9]{64}$/.test(id))
const invoke = (...args) =>
  execFileSync(
    'podman',
    [...(process.env.FMM_TEST_CONNECTION ? ['--connection', process.env.FMM_TEST_CONNECTION] : []), ...args],
    { encoding: 'utf8', windowsHide: true, timeout: 7000 }
  ).trim()
const label = invoke('inspect', '--format', '{{ index .Config.Labels "local.fmm.rehearsal" }}', id)
assert.equal(label, 'restart-browser')
const command = (mode) => {
  assert(['busy', 'auto', 'crash', 'quit'].includes(mode))
  invoke('exec', id, 'bash', '-c', 'echo ' + mode + ' > /tmp/rehearsal')
}
const until = async (check, msg) => {
  for (let i = 0; i < 270; i++) {
    if (await check()) return
    await wait(55)
  }
  throw Error('timeout: ' + msg)
}
const outDir = resolve('tmp/workers/multiplayer')
const csp = readFileSync(resolve(outDir, '_headers'), 'utf8').match(/Content-Security-Policy: ([^\r\n]+)/)[1]
assert(csp.includes('127.0.0.1:18954'))
const base = 'http://127.0.0.1:4390'
const server = await preview({
  root: resolve('.'),
  configFile: false,
  build: { outDir },
  preview: { host: '127.0.0.1', port: 4390, strictPort: true, headers: { 'Content-Security-Policy': csp } },
  logLevel: 'error',
})
const api = driver('http://127.0.0.1:18954', base)
const browser = await launch()
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = watch(p)
const screenshot = (name) => p.screenshot({ path: 'artifacts/arcade/recovery-' + name + '.png' })
mkdirSync('artifacts/arcade', { recursive: true })
let guest,
  table,
  streams = 0,
  welcomes = 0,
  notes = 0
const status = []
p.setDefaultTimeout(22000)
p.on('websocket', (ws) => {
  assert.equal(new URL(ws.url()).hostname, '127.0.0.1')
  const codec = new Decoder()
  streams++
  ws.on('framesent', ({ payload }) => assert(Buffer.isBuffer(payload)))
  ws.on('framereceived', ({ payload }) => {
    assert(Buffer.isBuffer(payload))
    const msg = codec.read(payload).value
    if (!msg) return
    if (msg.type === 'welcome') welcomes++
    if (msg.type === 'service') notes++
    if (msg.op === 'table') table = msg
  })
})
p.on('response', (r) => {
  const path = new URL(r.url()).pathname
  if (path.startsWith('/api/')) status.push([path, r.status()])
})
try {
  await p.addInitScript(() => {
    for (const g of ['mahjong', 'doudizhu', 'property', 'snow'])
      localStorage.setItem('winter.guide.1.' + g, 'read')
  })
  await p.goto(base)
  await p.waitForSelector('#room-state[data-ready]')
  await p.fill('[name=account]', 'visual_a')
  await p.fill('[name=password]', FMM_PASS_A)
  await p.click('#room-submit')
  await p.waitForSelector('#games-open')
  command('busy')
  await p.waitForSelector('#service-note:visible')
  await p.keyboard.press('F3')
  await p.waitForSelector('#network-monitor:visible')
  await until(async () => /5 Hz/.test(await p.innerText('#network-monitor')), 'F3 level')
  assert.equal(await p.locator('#network-monitor :is(button,input,select,textarea,a)').count(), 0)
  await screenshot('guard')
  await p.keyboard.press('F3')
  command('auto')
  await p.waitForSelector('#service-note', { state: 'hidden' })
  const session = await api.post('login', await api.challenge('visual_b', FMM_PASS_B))
  let guestTable
  const observe = (m) => {
    if (m.op === 'table') guestTable = m
  }
  guest = await api.connect(session.token, observe)
  await p.click('#games-open')
  await p.click('#games-menu[open] [data-game=doudizhu]')
  const action = (v) => '.doudizhu [data-mj=' + v + ']'
  await p.click(action('create'))
  await p.check('.doudizhu .mj-pop input[name=autofill]')
  await p.click(action('build'))
  await until(() => table?.code, 'room code')
  guest.send({
    type: 'arcade',
    cmd: { op: 'enter', code: table.code, key: table.key, game: 'doudizhu', watch: false },
  })
  await until(() => guestTable?.key === table.key && guestTable.epoch === table.epoch, 'second seat')
  guest.send({ type: 'doudizhu', cmd: { op: 'ready', key: table.key, epoch: table.epoch, yes: true } })
  await p.click(action('ready'))
  await p.waitForSelector('.doudizhu[data-page=board] [data-card]')
  await until(() => guestTable?.play?.step === table?.play?.step, 'deal ready')
  const before = table,
    other = guestTable
  const t = performance.now()
  command('crash')
  await p.waitForSelector('#room-retry[open]')
  assert.equal(await p.locator('#room-retry').count(), 1)
  await screenshot('offline')
  await guest.closed
  await until(() => welcomes === 2 && table !== before && table?.key === before.key, 'resume board')
  const browserMs = Math.round(performance.now() - t)
  await p.waitForSelector('#service-note:visible')
  assert.equal(table.number, before.number)
  assert.deepEqual(table.play.cards, before.play.cards)
  assert.equal(table.play.step, before.play.step)
  assert.equal(await p.locator('.doudizhu[data-page=board]').count(), 1)
  const timer = p.locator('.doudizhu .mj-timer')
  const remaining = await timer.textContent()
  await p.waitForTimeout(1300)
  assert.equal(await timer.textContent(), remaining, 'held countdown advanced')
  assert(
    await p.locator('#service-note').evaluate((el) => {
      const { left, top, width, height } = el.getBoundingClientRect()
      const old = el.style.pointerEvents
      el.style.pointerEvents = 'auto'
      const onTop = el.contains(document.elementFromPoint(left + width / 2, top + height / 2))
      el.style.pointerEvents = old
      return onTop && el.textContent.includes('重连')
    }),
    'reservation hint covered'
  )
  const seatBadges = () => p.locator('.doudizhu .dd-person small').allTextContents()
  assert.equal((await seatBadges()).filter((v) => v === '重连中').length, 1)
  assert.equal((await seatBadges()).filter((v) => v === '机器人').length, 1)
  await screenshot('reserved')
  const next = await api.post('login', { resume: session.resume })
  guestTable = null
  guest = await api.connect(next.token, observe)
  await until(() => guestTable?.play && guestTable.key === before.key, 'return human')
  assert.deepEqual(guestTable.play.cards, other.play.cards)
  await p.waitForSelector('#room-retry', { state: 'hidden' })
  await p.waitForSelector('#service-note', { state: 'hidden' })
  await p.waitForSelector('.doudizhu[data-page=board] [data-card]')
  await p.waitForTimeout(600)
  assert(!(await seatBadges()).includes('重连中'))
  assert.equal((await seatBadges()).filter((v) => v === '机器人').length, 1)
  await screenshot('returned')
  assert.equal(await p.locator('.doudizhu[data-page=board]').count(), 1)
  assert(!(await p.isVisible('#room-dialog')))
  assert(!(await p.locator('body').evaluate((e) => e.classList.contains('service-held'))))
  assert(notes >= 3 && streams === 2 && status.some(([path, n]) => path === '/api/ticket' && n === 401))
  assert.equal(status.filter(([path, n]) => path === '/api/login' && n === 200).length, 3)
  assert.equal(errors.length, 0, 'unexpected render error')
  console.log(
    'OK real browser loss, backoff, seat wait, exact private cards for both clients and read-only F3',
    JSON.stringify({ browserMs, welcomes, streams, notes })
  )
} catch (e) {
  await screenshot('failed')
  console.log('test stage', { welcomes, streams, notes, status })
  throw e
} finally {
  if (guest?.ws.readyState === 1) await guest.close()
  await browser.close()
  await new Promise((r) => server.httpServer.close(r))
}
