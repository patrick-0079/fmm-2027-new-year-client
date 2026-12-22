import { seeded } from './rules.ts'

export const posterMode = (value: string) =>
  value === '2027' ? 'new-year' : /^00:00:(?:0\d|10)$/.test(value) ? 'ten' : 'winter'
export type PosterMode = ReturnType<typeof posterMode>

// Draw the live numerals as SVG outlines, independent of installed fonts.
// The same paths feed the standalone poster and the synchronised WebGL texture.
const paths: Record<string, string> = {
  '0': 'M23 0H77L100 23V131L77 154H23L0 131V23Z M33 26L28 31V123L33 128H67L72 123V31L67 26Z',
  '1': 'M12 31L45 0H69V128H94V154H10V128H39V40L27 51H12Z',
  '2': 'M0 22L22 0H78L100 22V67L83 84L29 107V128H100V154H0V100L16 84L71 61V31L66 26H34L29 31V47H0Z',
  '3': 'M0 22L22 0H78L100 22V61L84 77L100 93V132L78 154H22L0 132V109H28V123L33 128H67L72 123V96L66 90H36V64H66L72 58V31L67 26H33L28 31V45H0Z',
  '4': 'M48 0H84V90H100V115H84V154H56V115H0V85Z M56 36L27 90H56Z',
  '5': 'M0 0H98V26H28V58H79L100 79V131L77 154H22L0 132V108H28V123L33 128H67L72 123V90L66 84H0Z',
  '6': 'M22 0H80L100 20V42H72V31L67 26H33L28 31V65L39 56H80L100 76V132L78 154H22L0 132V22Z M36 82L28 90V123L33 128H67L72 123V87L67 82Z',
  '7': 'M0 0H100V27L53 109V154H23V103L68 26H28V46H0Z',
  '8': 'M21 0H79L100 21V61L84 77L100 93V133L79 154H21L0 133V93L16 77L0 61V21Z M33 26L28 31V58L34 64H66L72 58V31L67 26Z M34 90L28 96V123L33 128H67L72 123V96L66 90Z',
  '9': 'M22 0H78L100 22V132L78 154H20L0 134V112H28V123L33 128H67L72 123V90L61 99H20L0 79V22Z M33 26L28 31V68L33 73H64L72 65V31L67 26Z',
  ':': 'M0 46L18 28L36 46L18 64Z M0 108L18 90L36 108L18 126Z',
}
export function figures(value: string) {
  let x = 0
  const glyphs = Array.from(value, (ch) => {
    const left = x
    x += (ch === ':' ? 36 : 100) + 16
    return { left, d: paths[ch] }
  })
  return { glyphs, width: x - 16 }
}
function burst(x: number, y: number, r: number, colors: string[], rays: number) {
  let dots = ''
  for (let i = 0; i < rays; i++) {
    const hue = colors[i % colors.length]
    const a = (i / rays) * 360
    dots += `<g transform="rotate(${a.toFixed(1)})" fill="${hue}"><path d="M-3 -16L-5 -43L0 -50L5 -43L3 -16Z"/><rect x="-4" y="-68" width="8" height="11"/><path d="M0 -${i % 2 ? 93 : 111}l6 8-6 8-6-8z"/></g>`
  }
  return `<g transform="translate(${x} ${y}) scale(${r / 100})">${dots}<use href="#shine" transform="scale(.56)"/></g>`
}

function winterSky() {
  const rand = seeded(7412)
  let field = ''
  for (let i = 0; i < 192; i++) {
    const x = 34 + Math.floor(rand() * 1432),
      y = 32 + Math.floor(rand() * 684)
    const s = i % 12 ? 3 : 6
    field += `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${i % 6 ? '#adb2e8' : '#fff1b1'}" opacity="${i % 4 ? 0.6 : 1}"/>`
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const x = 750 + side * (110 + i * 36),
        y = Math.floor(727 - 48 * rand() - (30 * Math.abs(x - 750)) / 750)
      field += `<use href="#fir" transform="translate(${x} ${y}) scale(${(0.36 + 0.471 * rand()).toFixed(2)})" opacity="${i % 2 ? 0.68 : 1}"/>`
    }
  }
  return field
}

const definitions = `<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#151840"/><stop offset=".57" stop-color="#292653"/><stop offset=".85" stop-color="#694478"/><stop offset="1" stop-color="#ed9194"/></linearGradient>
<linearGradient id="gilt" x2="0" y2="1"><stop stop-color="#fff5bf"/><stop offset=".43" stop-color="#ffdf8d"/><stop offset="1" stop-color="#ffac55"/></linearGradient>
<linearGradient id="silk" x2="0" y2="1"><stop stop-color="#f66259"/><stop offset="1" stop-color="#a21f4a"/></linearGradient>
<path id="shine" d="M-6 -7L0 -31L6 -7L25 0L6 7L0 31L-6 7L-25 0Z" fill="#ffdf8c"/>
<g id="fir">
<path fill="#495480" d="M-8 -116H8V-96H18V-83H29V-73H22V-54H37V-40H29V-28H45V-14H7V3H-7V-14H-45V-28H-29V-40H-37V-54H-22V-73H-29V-83H-18V-96H-8Z"/>
<path fill="#dce5ff" d="M-8 -118H8V-98H18V-84H29V-75H9V-81H-10V-74H-29V-84H-18V-98H-8Z M-20 -62H20V-55H36V-46H14V-51H-12V-45H-36V-55H-20Z"/>
<path stroke="#9baedf" stroke-width="9" d="M-43 -24H-20V-30H22V-24H44"/>
</g>
<g id="light">
<path d="M0 0V62M-22 76H22M-22 171H22M0 174V210" stroke="#ffd381" stroke-width="7"/>
<path d="M-27 73H27L43 89V99H53V143H43V154L27 170H-27L-43 154V143H-53V99H-43V89Z" fill="url(#silk)" stroke="#fb9952" stroke-width="5"/>
<path d="M-37 91H37M-43 152H43M-11 201H11V232H-11Z" fill="#f54f4a" stroke="#ffbc5a" stroke-width="4"/>
<path d="M-24 122L0 97L24 122L0 147Z" fill="#ffc75b"/><circle cy="122" r="8" fill="#d94040"/>
</g>
<g id="tower">
<path d="M-41 0V-127H41V0Z" fill="#c26d6e"/>
<path d="M-62 -121V-136H-46V-151H-33V-166H-21V-184H-9V-198H9V-184H21V-166H33V-151H46V-136H62V-121Z" fill="#e3e9fe"/>
<path d="M-56 -119V-129H-36V-139H-20V-151H20V-139H36V-129H56V-119Z" fill="#546196"/>
<circle cy="-79" r="33" fill="#ffdb89" stroke-width="6" stroke="#824255"/>
<path d="M0 -101V-79H17M-39 -37H39" fill="none" stroke="#824255" stroke-width="7"/>
<path d="M-26 0V-26H-14V0M14 0V-26H26V0" fill="#ffe9ae"/>
<use href="#shine" transform="translate(0 -202) scale(.79)"/></g>
<g id="fox">
<path d="M14 23H52V3H64V-24H95V-40H127V17H111V41H82V60H29Z" fill="#f78174"/>
<path d="M98 -41H129V-2H112V9H90V-12H79V-23H98Z" fill="#ffebcd"/>
<path d="M-43 62V17H-32V0H32V18H44V61Z" fill="#ed6866"/>
<path fill="#fa8471" d="M-73 -55V-117H-51V-103H-36V-88H32V-103H47V-117H69V-52H82V-17H65V0H46V11H-47V0H-64V-17H-84V-55Z"/>
<path fill="#ffc4b6" d="M-57 -98H-46V-85H-32V-70H-57ZM54 -98H44V-85H29V-70H54Z"/>
<path fill="#fff2d0" d="M-81 -45H-47V-32H-18V-20H18V-32H47V-45H80V-18H64V0H47V9H-47V0H-64V-18H-81Z"/>
<path fill="#462b4c" d="M-41 -56H-29V-39H-41ZM30 -56H42V-39H30ZM-8 -30H8V-21H-8Z"/>
<path fill="#df4f6d" d="M-58 -31H-40V-23H-58ZM41 -31H59V-23H41Z"/>
<path fill="#468386" d="M-47 2H48V22H29V59H7V22H-47Z"/>
<path fill="#9be3c8" d="M-43 4H43V12H-43ZM8 36H29V44H8Z"/>
<path fill="#cd334a" d="M-45 -86V-105H-24V-123H-11V-142H35V-121H52V-85Z"/>
<path fill="#fff2d0" d="M-48 -99H52V-79H-48ZM-15 -158H11V-132H-15Z"/>
</g>
</defs>`

export function poster(mode: PosterMode, width = 2048) {
  const year = mode === 'new-year'
  const title = year ? '元旦快乐' : mode === 'ten' ? '跨年倒数' : '跨年花火夜'
  const foot = year ? '新岁相逢  ·  平安喜乐' : '12.31 跨年   ✦   01.01 元旦'
  const palette = ['#ffc962', '#ff967f', '#ffcb85', '#f586aa']
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 800" width="${width}" height="${Math.round((width * 8) / 15)}" font-family="Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif" font-weight="900" text-anchor="middle">
  ${definitions}
  <rect width="1500" height="800" fill="url(#sky)"/>
  ${winterSky()}
  <g fill="none" stroke="#f3ba64"><path d="M64 20H1436V33H1467V64H1480V736H1467V767H1436V780H64V767H33V736H20V64H33V33H64Z" stroke-width="7"/>
  <path d="M77 34H1423V48H1452V77H1466V724H1452V751H1423V766H77V751H48V724H34V77H48V48H77Z" opacity=".71" stroke-width="2"/></g>
  <use href="#light" transform="translate(104 25) scale(.883)"/>
  <use href="#light" transform="translate(1396 25) scale(.883)"/>
  ${burst(260, 170, 105, palette, 16)}
  ${burst(1238, 163, 114, ['#f9a8c1', '#ec8abb', '#fbb27d', '#ff8392'], 16)}
  ${burst(383, 86, 49, ['#ace7db', '#e8e7ff'], 10)}
  ${burst(1118, 81, 47, palette, 10)}
  <path d="M453 84H570M930 84H1047" fill="none" stroke="#eaaf70" stroke-width="4"/>
  <use href="#shine" transform="translate(575 85) scale(.63)"/><use href="#shine" transform="translate(925 85) scale(.63)"/>
  <text x="750" y="101" fill="#f5c680" font-family="Georgia,serif" font-size="48" letter-spacing="9">${year ? 'HAPPY' : '2 0 2 7'}</text>
  <g font-size="132" letter-spacing="10" stroke-linejoin="round">
    <text x="755" y="253" fill="#ad3d57" stroke="#ad3d57" stroke-width="9">${title}</text>
    <text x="755" y="243" fill="#fff1ce" stroke="#ffe2ac" stroke-width="3">${title}</text>
  </g>
  <path d="M198 300H585L600 286H900L915 300H1302" stroke="#d37c7a" stroke-width="4" fill="none"/>
  <use href="#shine" transform="translate(751 291) scale(.78)"/>
  <g opacity=".89">
  <use href="#shine" transform="translate(104 379) scale(.8)"/>
  <use href="#shine" transform="translate(1396 379) scale(.8)"/>
  <use href="#shine" transform="translate(68 503) scale(.44)"/>
  <use href="#shine" transform="translate(1432 503) scale(.44)"/>
  </g>
  ${year ? burst(268, 421, 131, palette, 18) + burst(1232, 414, 138, palette, 18) : ''}
  <path d="M0 719L215 650L505 703L750 663L1010 705L1291 622L1500 697V800H0Z" fill="#8c88bc"/>
  <path d="M0 738L205 694L458 729L717 696L1010 719L1269 649L1500 705V800H0Z" fill="#c0c8f3"/>
  <use href="#tower" transform="translate(1293 730) scale(.859)"/>
  <use href="#fir" transform="translate(88 739) scale(1.45)"/>
  <use href="#fir" transform="translate(315 749)"/>
  <use href="#fir" transform="translate(1199 759) scale(1.19)"/>
  <use href="#fir" transform="translate(1398 746) scale(1.57)"/>
  <use href="#fox" transform="translate(195 690) scale(.867)"/>
  <path d="M0 727Q168 752 336 735T750 747T1120 735T1500 725V800H0Z" fill="#e0e9fc"/>
  <path d="M218 629H1282L1246 683L1282 741H218L255 683Z" fill="#aa344d" stroke="#ffb968" stroke-width="6"/>
  <path d="M312 605Q750 579 1188 605V719Q750 694 312 719Z" fill="url(#silk)" stroke="#ffcf86" stroke-width="8"/>
  <text x="750" y="677" fill="#ffefcd" font-size="${year ? 69 : 61}" letter-spacing="2">${foot}</text>
  <path d="M0 787H1500" stroke="#7c83ad" stroke-width="26"/>
  <path d="M0 765H1500" stroke="#fff6e4" stroke-width="10"/>
  </svg>`
}
