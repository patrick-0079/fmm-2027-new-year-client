import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { PerspectiveCamera, Vector3 } from 'three'
import { boardChoices, pathPreview } from '../src/property/explain.ts'
import { placeSign } from '../src/property/labels.ts'
import { overview } from '../src/snow/audience.ts'
import { maps } from '../src/snow/layout.ts'
import { spectate, viewerBar } from '../src/arcade/spectate.ts'
import { checkGallery } from '../../server/tests/arcade-gallery.mjs'

const seats = Array.from({ length: 4 }, (_, i) => ({
  name: i ? '冬青' + i : '雪<foo>&"夜',
  bot: i === 2,
  points: 50000,
}))
test('mahjong observers see every hand and bot with no player controls or injected markup', () => {
  const hand = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 34, 35, 36]
  const t = {
    type: 'mahjong',
    watch: true,
    self: null,
    round: 0,
    dealer: 2,
    seats,
    play: {
      remaining: 12,
      dora: [8],
      turn: 2,
      claim: null,
      visibleHands: seats.map(() => hand),
      hands: seats.map(() => ({
        count: hand.length,
        river: [{ tile: 33, side: true, taken: false }],
        melds: [],
      })),
    },
  }
  checkGallery(t)
  const first = spectate(t)
  assert.equal(first.rows.length, 4)
  assert.match(first.rows[0], /雪&lt;foo&gt;&amp;&quot;夜/)
  assert.match(first.rows[2], /机器人/)
  assert.match(first.rows[2], /出牌中/)
  assert.match(first.ranking, /持点.*累计净分.*50000<\/b><b>±0/s)
  assert.doesNotMatch(first.ranking, /<button|<foo>|data-mj=/)
  for (const [i, row] of first.rows.entries()) {
    assert.match(row, new RegExp(`data-dealt="${i}"`))
    assert.doesNotMatch(row, /<button|<foo>|data-mj=/)
    assert.equal(row.match(/class="mj-tile\b/g)?.length, hand.length + 1)
  }
  t.play.claim = 1
  const second = spectate(t)
  assert.match(second.rows[2], /等待应答/)
  assert.deepEqual(
    first.rows.map((row, i) => row === second.rows[i]),
    [true, true, false, true]
  )
  assert.throws(() => checkGallery({ ...t, watch: false }))
  assert.throws(() => checkGallery({ ...t, play: { ...t.play, choices: [] } }))
})
test('spectators keep the settled lineup, net score and original stake through a roster change', () => {
  const t = {
    type: 'mahjong',
    watch: true,
    self: null,
    seats,
    play: null,
    initialPoints: 50000,
    scoreReset: true,
    report: {
      names: ['原玩家', '乙', '丙', '丁'],
      points: [-2000, 60000, 64000, 77000],
      delta: [1500, -2500, -1500, 1500],
      carried: 1000,
    },
  }
  const body = spectate(t).counters
  assert.match(body, /本局增减.*持点.*累计净分.*原玩家.*\+1500.*-2000.*−52000/s)
  assert.match(body, /立直棒 1000.*原阵容续局.*全桌重置/s)
  assert.doesNotMatch(body, /冬青|<button/)
})
test('hanchan spectators see server ranking, claimed sticks and an automatic restart notice', () => {
  const t = {
    type: 'mahjong',
    mode: 'hanchan',
    watch: true,
    self: null,
    seats,
    play: null,
    round: 7,
    initialPoints: 25000,
    finished: true,
    report: {
      names: ['甲', '乙', '<丙>', '丁'],
      ranking: [2, 3, 0, 1],
      points: [26000, 15000, 33000, 26000],
      delta: [0, 0, 1000, -1000],
      carried: 0,
      finalSticks: 1,
      finalRecipient: 2,
    },
  }
  const body = spectate(t).counters
  assert.match(body, /半庄结束.*最终排名.*&lt;丙&gt;.*\+1000.*33000.*\+8000.*丁.*甲.*乙/s)
  assert.match(body, /剩余立直棒 1 根，&lt;丙&gt; 获得 \+1000 点.*全员准备后自动开始新半庄/s)
  assert.doesNotMatch(body, /冬青|<丙>|<button|带入|轮庄/)
})
test('landlord spectators can inspect dealt cards while the three unassigned bottom cards stay hidden', () => {
  const visibleHands = seats.slice(0, 3).map((_, i) => Array.from({ length: 17 }, (_, j) => 17 * i + j))
  const t = {
    type: 'doudizhu',
    self: null,
    watch: true,
    seats: seats.slice(0, 3).map((s, i) => ({ ...s, points: [-6, 3, 3][i] })),
    play: {
      landlord: null,
      turn: 0,
      bottom: null,
      base: 0,
      multiple: 1,
      counts: [17, 17, 17],
      visibleHands,
      moves: [null, null, null],
      bids: [null, null, null],
    },
  }
  checkGallery(t)
  const a = spectate(t)
  assert.equal(a.counters.match(/dd-back/g)?.length, 3)
  assert.match(a.rows[0], /叫分中/)
  assert.match(a.ranking, /累计分.*\+3.*−6/s)
  Object.assign(t.play, { landlord: 1, bottom: [51, 52, 53], base: 3, counts: [17, 20, 17] })
  visibleHands[1].push(...t.play.bottom)
  checkGallery(t)
  const b = spectate(t)
  assert.match(b.rows[1], /地主/)
  assert.equal(b.rows[1].match(/class="dd-card\b/g)?.length, 20)
  assert.doesNotMatch(b.counters, /dd-back/)
  assert.doesNotMatch(b.rows.join(''), /<button|data-mj=/)
  t.report = {
    names: t.seats.map((s) => s.name),
    bots: [false, false, true],
    points: [-9, 9, 0],
    delta: [-3, 6, -3],
  }
  t.play = null
  const end = spectate(t)
  assert.match(end.counters, /机器人/)
  assert.match(end.counters, /本局增减.*累计分.*−3.*−9.*\+6.*\+9.*−3.*±0/s)
  assert.doesNotMatch(end.counters, /持点|净分/)
  assert.doesNotMatch(end.counters, /<button|<foo>/)
  assert.equal(end.rows.length, 0)
})
test('all spectator bars have an accessible exit with the configured binding', () => {
  for (const game of ['mahjong', 'doudizhu', 'property', 'snow']) {
    const view = viewerBar(game, '<示例>', 234567, 'K')
    assert.match(view, /观战/)
    assert.match(view, /房间 234567/)
    assert.match(view, /aria-label="退出观战 K"/)
    assert.doesNotMatch(view, /<示例>/)
    assert.equal(view.includes('data-arc="sound"'), ['mahjong', 'doudizhu'].includes(game))
  }
})
test('the overhead camera contains all five arenas at supported landscape aspect ratios', () => {
  for (const map of maps)
    for (const aspect of [4 / 3, 16 / 10, 16 / 9, 844 / 390, 2.4])
      for (const fov of [45, 60, 75]) {
        const camera = new PerspectiveCamera(fov, aspect, 0.1, 240)
        const v = overview(map, aspect, fov)
        camera.position.set(v.x, v.y, v.z)
        camera.lookAt(0, 0, 0)
        camera.updateMatrixWorld()
        for (const x of [-map.halfWidth, map.halfWidth])
          for (const z of [-map.halfDepth, map.halfDepth]) {
            const pt = new Vector3(x, 0, z).project(camera)
            assert(
              Math.abs(pt.x) < 0.92 && Math.abs(pt.y) < 0.92 && Math.abs(pt.z) < 1,
              JSON.stringify({ camera: aspect, map: map.name, x, z, projected: pt })
            )
          }
      }
})

test('fork preview stops at a forced block, offers a manual shield and spends auto shields in order', () => {
  const b = { tiles: Array.from({ length: 6 }, (_, k) => ({ next: (k + 1) % 6, alt: null })) }
  const p = {
    hand: [],
    players: [{ team: 0 }, { team: 1 }],
    round: 3,
    turn: 0,
    remaining: 4,
    reverse: false,
    traps: [
      [1, 1],
      [3, 6],
    ],
    autoGuard: false,
  }
  const see = () => [...pathPreview(p, b, 1).ends]
  assert.deepEqual(see(), [1])
  assert.deepEqual([...pathPreview(p, b, 1).tiles], [1])
  p.hand = [15]
  assert.deepEqual(see(), [1, 3])
  p.autoGuard = true
  assert.deepEqual(see(), [3])
  p.hand = [15, 15]
  assert.deepEqual(see(), [4])
  p.players[0].protected = 3
  p.hand = []
  assert.deepEqual(see(), [4])
  p.players[0].protected = 2
  p.players[1].team = 0
  assert.deepEqual(see(), [3])
  p.reverse = true
  assert.deepEqual([...pathPreview(p, b, 5).ends], [3])
})

test('only current server-sanctioned board cards can target squares, retaining action indices', () => {
  const hand = [12, 8, 3, 10, 0, 4]
  const choices = [
    { op: 'roll' },
    ...hand.map((_, slot) => ({ op: 'card', slot, target: slot + 2 })),
    { op: 'card', slot: 0, target: 42 },
  ]
  const table = { self: 1, play: { actor: 1, hand, choices } }
  assert.deepEqual(
    [...boardChoices(table, 0)],
    [
      [2, 1],
      [42, 7],
    ]
  )
  for (let slot = 1; slot < 4; slot++)
    assert.deepEqual([...boardChoices(table, slot)], [[slot + 2, slot + 1]])
  for (const slot of [-1, 4, 5, 6]) assert.equal(boardChoices(table, slot).size, 0)
  for (const state of [{ watch: true }, { self: 0 }, { play: null }])
    assert.equal(boardChoices({ ...table, ...state }, 0).size, 0)
  table.play.choices = []
  assert.equal(boardChoices(table, 0).size, 0)
})

test('projected ownership labels avoid the toolbar and other labels without moving their arrows', () => {
  const taken = [{ left: 80, right: 200, top: 12, bottom: 49 }]
  const at = (x) => placeSign(x, 50, 75, 68, 20, 24, 844, 390, taken)
  const a = at(105)
  assert.equal(a.position, 'below')
  const b = at(164)
  assert(b.position === 'below' && b.left >= a.left + 68)
  assert.equal(b.left + b.tip, 164)
  assert.equal(at(-1), undefined)
  assert.equal(at(900), undefined)
  const narrow = placeSign(110, 50, 66, 98, 20, 23, 140, 65, [{ left: 0, right: 90, top: 0, bottom: 65 }])
  assert(narrow.compact)
  const besideRoll = placeSign(867, 365, 418, 49, 18, 26, 1024, 768, [
    { left: 840, top: 307, right: 1008, bottom: 430 },
  ])
  assert.equal(besideRoll.position, 'left')
  assert(besideRoll.left + 49 < 840)
})

test('property rent preview follows the inspecting player, spectator view identifies the acting pawn', async () => {
  const { quoteLines } = await import('../src/property/explain.ts')
  const t = { self: 1, seats: [{ name: '甲' }, { name: '乙' }] }
  const p = {
    turn: 0,
    players: [
      { team: 0, cash: 80 },
      { team: 1, cash: 200 },
    ],
    plots: [[2, 0, 0, false, 120]],
    inflation: 100,
    subsidies: [0, 30],
  }
  const quote = () => quoteLines(t, p, 2, [2, 120, 400, 240, 410, 451, 0], 0)
  assert.match(quote(), /应付 84（补贴 36）/)
  t.watch = true
  assert.match(quote(), /行动者「甲」 · 己方免租/)
  t.watch = false
  p.turn = 1
  t.self = 0
  assert.match(quote(), /己方免租/)
  p.plots[0][3] = true
  assert.match(quote(), /已抵押 · 免租/)
})
test('shop shows shortfalls without creating a command for an unavailable card', async (ctx) => {
  // The panel imports the browser's key-binding styles. Node only needs its markup.
  const css = registerHooks({
    load(url, context, next) {
      return url.endsWith('.css') ? { source: '', format: 'module', shortCircuit: true } : next(url, context)
    },
  })
  ctx.after(() => css.deregister())
  const { actionButtons, describe } = await import('../src/property/panels.ts')
  const t = { self: 0, rules: { cards: 'normal' } }
  const p = {
    players: [{ cash: 260, count: 5 }],
    actor: 0,
    turn: 0,
    phase: 'shop',
    offers: [
      [2, 400],
      [0, 200],
      [3, 500],
    ],
    choices: [{ op: 'item', card: 0, cost: 200 }, { op: 'skip' }],
    plots: [],
  }
  const b = { tiles: [{ site: 'shop' }, { site: 'card' }, { site: 'station' }], map: 'town' }
  const buttons = actionButtons(p, t, b)
  assert.equal(buttons.match(/ disabled/g).length, 2)
  assert.match(buttons, /现金还差 140.*data-act="0".*现金还差 240.*data-act="1"/s)
  assert.doesNotMatch(describe(2, b, t, p), /许愿喷泉/)
  t.rules.cards = 'off'
  assert.match(describe(0, b, t, p), /已关闭.*400/)
  t.rules.cards = 'normal'
  p.players[0].count = 6
  assert.match(describe(1, b, t, p), /手牌已满.*400/)
})
