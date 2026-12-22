import type { Game } from './game.ts'
import { byId } from './input.ts'
import { piecePoints } from './bell.ts'
import { arrival } from './wild.ts'
import { seeded } from './rules.ts'
import { shopData } from './surfaces.ts'

const definitions = `<defs>
<g id="fir"><path fill="#659394" d="M-1.3 1H1.3V.2H1V-.65H.54V-1.59H-.54V-.65H-1V.2H-1.3Z"/><path fill="#c5dfe8" d="M-1 -.38H1V-.75H.5V-1.7H-.5V-.75H-1Z"/></g>
<g id="house"><path d="M-2.6 .1V2H2.6V.1" fill="#d9a17a"/><path d="M-3 -.1V-1H-1.7V-2H1.7V-1H3V-.1H-3Z" fill="#facfcd"/><rect x="-.57" y=".379" width="1.14" height="1.666" fill="#74516e"/></g>
<g id="shard"><circle r="2.1" fill="#163e50" stroke="#96ffe9" stroke-width=".27"/><path d="M0 -1.7L1.15 0L0 1.7L-1.15 0Z" fill="#8dfcdc"/></g>
<g id="you"><circle r="2.69" fill="#fe6b9e" opacity=".24"/><path d="M0 -3.1L2.1 2.25L0 1.24L-2.1 2.25Z" fill="#ff689a" stroke="#fff6f0" stroke-width=".41"/></g>
</defs>`
const mark = (symbol: string, x: number, z: number, angle = 0) =>
  '<use href="#' + symbol + '" transform="translate(' + x + ' ' + z + ')rotate(' + angle + ')"/>'
const word = (x: number, z: number, label: string, size = 2.45, color = '#fff4e3') =>
  '<text x="' +
  x +
  '" y="' +
  z +
  '" font-size="' +
  size +
  '" text-anchor="middle" fill="' +
  color +
  '" stroke="#172849" stroke-width=".92" paint-order="stroke" stroke-linejoin="round">' +
  label +
  '</text>'

function mainland(game: Game) {
  const edges =
    'M-47 -17H-23V3H-17V-24H-9.2V-28H9.2V-24H16V-10.4H20.5V-17H24V-10.4H25V-17H67V17H36V29H25V64.6H-25V29H-36V17H-47Z M-32 17V25H-25V20H-2V14.4H-17V7H-23V17Z M2 14.4V20H25V25H32V17H25V-6.4H24V10.5H20.5V-6.4H16V14.4Z'
  const trail =
    'M0 -12V29L-5 37L0 44L5 37L0 29M-35 -10V5H-17L0 1L9 6M0 1L2 -6L14 -8.4H31L40 -8.24L46 1H60V-5M46 1V-12M46 1L42 10L34 15V27H20L13 37M-35 5L-34 17V27H-20L-13 37H13M-9.5 -1L-8 4M-17 47H17M0 44V56M-13 52H13M-14 36V52M14 36V52'
  let svg = '<path d="' + edges + '" fill="#3c5377" fill-rule="evenodd" stroke="#899dbe" stroke-width=".42"/>'
  svg += '<path d="M18.2 -22V14M52 -17V17" fill="none" stroke="#539ebf" stroke-width="3.64"/>'
  svg +=
    '<path d="' +
    trail +
    '" fill="none" stroke="#cfa77d" stroke-width="1.354" stroke-linejoin="round" stroke-linecap="round"/>'
  svg +=
    '<path d="M0 4L-4 0Q-3 -3 0 -.8Q3 -3 4 0Z" fill="#ff8aaf"/><circle cx="0" cy="37" r="3" fill="#6fa1c2" stroke="#f4bd99" stroke-width=".48"/><circle cy="37" r=".89" fill="#ffaec8"/>'
  for (const [x, z] of [
    [-43, -14],
    [-29, -13],
    [-27, -6],
    [-43, 12],
    [-31, 10],
    [-43, 1],
    [-13, 10],
    [-12, -14],
    [-14, -20],
    [12, -18],
    [11, 11],
    [28, 13],
    [34, 10],
    [31, -13],
    [62, 10],
    [57, 11],
    [64, 14],
    [62, -12],
    [-18, 51],
    [17, 50],
    [5, 24],
    [-7, 24],
  ])
    svg += mark('fir', x, z)
  for (const [x, z] of [[0, -17], [0, 57.4], ...shopData.map(([x, z]) => [-x, 37 - z])])
    svg += mark('house', x, z)
  svg +=
    '<circle cx="40" cy="-2" r="4.4" fill="#639487" stroke="#a8ceb2" stroke-width=".4"/><circle cx="40" cy="-2" r="2.6" fill="#7db184"/>'
  for (const [x, z, label] of [
    [-35, -20, '月铃坡'],
    [0, -30, '初雪花园'],
    [46, -20, '勇气花园'],
    [0, 69, '迎新小镇'],
  ] as const)
    svg += word(x, z, label, 3.76, '#ffdaa0')
  for (const [x, z, label] of [
    [0, -20, '晚安小屋'],
    [-10, -1, '气球摊'],
    [-9, -6, '靶场'],
    [-41, -5, '寻星镜'],
    [40, -11, '风车'],
    [59, 5, '五音台'],
    [8, 44, '热可可'],
    [-8, 44, '新年签'],
    [10, -2, '大屏'],
    [-35, -9, '月牙亭'],
    [40, -2, '古树'],
    [60, -5, '苹果园'],
    [47, -12, '勇气之花'],
    [42, 10, '苗圃'],
    [0, 62, '钟楼'],
    [19, 51, '新年邮局'],
    [-19, 51, '工坊'],
    [-13, 62, '花店'],
    [13, 62, '烘焙屋'],
    [-19, 40, '电台'],
    [19, 40, '书屋'],
    [-10, 30, '衣坊'],
    [10, 30, '焰火铺'],
    [0, 32, '喷泉'],
  ] as const)
    svg += word(x, z, label)
  for (const q of piecePoints) if (!game.pieces.has(q.id)) svg += mark('shard', q.x, q.z)
  svg += mark('you', game.worldX, game.worldZ, (-game.yaw * 180) / Math.PI)
  return svg
}

function field(game: Game) {
  const rnd = seeded(game.seed)
  let svg = ''
  for (let j = 0; j < 420; j++) {
    const x = -54 + rnd() * 126,
      z = -31 + rnd() * 92,
      c = ['#99b2d7', '#93bdb6', '#f8abba', '#e7c571'][j % 4]
    svg += '<rect x="' + x + '" y="' + z + '" width=".64" height=".64" fill="' + c + '" opacity=".38"/>'
  }
  svg +=
    '<g transform="translate(9 14)"><circle r="32" fill="#6791a6" fill-opacity=".081" stroke="#b2cfff" stroke-width=".266" stroke-dasharray="1 1.6"/>'
  const dx = arrival.x - game.worldX,
    dz = arrival.z - game.worldZ
  const k = Math.min(1, 31 / Math.max(1, Math.hypot(dx, dz)))
  const x = dx * k,
    z = dz * k
  svg +=
    '<path d="M0 0L' + x + ' ' + z + '" stroke="#ffe3ad" stroke-width=".607" stroke-dasharray="1 1.059"/>'
  svg += mark('house', x, z) + word(x, z + (z < 0 ? -3.27 : 5.78), '花海营地', 2.811, '#ffdb98')
  svg += mark('you', 0, 0, (-game.yaw * 180) / Math.PI)
  return svg + '</g>' + word(9, -23, '无边花海', 4.1, '#ffe0b0')
}

export function drawMap(game: Game) {
  const compass =
    '<path d="M-50 -20V-13M-52 -17L-50 -21L-48 -17" fill="none" stroke="#e5dfd9" stroke-width=".64"/>'
  byId('map-art').innerHTML =
    '<svg viewBox="' +
    (game.away ? '-55 -31 128 94' : '-55 -34 128 107') +
    '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="散步地图">' +
    definitions +
    compass +
    word(-50, -23, '北', 2.405) +
    (game.away ? field(game) : mainland(game)) +
    '</svg>'
  byId('map-legend').textContent = game.away
    ? '上北下南。虚线指向最初的营地，距离约 ' +
      Math.round(Math.hypot(game.worldX - arrival.x, game.worldZ - arrival.z)) +
      ' 米。'
    : '上北下南。粉色箭头代表你。' + (game.ready ? '月光铃已合成。' : '青色菱形是还没有收集的月光铃信物。')
  byId('route-note').textContent = game.away
    ? '营火旁有一只萤火罐。按 L 回到原来的出发点，下次摇铃仍从营地醒来。'
    : '小屋二楼有八音盒。向南去小镇，向西去月铃坡，向东过桥去勇气花园。集齐三件信物后按 L 前往花海。'
}
