import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { card, cardName, pocket } from '../src/doudizhu/cards.ts'
import { menu, waiting, scores, result } from '../src/doudizhu/panels.ts'
import { identify, beats, unplayed, invalidReason } from '../src/doudizhu/rules.ts'
import { patterns } from '../src/doudizhu/protocol.ts'
import { board, selection } from '../src/doudizhu/table.ts'

function ids(faces) {
  const n = Array(15).fill(0)
  return [...faces].map((face) => {
    const r = '3456789TJQKA2BR'.indexOf(face)
    return r >= 13 ? r + 39 : 4 * r + n[r]++
  })
}
const shape = (faces) => identify(ids(faces))
const table = () => ({
  type: 'doudizhu',
  code: 123456,
  key: 10,
  epoch: 4,
  self: 0,
  number: 0,
  seats: ['<b>&"牌友', '风铃', '小雪'].map((name, i) => ({
    name,
    points: [-6, 3, 3][i],
    ready: false,
    away: false,
  })),
  play: null,
  report: null,
})
const state = () => ({
  turn: 0,
  deals: 1,
  bids: [null, null, null],
  bidder: 0,
  bottom: null,
  landlord: null,
  base: 0,
  multiple: 1,
  lead: null,
  moves: [null, null, null],
  counts: [17, 17, 17],
  cards: ids('3456789TJQKA22BR3'),
  tips: [],
  recent: [],
})
test('doudizhu: every printed card has a unique accessible label and independent identity', () => {
  const deck = Array.from({ length: 54 }, (_, i) => i)
  assert.equal(new Set(deck.map(cardName)).size, 54)
  assert.deepEqual([0, 1, 2, 3, 31, 44, 51, 52, 53].map(cardName), [
    '梅花3',
    '方块3',
    '红桃3',
    '黑桃3',
    '黑桃10',
    '梅花A',
    '黑桃2',
    '小王',
    '大王',
  ])
  for (const id of deck) {
    assert.doesNotMatch(card(id), /undefined|NaN/)
    assert(card(id).includes('aria-label="' + cardName(id) + '"'))
    assert(pocket(id, true).includes('aria-pressed="true" data-card="' + id + '"'))
  }
})
test('doudizhu: recognises every rules fixture shared with Rust regardless of card order', () => {
  const file = new URL('../../server/src/room/doudizhu/fixtures.json', import.meta.url)
  const seen = new Set()
  for (const [faces, expected] of JSON.parse(readFileSync(file, 'utf8'))) {
    const h = ids(faces),
      s = identify(h)
    assert.equal(s?.kind ?? null, expected, faces)
    assert.deepEqual(identify(h.reverse()), s, faces)
    if (s) seen.add(s.kind)
  }
  assert.deepEqual(seen, new Set(Object.keys(patterns)))
  for (const h of [[0, 0], [53, 53], [2.8], [NaN], [54], [-1], Array.from({ length: 21 }, (_, i) => i)])
    assert.equal(identify(h), null)
})
test('doudizhu: shape, length and core matter, only bombs and rockets cross categories', () => {
  for (const [a, b] of [
    ['33', '44'],
    ['2', 'B'],
    ['B', 'R'],
    ['34567', '6789T'],
    ['3332', '4443'],
    ['333444AA', '44455533'],
    ['3333', '4444'],
    ['2222', 'BR'],
  ]) {
    assert(beats(shape(b), shape(a)))
    assert(!beats(shape(a), shape(b)))
    assert(!beats(shape(b), shape(b)))
  }
  for (const faces of ['33', '333', '3334', '444555', '333344', '34567', '445566']) {
    assert(beats(shape('3333'), shape(faces)))
    assert(beats(shape('BR'), shape(faces)))
  }
  assert(!beats(shape('456789'), shape('34567')))
  assert(!beats(shape('444455'), shape('3333')))
  assert(!beats(shape('444455'), shape('333444')))
  assert(!beats(shape('44'), shape('3')))
})
test('doudizhu: three occupied seats required for confirmation, explicit re-entry and no raw nicknames', () => {
  const t = table()
  assert.match(menu(false, null), /花火斗地主.*创建房间.*输入房间号.*随机加入/s)
  assert.match(menu(true, null), /maxlength="6"/)
  assert.match(menu(false, t.code), /123456.*回到牌桌/s)
  assert.doesNotMatch(menu(false, t.code), /创建房间|随机加入/)
  assert.match(waiting(t), /确认开局/)
  t.seats[0].ready = true
  assert.match(waiting(t), /取消准备/)
  t.seats[2] = null
  assert.match(waiting(t), /2 \/ 3.*disabled/s)
  t.number = 2
  t.fill = true
  assert.doesNotMatch(waiting(t), /清零/)
  t.scoreReset = true
  assert.match(waiting(t), /按当前名单发牌，全桌累计分清零.*开局补位/s)
  assert.match(scores(t), /全桌累计分清零.*累计分.*\+3.*−6/s)
  assert.doesNotMatch(scores(t), /持点|立直/)
  assert.doesNotMatch(waiting(t) + scores(t), /<b>&"牌友/)
})
test('doudizhu: bidding hides the bottom, actions and hints are only on the local turn', () => {
  const t = table(),
    p = (t.play = state())
  const view = () => board(t, new Set())
  p.base = 1
  p.bids[2] = 1
  assert.equal(view().match(/未公开底牌/g).length, 3)
  assert.equal(view().match(/data-card=/g).length, 17)
  assert.match(view(), /data-dd="0".*data-dd="2".*data-dd="3"/s)
  assert.doesNotMatch(view(), /data-dd="1"|data-dd="play"/)
  p.turn = 1
  assert.doesNotMatch(view(), /data-dd=/)
  Object.assign(p, { turn: 0, landlord: 0, bottom: ids('567'), base: 3, tips: [ids('3')] })
  assert.doesNotMatch(view(), /未公开底牌|data-dd="pass"/)
  assert.match(view(), /data-dd="hint".*data-dd="play"[^>]*disabled/s)
  assert.match(board(t, new Set(ids('3'))), /data-dd="play" class="mj-gold"\s*>/)
  assert.doesNotMatch(view(), /<b>&"牌友/)
})
test('doudizhu: cannot play a lower or mismatched shape, score panel shows recent public moves', () => {
  const t = table(),
    p = (t.play = state())
  t.number = 1
  const move = { seat: 2, cards: ids('77'), shape: shape('77') }
  Object.assign(p, { landlord: 2, lead: 2, base: 3, moves: [null, null, move], recent: [move] })
  for (const faces of ['7', '55', '77', '33345', 'BR3'])
    assert.equal(selection(p, new Set(ids(faces))).valid, false)
  for (const faces of ['88', '3333', 'BR']) assert.equal(selection(p, new Set(ids(faces))).valid, true)
  const html = scores(t)
  assert.match(html, /累计分.*\+3.*−6/s)
  assert.match(html, /最近出牌.*小雪.*对子/s)
  assert(!html.includes('data-card='))
  const summary = result({
    winner: 1,
    landlord: 0,
    names: t.seats.map((s) => s.name),
    reason: '农民胜利',
    number: 1,
    last: move,
    base: 3,
    multiple: 2,
    unit: 6,
    bombs: 1,
    rockets: 0,
    spring: '',
    delta: [-12, 6, 6],
    points: [-18, 9, 9],
    left: [ids('BR'), [], ids('333')],
  })
  assert.match(summary, /农民胜利.*炸弹.*−12.*\+6.*回到牌桌/s)
  assert.match(summary, /本局<\/small> −12.*累计分 −18/)
  assert.match(summary, /本局<\/small> \+6.*累计分 \+9/)
  assert.doesNotMatch(summary, /<b>&"牌友/)
})

test('landlord public counter and specific advice need no hidden hands', () => {
  const out = Array(15).fill(0)
  out[0] = 2
  out[14] = 1
  const r = unplayed(ids('335B'), out)
  assert.deepEqual([r[0], r[2], r[13], r[14]], [0, 3, 0, 0])
  assert.match(invalidReason(ids('JQKA2')), /不能包含 2/)
  assert.match(invalidReason(ids('4446665')), /连续/)
  assert.match(invalidReason(ids('33334456')), /不同点数/)
})

test('doudizhu: highest ranks and special hands only recommend possible counters', () => {
  const p = { ...state(), landlord: 0, lead: 2 }
  for (const cards of ['R', '22', '222', 'TJQKA', 'QQKKAA', 'KKKAAA', 'KKKAAA67', '222233']) {
    p.moves[2] = { seat: 2, cards: ids(cards), shape: shape(cards) }
    assert.match(selection(p, new Set()).text, /同牌型已最大，需炸弹或王炸/)
    assert.doesNotMatch(selection(p, new Set(ids('3'))).text, /大于|需高于/)
    assert(selection(p, new Set(ids('3333'))).valid)
  }
  p.moves[2].shape = shape('2222')
  assert.match(selection(p, new Set(ids('3333'))).text, /四个 2 只能用王炸/)
  assert(selection(p, new Set(ids('BR'))).valid)
  p.moves[2].shape = shape('BR')
  assert.match(selection(p, new Set()).text, /王炸无法压过/)
})
test('doudizhu: active player never shows a stale pass, scores include bot cards and quorum counts humans', () => {
  const t = table()
  t.seats[1].bot = true
  t.play = {
    ...state(),
    landlord: 2,
    turn: 1,
    lead: 2,
    moves: [null, { seat: 1, cards: [], shape: null }, { seat: 2, shape: shape('3'), cards: ids('3') }],
  }
  assert.match(board(t, new Set()), /风铃 正在出牌/)
  assert.doesNotMatch(board(t, new Set()), /class="dd-speech">不出/)
  assert.match(scores(t), /机器人 · 17 张/)
  t.play = null
  t.fill = true
  t.seats.fill(null, 1)
  const w = waiting(t)
  assert.match(w, /在座玩家全部确认后，机器人补齐空位.*0 \/ 1/s)
  assert.doesNotMatch(w, /三人全部确认/)
})
