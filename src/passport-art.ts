import type { Trinket } from './core/passport.ts'

// Small original pixel stamps. A shared, integer-coordinate brush keeps the
// sprites crisp at all scales and needs neither image downloads nor WebGL.
const dark = '#392e55',
  white = '#fff8df',
  gold = '#ffcd50',
  amber = '#cd7138',
  red = '#da4356',
  pink = '#ff8a91',
  aqua = '#6ee3db',
  blue = '#417cc5',
  lilac = '#a585dd',
  leaf = '#2da78c'
function pixels(canvas: HTMLCanvasElement, w = 24, h = w) {
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')!
  c.imageSmoothingEnabled = false
  const box = (x: number, y: number, w: number, h: number, colour: string) => {
    c.fillStyle = colour
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  function line(x: number, y: number, a: number, b: number, colour: string, width = 1) {
    const n = Math.max(1, Math.abs(x - a), Math.abs(y - b))
    for (let i = 0; i <= n; i++) box(x + ((a - x) * i) / n, y + ((b - y) * i) / n, width, width, colour)
  }
  function oval(x: number, y: number, r: number, s: number, colour: string) {
    for (let v = -s; v <= s; v++) {
      const u = Math.floor((r + 0.4) * Math.sqrt(1 - (v * v) / (s + 0.2) ** 2))
      box(x - u, y + v, u * 2 + 1, 1, colour)
    }
  }
  function star(x: number, y: number, s = 2, colour = gold) {
    box(x - s, y, 2 * s + 1, 1, colour)
    box(x, y - s, 1, 2 * s + 1, colour)
    if (s > 1) box(x - 1, y - 1, 3, 3, colour)
    box(x, y, 1, 1, white)
  }
  function gem(x: number, y: number, r: number, colour: string) {
    oval(x, y, r, r, dark)
    oval(x, y, r - 1, r - 1, colour)
    box(x - r / 2, y - r / 2, 2, 1, white)
  }
  function pinwheel(x: number, y: number) {
    for (const [i, shade] of [pink, gold, aqua, lilac].entries()) {
      c.save()
      c.translate(x, y)
      c.rotate((i * Math.PI) / 2)
      for (let d = 0; d < 7; d++) {
        box(-d, -7 + d, d + 2, 1, dark)
        if (d > 0 && d < 6) box(1 - d, -7 + d, d, 1, shade)
      }
      box(-4, -2, 2, 1, white)
      c.restore()
    }
    gem(x, y, 2, gold)
  }
  function fish(x: number, y: number, colour: string) {
    line(x - 1, y - 2, x + 1, y - 5, dark, 2)
    line(x - 1, y + 1, x + 1, y + 4, dark, 2)
    line(x + 3, y, x + 7, y - 3, dark, 2)
    line(x + 3, y, x + 7, y + 2, dark, 2)
    oval(x, y, 5, 3, dark)
    oval(x, y, 4, 2, colour)
    box(x + 1, y - 2, 1, 5, white)
    box(x + 3, y - 1, 1, 3, white)
    box(x - 3, y - 1, 2, 2, dark)
    box(x - 3, y - 1, 1, 1, white)
    box(x - 2, y + 1, 2, 1, gold)
  }
  return { c, box, line, oval, star, gem, pinwheel, fish }
}

export function prizeIcon(canvas: HTMLCanvasElement, id: Trinket) {
  const { c, box, line, oval, star, gem, pinwheel, fish } = pixels(canvas)
  if (id === 'hare') {
    for (const x of [5, 12]) {
      oval(x, 6, 2, 5, dark)
      oval(x, 6, 1, 4, white)
      box(x, 4, 1, 5, pink)
    }
    oval(9, 16, 6, 6, dark)
    oval(9, 16, 5, 5, white)
    oval(9, 11, 7, 5, dark)
    oval(9, 11, 6, 4, white)
    for (const x of [6, 12]) box(x, 10, 1, 2, dark)
    box(8, 12, 3, 1, pink)
    box(5, 15, 10, 2, red)
    box(11, 17, 3, 3, red)
    box(14, 12, 8, 1, dark)
    box(18, 11, 1, 11, dark)
    gem(18, 17, 3, gold)
  } else if (id === 'kite') {
    line(9, 12, 6, 19, dark)
    line(6, 19, 3, 21, dark)
    line(18, 8, 22, 14, dark, 2)
    line(18, 8, 21, 13, red)
    fish(10, 8, red)
    line(16, 14, 11, 21, red, 2)
    line(17, 14, 17, 19, amber, 2)
    star(12, 16)
  } else if (id === 'fish') {
    box(3, 2, 17, 1, dark)
    box(8, 2, 1, 8, amber)
    box(16, 2, 1, 16, amber)
    fish(8, 8, red)
    fish(12, 16, leaf)
    star(4, 18)
    star(19, 6, 1)
  } else if (id === 'comet') {
    box(9, 4, 10, 11, dark)
    box(10, 5, 8, 10, lilac)
    box(8, 3, 12, 4, dark)
    box(9, 4, 10, 2, white)
    oval(10, 15, 8, 4, dark)
    oval(10, 15, 7, 3, blue)
    box(4, 15, 15, 4, dark)
    box(4, 15, 14, 2, gold)
    box(17, 11, 5, 2, amber)
    box(18, 14, 5, 2, gold)
    star(13, 10, 3)
    box(5, 13, 3, 1, white)
  } else if (id === 'wheel') {
    line(10, 10, 16, 21, dark, 2)
    line(10, 10, 16, 21, amber)
    pinwheel(11, 10)
    star(20, 6)
    star(4, 18, 1)
  } else if (id === 'jelly') {
    oval(11, 11, 9, 8, dark)
    oval(11, 11, 8, 7, pink)
    c.clearRect(0, 12, 24, 12)
    box(11, 10, 2, 11, dark)
    box(12, 19, 5, 2, dark)
    box(16, 17, 2, 4, dark)
    for (let x = 4; x <= 18; x += 5) gem(x, 13, 2, lilac)
    box(7, 8, 1, 2, dark)
    box(15, 8, 1, 2, dark)
    box(6, 6, 3, 1, white)
    gem(19, 4, 2, aqua)
    star(6, 17, 1)
  } else {
    oval(9, 11, 8, 6, dark)
    oval(9, 11, 7, 5, aqua)
    oval(8, 14, 6, 2, white)
    box(5, 10, 2, 2, dark)
    box(6, 12, 2, 1, pink)
    line(15, 12, 21, 7, dark, 2)
    line(16, 12, 21, 8, aqua)
    box(17, 6, 5, 3, dark)
    box(18, 7, 3, 1, blue)
    box(5, 16, 15, 6, dark)
    box(6, 17, 6, 4, white)
    box(13, 17, 6, 4, white)
    box(14, 17, 2, 4, red)
    star(9, 3)
    star(20, 14, 1)
  }
}

export function souvenirIcon(canvas: HTMLCanvasElement, id: Trinket, index: number) {
  const { box, line, oval, star, gem, pinwheel } = pixels(canvas)
  // The three designs in each series follow the collectible order in the book.
  switch (id + index) {
    case 'hare0':
      oval(10, 10, 7, 8, dark)
      oval(10, 10, 6, 7, amber)
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) line(5 + i * 4, 6 + j * 3, 6 + i * 4, 7 + j * 3, gold)
      gem(16, 17, 5, gold)
      box(13, 18, 7, 1, dark)
      box(15, 18, 2, 3, dark)
      break
    case 'hare1':
      line(10, 12, 5, 3, leaf, 3)
      line(12, 9, 20, 6, leaf, 3)
      oval(5, 6, 3, 2, leaf)
      oval(17, 5, 2, 3, leaf)
      gem(7, 13, 4, red)
      gem(15, 11, 4, red)
      gem(13, 17, 4, pink)
      break
    case 'hare2':
      oval(11, 12, 7, 8, dark)
      oval(11, 12, 6, 7, white)
      oval(18, 13, 3, 3, dark)
      oval(17, 13, 3, 2, white)
      box(5, 17, 13, 5, dark)
      box(6, 18, 11, 3, red)
      for (const x of [8, 13]) {
        box(x, 2, 2, 5, dark)
        box(x, 4, 1, 3, pink)
        box(x, 9, 1, 2, dark)
      }
      box(10, 12, 2, 1, pink)
      break
    case 'kite0':
      oval(11, 13, 10, 7, dark)
      oval(11, 13, 9, 6, amber)
      oval(11, 16, 6, 4, dark)
      oval(11, 16, 5, 3, white)
      for (let x = 4; x <= 18; x += 4) oval(x, 10 + Math.abs(11 - x) / 2, 2, 3, gold)
      break
    case 'kite1':
      box(6, 3, 11, 18, dark)
      box(7, 4, 9, 16, blue)
      line(8, 17, 17, 5, white)
      line(9, 12, 14, 5, aqua, 3)
      star(17, 5)
      break
    case 'kite2':
      box(2, 6, 20, 13, dark)
      box(3, 7, 18, 11, '#ffb67d')
      for (let j = 7; j < 18; j += 2) box(16, j, 1, 1, dark)
      line(9, 15, 6, 10, blue, 2)
      line(9, 15, 12, 10, blue, 2)
      line(5, 10, 8, 10, blue)
      line(12, 10, 14, 10, blue)
      break
    case 'fish0':
      box(4, 3, 16, 18, dark)
      box(5, 4, 14, 16, white)
      box(6, 5, 12, 14, aqua)
      oval(12, 11, 3, 5, leaf)
      line(8, 18, 14, 7, dark)
      for (let i = 0; i < 7; i++) {
        box(4, 4 + i * 2, 1, 1, white)
        box(19, 4 + i * 2, 1, 1, white)
      }
      break
    case 'fish1':
      oval(12, 13, 9, 7, dark)
      oval(12, 13, 8, 6, '#6386aa')
      oval(11, 11, 6, 4, '#83a7c2')
      star(12, 12, 4)
      break
    case 'fish2':
      oval(11, 17, 10, 3, leaf)
      oval(11, 10, 3, 6, gold)
      for (let i = -1; i <= 1; i++) {
        oval(11 + i * 5, 12, 3, 4, i ? red : pink)
        box(10 + i * 5, 8, 2, 3, white)
      }
      star(11, 6)
      break
    case 'comet0':
      oval(11, 12, 9, 9, amber)
      oval(10, 11, 8, 8, gold)
      oval(14, 9, 6, 6, '#fff3d2')
      star(16, 8)
      break
    case 'comet1':
      gem(12, 12, 10, gold)
      oval(12, 12, 8, 8, white)
      pinwheel(12, 12)
      break
    case 'comet2':
      line(4, 16, 15, 4, dark, 5)
      line(5, 16, 15, 5, blue, 3)
      for (const i of [0, 10]) line(3 + i, 15 - i, 7 + i, 19 - i, amber, 2)
      star(9, 11)
      break
    case 'wheel0':
      box(11, 10, 2, 12, amber)
      oval(11, 11, 7, 4, dark)
      oval(11, 11, 6, 3, pink)
      box(13, 4, 5, 9, red)
      box(15, 6, 6, 4, pink)
      box(16, 6, 1, 2, dark)
      line(6, 9, 2, 13, red, 2)
      star(10, 10)
      break
    case 'wheel1':
      for (let i = 0; i < 8; i++) line(5 + i, 17 - i * 2, 9 + i, 20 - i * 2, i < 4 ? blue : lilac)
      line(12, 5, 7, 16, white, 2)
      star(17, 7, 2, aqua)
      break
    case 'wheel2':
      oval(12, 18, 10, 3, dark)
      oval(12, 11, 7, 7, amber)
      box(5, 10, 15, 9, gold)
      oval(12, 8, 6, 3, '#bd5947')
      box(9, 12, 1, 2, dark)
      box(15, 12, 1, 2, dark)
      box(12, 14, 1, 2, dark)
      break
    case 'jelly0':
      box(5, 7, 14, 14, dark)
      box(6, 8, 12, 12, red)
      oval(12, 14, 4, 5, gold)
      oval(12, 15, 2, 3, white)
      line(5, 7, 11, 2, dark, 2)
      line(12, 2, 17, 7, dark, 2)
      box(3, 19, 18, 2, amber)
      break
    case 'jelly1':
      gem(12, 12, 10, amber)
      oval(12, 12, 8, 8, white)
      oval(12, 12, 7, 7, blue)
      line(8, 17, 12, 12, white, 2)
      line(12, 12, 16, 6, red, 2)
      star(12, 12)
      break
    case 'jelly2':
      for (const [x, y] of [
        [5, 8],
        [11, 4],
        [18, 6],
        [16, 14],
      ]) {
        line(10, 19, x, y + 4, red, 3)
        line(x, y + 4, x, y, pink, 3)
      }
      oval(10, 20, 7, 2, lilac)
      break
    case 'whale0':
      gem(12, 12, 9, amber)
      oval(12, 12, 7, 7, '#ff9363')
      for (const x of [7, 15]) {
        box(x, 3, 3, 5, amber)
        box(x + 1, 10, 1, 2, dark)
      }
      oval(12, 14, 4, 2, white)
      box(11, 13, 3, 2, dark)
      break
    case 'whale1':
      line(11, 10, 17, 21, amber, 2)
      pinwheel(11, 10)
      break
    case 'whale2':
      for (let i = 0; i < 5; i++) oval(4 + i * 4, 15, 2, 5, i % 2 ? pink : lilac)
      gem(12, 11, 6, aqua)
      oval(12, 11, 4, 4, white)
      star(17, 5)
      break
  }
}

const colours: Record<Trinket, [string, string, string]> = {
  hare: ['#244575', '#d395ab', '#ac4259'],
  kite: ['#39276a', '#f9a272', '#af4554'],
  fish: ['#174b6f', '#78c6b7', '#21716d'],
  comet: ['#2f2960', '#c388d1', '#6e4d87'],
  wheel: ['#4f3270', '#ee85a2', '#ad405f'],
  jelly: ['#183a64', '#39a4bb', '#326982'],
  whale: ['#243364', '#8a85c8', '#65569f'],
}
// Each leaf has its own tiny panorama. Keep the left side quiet for type.
export function postcard(canvas: HTMLCanvasElement, id: Trinket) {
  const { c, box, line, oval, star, fish } = pixels(canvas, 280, 62)
  const [top, bottom, theme] = colours[id]
  const gradient = c.createLinearGradient(0, 0, 0, 62)
  gradient.addColorStop(0, top)
  gradient.addColorStop(1, bottom)
  c.fillStyle = gradient
  c.fillRect(0, 0, 280, 62)
  for (let i = 0; i < 103; i++) {
    const x = (i * 87) % 280,
      y = (i * 307 + i * i) % 48
    if (i % 12 === 0) star(x, y, 2, white)
    else box(x, y, 1, 1, '#ffebc2')
  }
  oval(203, 22, 14, 14, '#ffe2a546')
  oval(203, 22, 10, 10, '#ffebb3')
  const house = (x: number, y: number, w: number, h: number, roof: string) => {
    box(x - w, y - h, 2 * w + 1, h, dark)
    box(x - w + 1, y - h + 1, 2 * w - 1, h - 2, '#765372')
    for (let i = -w + 3; i < w - 2; i += 5) box(x + i, y - h + 3, 3, h - 6, i % 3 ? gold : amber)
    for (let i = 0; i < w + 2; i++) {
      box(x - i, y - h - w + i, i * 2 + 1, 1, roof)
      box(x - i, y - h - w + i, 2, 1, white)
      box(x + i - 1, y - h - w + i, 2, 1, white)
    }
    box(x - w - 2, y - h + 1, w * 2 + 5, 2, dark)
  }
  if (id === 'jelly' || id === 'whale') {
    box(0, 42, 280, 20, '#345980')
    for (let i = 0; i < 93; i++) box((i * 37) % 280, 44 + ((i * 7) % 17), 3 + (i % 5), 1, i % 4 ? blue : aqua)
  } else {
    for (let i = 0; i < 13; i++) {
      oval(i * 25, 65, 27, 14 + (i % 3) * 5, '#40557d')
      oval(i * 25 - 7, 66, 24, 9 + (i % 2) * 6, '#b8d9ef')
    }
  }
  if (id === 'hare') {
    for (let k = 0; k < 11; k++) {
      const x = 121 + k * 16,
        y = 47 + 7 * (k % 3)
      box(x - 1, y - 8, 3, 9, dark)
      for (let j = 0; j < 3; j++) {
        const w = 7 + (k % 5) - j
        for (let i = 0; i < w; i++)
          box(x - i, y - j * 5 - 6 - w + i, 1 + i * 2, 1, i < 3 ? white : j % 2 ? '#326979' : '#284763')
      }
    }
    house(185, 52, 16, 12, red)
    house(173, 53, 8, 8, amber)
    box(194, 19, 4, 12, dark)
    for (let i = 0; i < 4; i++) oval(196 + 3 * i, 16 - i * 3, 2 + i, 1, '#fffef1a3')
  } else if (id === 'kite') {
    for (let i = 0; i < 8; i++) house(119 + i * 20, 56, 9, 9 + (i % 4) * 5, i % 3 ? red : leaf)
    house(188, 58, 10, 33, red)
    oval(188, 34, 7, 7, dark)
    oval(188, 34, 5, 5, white)
    line(188, 34, 188, 30, dark)
    line(188, 34, 191, 35, dark)
    star(188, 13, 3)
  } else if (id === 'fish') {
    for (const x of [143, 218]) {
      box(x - 3, 20, 7, 38, dark)
      for (let j = 0; j < 8; j++)
        oval(x + Math.cos(2 * j) * 13, 22 + Math.sin(2 * j) * 7, 10, 8, j % 3 ? '#337665' : leaf)
      house(x, 34, 8, 9, red)
    }
    for (let i = 0; i < 74; i++) {
      const y = 34 + 9 * Math.sin((i / 74) * Math.PI)
      box(145 + i, y, 1, 3, amber)
      box(145 + i, y - 5, 1, 1, dark)
      if (i % 5 === 0) box(145 + i, y - 5, 1, 5, dark)
    }
  } else if (id === 'comet') {
    for (let i = 0; i < 4; i++) line(134 + i * 32, 9 + i * 3, 120 + i * 32, 15 + i * 3, '#fff8bf')
    for (const x of [161, 216]) {
      house(x, 51, 7, 22, red)
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.638
        line(x, 29, x + 15 * Math.cos(a), 29 + 15 * Math.sin(a), white, 3)
      }
      star(x + 1, 30)
    }
  } else if (id === 'wheel') {
    line(176, 57, 193, 31, dark, 3)
    line(209, 57, 193, 31, dark, 3)
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      const x = 193 + 21 * Math.cos(a),
        y = 31 + 21 * Math.sin(a)
      line(193, 31, x, y, white)
      line(x, y, 193 + 21 * Math.cos(a + Math.PI / 6), 31 + 21 * Math.sin(a + Math.PI / 6), red, 2)
      box(x - 3, y - 2, 6, 5, [gold, red, aqua][i % 3])
    }
    star(193, 31, 3)
    for (const x of [138, 155, 228, 245]) house(x, 55, 8, 9, lilac)
  } else if (id === 'jelly') {
    box(211, 18, 10, 29, white)
    for (let i = 0; i < 3; i++) box(211, 25 + i * 8, 10, 4, red)
    house(216, 24, 6, 6, red)
    for (let i = 0; i < 10; i++) box(209 - i * 5, 20 - i * 0.5, 6, i + 1, '#fff2b79c')
    fish(158, 42, aqua)
    fish(231, 52, pink)
  } else {
    oval(183, 35, 24, 12, white)
    oval(185, 31, 21, 8, '#98d6f4')
    line(201, 35, 220, 23, white, 5)
    line(216, 28, 212, 19, aqua, 3)
    line(220, 24, 230, 21, white, 4)
    box(167, 32, 3, 3, dark)
    box(169, 36, 5, 2, pink)
    line(180, 24, 174, 16, aqua, 2)
    line(180, 24, 184, 13, aqua, 2)
    star(177, 11, 3)
  }
  for (let i = 0; i < 25; i++) {
    const y = 3 + 5 * Math.sin((i * Math.PI) / 12)
    box(5 + i * 11, y, 11, 1, dark)
    if (i % 2 === 0) {
      box(9 + i * 11, y, 1, 4, dark)
      box(7 + i * 11, y + 3, 5, 5, red)
      box(8 + i * 11, y + 4, 3, 3, gold)
    }
  }
  return theme
}
