import { test } from 'node:test'
import assert from 'node:assert/strict'
import { face, dora, tile, tileName } from '../src/mahjong/tiles.ts'
import { rank, roundName, wind, tableLabel, netPoints } from '../src/mahjong/protocol.ts'
import { createSettings, modePicker } from '../src/tables/panels.ts'
import { menu, ready, scores, result, waiting } from '../src/mahjong/panels.ts'
import { board, hint } from '../src/mahjong/table.ts'
import { listen, waitPanel } from '../src/mahjong/hints.ts'

function table(stake = 50000) {
  return {
    type: 'mahjong',
    code: 125674,
    self: 2,
    dealer: 1,
    number: 0,
    honba: 0,
    round: 0,
    sticks: 0,
    play: null,
    seats: ['一', '二', '<b>&"三', '四'].map((name) => ({ name, points: stake, away: false, ready: false })),
  }
}

test('mahjong: 37 distinct tile faces, red fives and dora wrap in each suit', () => {
  const ids = Array.from({ length: 37 }, (_, i) => i)
  assert.equal(new Set(ids.map(tileName)).size, 37)
  for (const i of ids) {
    assert.doesNotMatch(tile(i), /undefined|NaN/)
    assert(tile(i).includes('title="' + tileName(i) + '"'))
  }
  assert.deepEqual([34, 35, 36].map(face), [4, 13, 22])
  assert.deepEqual([8, 17, 26, 30, 33, 34, 35, 36].map(dora), [0, 9, 18, 27, 31, 5, 14, 23])
})

test('numbered suits have a matching corner rank and the red fives retain their marks', () => {
  for (let i = 0; i < 37; i++) {
    const rank = tile(i).match(/font-family="Arial,sans-serif"[^>]*>(\d)<\/text>/)?.[1]
    assert.equal(rank, face(i) < 27 ? String((face(i) % 9) + 1) : undefined)
    if (face(i) > 18 && face(i) < 27) assert.equal(tile(i).match(/M-5-12Q/g)?.length, (face(i) % 9) + 1)
    assert.equal(tile(i).includes('M53 3l7 7'), i >= 34)
  }
})

test('compact waits keep the warning visible, opening reveals all hand information', () => {
  assert.equal(listen([], null, false), '')
  const waits = [
    [10, 1, 4],
    [32, 2, 6],
  ]
  const closed = listen(waits, null, false)
  assert.match(closed, /aria-expanded="false".*听 2 种.*舍牌振听.*id="mj-wait-info" hidden/s)
  const open = listen(waits, 32, true)
  assert.match(open, /aria-expanded="true".*当前无役.*present.*仅自摸.*宝牌不能单独作役/s)
  assert.doesNotMatch(open, /id="mj-wait-info" hidden/)
  for (const [mask, warning] of [
    [0, '当前无役'],
    [8, '同巡振听'],
    [16, '立直振听'],
  ])
    assert(listen([[0, 2, mask]], null, false).includes('<em>' + warning + '</em>'))
})

test('the wide discard preview groups results without dropping a face or changing waits', () => {
  const waits = Array.from({ length: 9 }, (_, i) => [i, i % 5, [3, 2, 0][i % 3]])
  const unchanged = structuredClone(waits)
  const html = waitPanel(waits, '打九索', null, true)
  assert.match(html, /听 9 种.*可荣和.*仅自摸.*当前无役/s)
  for (const [id, n] of waits) assert(html.includes(tile(id) + n + '</span>'))
  assert.deepEqual(waits, unchanged)
})

test('mahjong: room, rejoin and between-hand controls require a complete lineup', () => {
  const t = table()
  assert.match(menu(false, null), /创建房间.*输入房间号.*随机加入/s)
  assert.match(menu(true, null), /maxlength="6"/)
  assert.doesNotMatch(menu(false, t.code), /创建房间|随机加入/)
  assert.match(menu(false, t.code), /125674.*回到牌桌/s)
  assert.match(ready(t), /确认开局/)
  t.seats[0].ready = t.seats[1].ready = t.seats[3].ready = true
  assert.match(ready(t), /3 \/ 4/)
  t.number = 1
  assert.match(ready(t), /确认下一局/)
  t.seats[t.self].ready = true
  assert.match(ready(t), /取消准备/)
  t.seats[0] = null
  assert.match(ready(t), /disabled/)
  assert.match(waiting(t), /等待入座/)
})

test('mahjong: creation defaults to endless and the mode is only sent for mahjong', () => {
  const root = (mode) => ({
    querySelector: (key) => (key === 'select[name=mode]' ? { value: mode } : null),
  })
  assert.match(
    modePicker('mahjong'),
    /name="mode".*value="endless">无尽 · 50,000 点.*value="hanchan">半庄 · 25,000 点.*南四局结束/
  )
  assert.equal(modePicker('doudizhu'), '')
  assert.equal(createSettings('mahjong', root()).mode, 'endless')
  assert.equal(createSettings('mahjong', root('hanchan')).mode, 'hanchan')
  assert(!('mode' in createSettings('doudizhu', root('hanchan'))))
  assert.equal(tableLabel({ round: 0 }), '无尽 · 东一局')
  assert.equal(tableLabel({ round: 7, mode: 'hanchan' }), '半庄 · 南四局')
  assert.match(tableLabel({ round: 7, mode: 'hanchan', finished: true }), /南四局 · 已结束/)
  assert.equal(tableLabel({ round: 8, mode: 'endless' }), '无尽 · 西一局')
  assert.equal(netPoints(35000, { mode: 'hanchan' }), 10000)
  assert.equal(netPoints(35000, { mode: 'endless' }), -15000)
})

test('mahjong: hanchan uses the 25,000-point stake both during play and after a lineup change', () => {
  const t = { ...table(25000), mode: 'hanchan', number: 4, round: 3 }
  t.seats[0].points = -1200
  assert.match(waiting(t), /半庄 · 东四局/)
  assert.match(scores(t), /半庄 · 东四局.*-1200<\/b><b>−26200/s)
  t.scoreReset = true
  for (const body of [waiting(t), scores(t)]) {
    assert.match(body, /重置为每人 25,000 点.*东一局重抽庄/)
    assert.doesNotMatch(body, /50,000|终局|半庄结束/)
  }
})

test('mahjong: restored hands use the old stake only until the next reset', () => {
  const t = { ...table(25000), initialPoints: 25000, mode: 'endless', scoreReset: true }
  assert.match(scores(t), /重置为每人 50,000 点.*25000<\/b><b>±0/s)
  assert.equal(netPoints(42000, { mode: 'hanchan', initialPoints: 50000 }), -8000)
  t.seats.fill(null, 1)
  t.fill = true
  t.scoreReset = false
  assert.match(waiting(t), /在座玩家全部确认后，机器人补齐空位.*0 \/ 1.*机器人 · 普通/s)
  t.fill = false
  assert.doesNotMatch(waiting(t), /机器人 · 普通/)
})

test('mahjong: final order uses the reported tiebreak and award even after seats change', () => {
  const report = {
    names: ['<甲>', '乙', '丙', '丁'],
    ranking: [0, 3, 1, 2],
    points: [50000, 26000, -2000, 26000],
    delta: [2000, 0, -1000, -1000],
    deposits: [0, 0, 1000, 1000],
    finalSticks: 2,
    finalRecipient: 0,
    round: 7,
    honba: 2,
    dealer: 2,
    reason: '荒牌流局',
    ready: [0, 1, 2, 3],
    carried: 0,
    repeat: false,
  }
  const t = {
    ...table(),
    report,
    number: 10,
    round: 7,
    mode: 'hanchan',
    initialPoints: 25000,
    finished: true,
  }
  t.seats[1].name = '新玩家'
  t.seats[3] = null
  t.fill = true
  for (const text of [result(report, t), scores(t)]) {
    assert.match(text, /半庄结束 · 最终排名.*南四局.*&lt;甲&gt;.*丁.*乙.*丙/s)
    assert.match(text, /终局剩余立直棒 2 根，&lt;甲&gt; 获得 \+2000 点，已计入本局增减和累计净分/)
    assert.match(text, /全员准备后自动开始新半庄/)
    assert.doesNotMatch(text, /<甲>|新玩家|西一局|轮庄|连庄|带入|留在桌上/)
  }
  assert.match(result(report, t), /本局<\/small> \+2000.*累计净分 \+25000.*持点 50000/)
  assert.match(scores(t), /-2000<\/b><b>−27000/)
  assert.match(waiting(t), /半庄结束.*全员准备后自动开始新半庄.*25,000.*准备新半庄/s)
  t.seats[t.self].ready = true
  assert.match(waiting(t), /取消准备/)
  const paid = { ...report, finalSticks: undefined, finalRecipient: undefined }
  assert.doesNotMatch(result(paid, t), /剩余立直棒|留在桌上|轮庄/)
  const endless = result({ ...paid, ranking: undefined, repeat: true, carried: 2000 }, { mode: 'endless' })
  assert.match(endless, /无尽.*南四局.*连庄.*仅原阵容续局时带入/s)
  assert.doesNotMatch(endless, /半庄结束|准备后自动开始/)
})

test('mahjong: scoreboard follows wind, points and seat order, never player markup', () => {
  const t = table()
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => wind(i, 1)),
    ['北', '东', '南', '西']
  )
  assert.deepEqual([0, 3, 4, 10, 15, 16].map(roundName), [
    '东一局',
    '东四局',
    '南一局',
    '西三局',
    '北四局',
    '东一局',
  ])
  t.seats[1].points = -1000
  t.seats[3].points = 101000
  assert.match(scores(t), /持点.*累计净分.*101000<\/b><b>\+51000.*50000<\/b><b>±0.*-1000<\/b><b>−51000/s)
  t.seats[0].away = true
  assert.deepEqual(
    rank(t.seats).map((s) => s.i),
    [3, 0, 2, 1]
  )
  assert.match(scores(t), /托管/)
  t.seats[0].bot = false
  assert.match(scores(t), /重连中/)
  assert.doesNotMatch(scores(t), /机器人|托管/)
  t.seats[0].bot = true
  assert.match(scores(t), /机器人/)
  assert.doesNotMatch(scores(t), /重连中/)
  for (const s of [scores(t), waiting(t)]) assert.match(s, /&lt;b&gt;&amp;&quot;三/)
  t.seats[3] = null
  assert.deepEqual(
    rank(t.seats).map((s) => s.i),
    [0, 2, 1]
  )
})

test('mahjong: a different lineup only previews the reset, returning before the deal cancels it', () => {
  const t = { ...table(), number: 2, round: 4, honba: 3, sticks: 2, fill: true }
  t.seats[1].points = -123456700
  t.seats[3] = null
  assert.doesNotMatch(waiting(t), /重置/)
  t.scoreReset = true
  for (const body of [scores(t), waiting(t)]) {
    assert.match(body, /下局.*重置.*50,000.*东一局重抽庄.*本场和立直棒清零/)
    assert.match(body, /-123456700/)
    assert.doesNotMatch(body, /南一局|场上立直棒/)
  }
  assert.match(scores(t), /−123506700/)
  t.scoreReset = false
  assert.match(scores(t), /南一局.*3 本场.*立直棒.*2/)
  assert.doesNotMatch(waiting(t), /重置/)
})

test('mahjong: normal five, red five, riichi and locked draw keep the server choice index', () => {
  const t = table()
  const h = (t.play = {
    hands: t.seats.map(() => ({ count: 13, river: [], melds: [], riichi: 0 })),
    turn: t.self,
    tiles: [4, 34, 4],
    draw: 4,
    dora: [3],
    claim: null,
    remaining: 23,
    waits: [],
    furiten: false,
    choices: [
      { kind: 'discard', tile: 4, waits: [] },
      { kind: 'riichi', tile: 34 },
      {
        kind: 'discard',
        tile: 34,
        waits: [7, 8],
        info: [
          [7, 2, 2],
          [8, 0, 3],
        ],
      },
    ],
  })
  assert.match(board(t, false), /data-choice="2" aria-label="打出赤五万"/)
  assert.doesNotMatch(board(t, false), /累计净分/)
  assert.match(board(t, true), /data-choice="1" aria-label="立直打出赤五万"/)
  assert.equal(hint(t, 0), '')
  assert.match(hint(t, 1), /打 赤五万.*八万.*九万/s)
  assert.match(hint(t, 2), /八万.*未见 2.*仅自摸.*九万.*未见 0.*可荣和/s)
  assert.doesNotMatch(hint(t, 1), /仅自摸/)
  h.choices[2].info[0][2] = 4
  assert.match(hint(t, 2), /舍牌振听/)
  t.seats[t.self].points = 1000
  assert.doesNotMatch(hint(t, 2), /持点不足/)
  h.choices.splice(1, 1)
  t.seats[t.self].points = 900
  assert.match(hint(t, 1), /持点不足 1,000，不能立直/)
  assert.doesNotMatch(board(t, false), /data-mj="riichi"/)
  h.hands[t.self].riichi = 1
  h.choices = h.choices.slice(0, 1)
  const locked = board(t, false)
  assert.equal(locked.match(/data-choice=/g)?.length, 1)
  assert.match(locked, /mj-pocket drawn [^>]*data-choice="0"/)
  assert.doesNotMatch(locked, /undefined|NaN/)
})

test('mahjong: result separates carried deposits from player balances and shows the payer', () => {
  const t = table()
  const r = {
    reason: '荣和',
    round: 0,
    honba: 0,
    dealer: 1,
    from: 2,
    repeat: false,
    names: t.seats.map((s) => s.name),
    points: [50000, 49000, 56000, 45000],
    delta: [0, -1000, -12300, 13300],
    deposits: [0, 1000, 0, 1000],
    wins: [
      {
        seat: 3,
        points: 12300,
        award: 2000,
        bonus: 300,
        payments: [0, 0, -12300, 12300],
        tiles: [0, 1],
        win: 2,
        melds: [],
        score: {
          han: 7,
          fu: 40,
          limit: '跳满',
          fuParts: [
            ['副底', 20],
            ['门清荣和', 10],
            ['幺九明刻', 4],
            ['进位', 6],
          ],
          yaku: [['立直', 1]],
        },
      },
    ],
  }
  const text = result(r)
  assert.match(text, /&lt;b&gt;&amp;&quot;三 放铳/)
  assert.match(text, /和牌 12300.*立直棒 2000.*本人立直 1000.*净得 \+13300/)
  assert.match(text, /−12300/)
  assert.match(text, /本局<\/small> −12300.*累计净分 \+6000.*持点 56000/)
  assert.match(text, /本局<\/small> \+13300.*累计净分 −5000.*持点 45000/)
  assert.match(result({ ...r, points: [50000, 49000, -11000, 112000] }), /累计净分 −61000.*持点 -11000/)
  assert.match(text, /累计净分 ±0.*持点 50000/)
  assert.equal(result(r, { initialPoints: 50000 }), text)
  assert.match(scores({ ...t, initialPoints: 50000 }), /50000<\/b><b>±0/)
  assert.match(text, /副底 20.*进位 6.*支付 12300.*本场 300/s)
  const draw = result({ ...r, reason: '荒牌流局', wins: undefined, ready: [1, 3], carried: 2000 })
  assert.match(draw, /立直棒 2000 点留在桌上，仅原阵容续局时带入/)
  assert.doesNotMatch(draw, /放铳/)
})
