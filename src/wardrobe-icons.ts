import type { ModelId } from './avatar-models.ts'
import {
  dyes,
  outfits,
  skinTones,
  eyes,
  socks,
  isTrouser,
  type Dye,
  type Expression,
  type Eyes,
  type Hairstyle,
  type Skin,
  type Suit,
  type WearPart,
} from './wardrobe.ts'

// Small inventory sprites. One path per colour keeps all the swatches cheap.
function sprite(bitmap: string, colors: Record<string, number>) {
  const layers = new Map<number, string>()
  const rows = bitmap.split('/')
  let w = 0
  rows.forEach((row, y) => {
    w = Math.max(w, row.length)
    for (let x = 0; x < row.length;) {
      const key = row[x],
        color = colors[key]
      let end = x + 1
      while (row[end] === key) end++
      if (color !== undefined) {
        const n = end - x
        layers.set(color, (layers.get(color) ?? '') + 'M' + x + ' ' + y + 'h' + n + 'v1h-' + n + 'z')
      }
      x = end
    }
  })
  return (
    '<svg viewBox="0 0 ' +
    w +
    ' ' +
    rows.length +
    '" aria-hidden="true" shape-rendering="crispEdges">' +
    Array.from(
      layers,
      ([color, path]) => '<path fill="#' + color.toString(16).padStart(6, '0') + '" d="' + path + '"/>'
    ).join('') +
    '</svg>'
  )
}

const hats: Record<Suit, string> = {
  berry: '..llllll../.ll....ll./ll....r.r./l....rrrrr/l.....rrr./l......r..',
  spring: '.ff......ff./ffff....ffff/fttffffffttf/.t..fttf..t./.t..llll..t./.l........l.',
  bunny:
    '.ll.....ll../.lpl...lpl../.lpl...lpl../.lpl...lll../.lll...lll../..lllllll.../.lllfllfll../lllllllllll./fflllllllff.',
  forest: '.....t...../...eeeee.../.fffffffff./fffflllffff/eefflrlffee/.ffffffffff/..eeeeeeee.',
  nova: '.......t..../......tfy.../.....fff..../....ffff..../...ffyfff.../...ftffff.../..tttttttt../.eeeeeeeeee./tttttttttttt',
  ember: '.t........t./.ff......ff./.fpf....fpf./.fppffffppf./.fffffffff../fflllllllff./fl.......lf.',
  cocoa: '..ff....ff../.fttf..fttf./.fffffffff../.f.......f../fff.....fff./ftf.....ftf./fff.....fff.',
  plum: '..l.l....l.l./.lllll..lllll/..lyl....lyl./.lllll..lllll/..l.l....l.l./....ttttt.../........t...',
  sailor: '..ffffffff../.ffffyyffff./fffffyyfffff/eeeeeeeeeeee/..llllllll..',
  citrus: '......ee..../.....ee...../...ffffff.../.ffffffffff./ffffffffffft/.tttttttttt.',
  aurora: '.llllllllll./leeeeeeeeeel/efftfeeftffe/eftffeedfffe/eeeeeeeeeeee/.llll..llll.',
  cow: '..y......y../..yy....yy../...ffffff.../ttftttffffff/tlfttfffftlt/.tftfffffft./..fftfftff../...fllllf.../....lddl....',
  tide: '....llll..../..lffffffl../.fffffflffl./.fflffffffl./llffttttffll/.t.l....l.t./.l.t....t.l./...l....l...',
}
const backs: Record<Suit, string> = {
  berry: '..sss....../.s...s...../s..l..s..../s...l.s..../.s...l...../..sss.l..../.......l...',
  spring:
    '...tttt.../..tfffft../.tftfftft./.tffttfft./.tfttttft./.tffttfft./..tfffft../...tttt.../..t....t../..t....t..',
  bunny: '...llll.../..llllll../.lllllllf./.lllflllf./.llllllff./..llllff../...ffff...',
  forest:
    '...tttt.../..t....t../tttttttttt/tfffffffft/ttttyytttt/..llllll../.tllrrllt./.tllllllt./.tttttttt.',
  nova: '..tttttt../..eeeeee../.leeyyeel./.leyyyyel./.leeyyeel./.leyeeyel./leeeffeeel/tttttttttt',
  ember: '......lll../.....lllll./....ffllll./...ffffll../...fffff.../..fffff..../.eeeff...../.ee........',
  cocoa: '.ff....ff./ftfffffftf/.fttttttf./.feetreet./.ftlllldf./.fttllttf./.ffffffff.',
  plum: 'tt......tt/tft....tft/tfftyytfft/tfttyyttft/tt.t..t.tt/...t..t.../...l..l...',
  sailor: '...ttt.../...lll.../...lll.../..lllll../.lfffffl./.lfrfrfl./.lfrrrfl./.lffrffl./..lllll..',
  citrus: '...ee...../...eeeee../..fffff.../.ffffffft./.ffltlfft./.fftttfft./.ffftffft./..tttttt..',
  aurora: '..tttttt../..eeeeee../.leeffeel./.lefttfel./.lettttel./.tfttftft./lefttftfel/tttttttttt',
  cow: '....tt..../....ff..../....ff..../.ll.fl.ll./.lllrllll./...ff...../..ff....../.ttt....../.tt.......',
  tide: '..llllll../..tttttt../.leelleel./.lellllel./.leelleel./.tffttfft./lefftfffel/llttllttll',
}
const hairlines: Record<Hairstyle, string> = {
  layers:
    '..hhhhhhhh../.hhllllllhh./.hllhhhhllh./.hhhhhhhrhr./.ahhhahhrrr./.ahsahssrha./.ahssssssha./.ahggssppha./.ahggssppha./.ahssrrssha./.ahhsssshha./.dh......hd./..d......d..',
  buns: '.hh.hhhhhh.hh./hhhhhllllhhhhh/ahhhllhhhllrhr/ahhhhhhhhhhrrr/.aaahhaahhrah./..ahssssssha../..ahggssppha../..ahggssppha../..ahssrrssha../...hhsssshh.../....a....a....',
  bob: '..hhhhhhhh../.hhllllllhh./.hllhhhhllh./.hhhhhhhhhh./.ahhhahhhha./.ahsahssrha./.ahssssssha./.ahggssppha./.ahggssppha./.ahssrrssha./.aahsssshaa./..dd....dd..',
  twins:
    '...hhhhhhhh.../..hhlhhlhlhh../.hhhhhhhhhhhh./rahhhhhhhhhhar/hahhahsshahhah/hahsssssssshad/hahsggssppshah/hahsggssppshah/hahsssrrssshah/ha.hhsssshh.ah/da..........ad/d............d',
  pony: '.......hhhhh./..hhhhhhhrhhh/.hhllllllhrah/.hllhhhhllhah/.hhhhhhhhrhah/.ahhhahhhhaah/.ahsahssrhaah/.ahsssssshaah/.ahggsspphaad/.ahggsspphaad/.ahssrrsshad./..ahsssshah..',
  crop: '....hhh...../..hhhhhhhh../.hhllhhhlhh./hhhhahhhahhh/.ahasahsshah/.ahssssssha./.asggssppsa./..sggsspps../..sssrrsss../..hssssssh..',
  braid:
    '..hhhhhhhh.../.hhllllllhh../.hllhhhhllhh./.hhhhahhhrhr./.ahhhahhhrrr./.ahssahssrha./.ahggsspphha./.ahggsspphha./..hssrrsshha./...hsssshhha./.........ahh./..........aa./.........hha./.........rr../.........hh..',
}
const lock = '...ssss.../..s....s../..s....s../.ssssssss./.ssseesss./.ssseesss./.sssessss./.ssssssss.'
export const lockIcon = sprite(lock, { s: 0xa6b0cc, e: 0x293758 })
export function hairIcon(id: Hairstyle, dye: Dye) {
  const [, h, a, d] = dyes[dye]
  return sprite(hairlines[id], { h, a, d, l: 0xfff9ea, s: 0xffd5b6, r: 0xff496c, g: 0x6c993b, p: 0xcd355d })
}
export function dyeIcon(id: Dye) {
  const [, h, a, d, b, l] = dyes[id]
  return sprite(
    '...bbhhh../..bbhhhhh./.bhhllhhha/.hhlhhhaaa/hhhhhaaaha/hahhaaaahd/ahhaaadahd/.haaaddad./.haad.ad../..ad......',
    { h, a, d, b, l }
  )
}
export function wearIcon(part: WearPart | 'set', suit: Suit) {
  const outfit = outfits[suit]
  const clothes = {
    set: '..ff....ff../.ffllttllff./ffffllllffff/ff.ffttff.ff/tf.ffyyff.ft/ll.tfffft.ll/...llllll.../..eeeeeeee../..etettete../.eeeeeeeeee./.tttttttttt.',
    top: '..lt....tl../.ffllttllff./fffflttlffff/fftffttfftff/tff.ffyy.fft/fff.ffft.fff/ll.ffttff.ll/...ffffff.../..llllllll..',
    bottom: !isTrouser(suit)
      ? '..tttttttt../..eeeeeeee../..eleeeele../.eeeleeleee./.eteeeeeete./.eeeeeeeeee./eeeeeeeeeeee/tttttttttttt'
      : '..tttttttt../..eeeeeeee../..eleeeele../.eeeeeeeeee./.eteeeeeete./.eete..etee./.eeee..eeee./.ffff..ffff.',
    shoes: '..llll..llll/..ffff..ffff/..fttf..fttf/.fffff.fffff/ffffffffffff/eeeeeeeeeeee',
    head: hats[suit],
    back: backs[suit],
  }
  return sprite(clothes[part], {
    f: part === 'shoes' && suit === 'berry' ? outfit.trim : outfit.fabric,
    e: outfit.hem,
    l: outfit.lining,
    t: outfit.trim,
    d: 0x523533,
    p: 0xffa5af,
    y: 0xffdf92,
    r: 0xff4567,
    s: 0x92a3d1,
  })
}

export function modelIcon(id: ModelId) {
  const height = { fufu: 5, mugi: 4, lumi: 6 }[id]
  return sprite(
    '..hhhh../..hhhh../..hhhh../..hhhh../.aaaaaa./.ahaaha./.ahaaha./.ahaaha./..hhhh../' +
      Array.from({ length: height }, () => (id === 'mugi' ? '..h..h..' : '..haha..')).join('/'),
    { h: 0xffdfab, a: 0xee91aa }
  )
}
export function eyeIcon(id: Eyes) {
  const [, l, r] = eyes[id]
  return sprite('kkkkk...kkkkk/wlllw...wrrrw/wllww...wrrww/wlllw...wrrrw/wlllw...wrrrw', {
    w: 0xfff6e5,
    k: 0x291b2f,
    l,
    r,
  })
}
export function toneIcon(id: Skin) {
  return sprite('..ffff../.ffffff./ifffffff/ifffffff/ifffffff/ifffffff/.ifffff./..ffff..', {
    f: skinTones[id][1],
    i: 0xffdfc1,
  })
}
const mouths: Record<Expression, string> = {
  natural: '..kk...kk../..kk...kk../.........../....rrr....',
  smile: '..kk...kk../.k..k.k..k./....rrr..../.....r.....',
  wink: '..kk...kk../..kk..k..k./....rrr..../.....r.....',
  shy: '..kk...kk../..kk...kk../.ppp...ppp./.....r.....',
  surprise: '.kkk...kkk./.kkk...kkk./....rrr..../....rrr....',
  sleepy: '.........../.kkk...kkk./.........../....rrr....',
  serious: '.kk.....kk./..kk...kk../..kk...kk../....kkk....',
}
export function expressionIcon(id: Expression) {
  return sprite(
    '...sssss.../.sssssssss./.sssssssss./' + mouths[id].replaceAll('.', 's') + '/.sssssssss./..sssssss..',
    { s: 0xffd0ac, r: 0xdb4160, k: 0x553247, p: 0xff818a }
  )
}
const extras: Record<string, string> = {
  none: '..llllll../.ll....ll./ll....l.ll/l....l...l/l...l....l/l..l.....l/lll.....ll/.ll....ll./..llllll..',
  heart: '.rrr.rrr./rrrrrrrrr/rrrrrrrrr/.rrrrrrr./..rrrrr../...rrr.../....r....',
  bow: 'rr.....rr/rpr...rpr/rppyyyppr/rpr...rpr/rr.....rr/..r...r../..r...r..',
  snow: '#..#..#/.#.#.#./..###../#######/..###../.#.#.#./#..#..#',
  leaf: '....ggg../...ggggg./gggg.gg../gggg.y.../.ggg.y.../.....y...',
  pearl: '.l.....l./.l.....l./..l...l../...lll.../....b....',
  clip: '...yy.../...yy.../yyyyyyyy/.yyyyyy./..yyyy../.yy..yy./.y....y.',
  scarf: '.rrrrrrrr/..lllllll/rrrrrrrr./rrr....../rrr....../lll....../.r.......',
  sailor: 'bbb...bbb/.bbb.bbb./..bbbbb../...rrr.../...rrr.../..rr.rr..',
  tie: 'yy.....yy/.yy...yy./..yy.yy../....r..../...rrr.../...rrr.../....r....',
  bell: '...rr.../..ryyr../.yyyyyy./.ylyyyy./.yyyyyy./yyyyyyyy/...dd...',
  knot: '....y..../...ryr.../..rr.rr../..r.yr.../...rrr.../....y..../...rrr.../...rrr...',
  fox: '....r.../...oo.../..oooo../.ooooo../.oooo.../.lll..../.ll.....',
  moon: '..yyyy../.yyy..../yyy...../yyy...../yyy....y/.yyy..yy/..yyyyy.',
  letter: 'llllllllll/lrllllllrl/llrllllrll/lllrrrrlll/llllrrllll/llllllllll',
  wreath: '..ygrg../.gr..gg./pg....gp/.gg..gg./..gbyg..',
  leather: '....yyyy..../ddddyddydddd/ddddylyydddd/....yyyy....',
  sash: 'rrrrryyrrrrr/ryryyryyryry/rrrrryyrrrrr/......r...../......rr....',
  brass: '.....yy...../....yyyy..../yyyyyllyyyyy/dddyyllyyddd/....yyyy....',
  plait: 'g.gg.gg.gg.g/lgllgllgllgl/g.gg.gg.gg.g',
  satin: '...l....l.../lllppllpplll/ppppllllpppp/...l....l...',
  frost: 'gbgbbggbbgbg/bgbglbblgbgb/ggbbllllbbgg/gbgbbggbbgbg',
}
export function extraIcon(id: string) {
  if (Object.hasOwn(socks, id))
    return sprite('.llll../.fff.../.fff.../.fff.../.fff.../.fffff./.fffff./..ffff.', {
      l: 0xffdfbe,
      f: socks[id as keyof typeof socks][1],
    })
  return sprite(extras[id] ?? extras.clip, {
    l: 0xcfd9fd,
    y: 0xffda75,
    r: 0xf44d69,
    p: 0xff9bb4,
    g: 0xa7db76,
    b: 0x81b5ff,
    d: 0xb4765b,
    o: 0xff8946,
    '#': 0xa9f4ff,
  })
}
