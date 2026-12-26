const round = '"Starbay Round", "PingFang SC", "Microsoft YaHei UI", "Noto Sans SC", sans-serif'
const ink = '"Starbay Script", "STKaiti", "KaiTi", ' + round

export function uiFont(size: number) {
  return '500 ' + size + 'px ' + round
}

export function inkFont(size: number) {
  return '500 ' + size + 'px ' + ink
}

let fonts: Promise<void> | undefined

// Static textures are painted once. Under a slow connection we show the local
// fallback immediately, then repaint just the signs when the font is ready.
export function loadType() {
  if (typeof FontFace === 'undefined' || !document.fonts) return Promise.resolve()
  const load = async (family: string, url: URL) => {
    const face = new FontFace(family, 'url("' + url.href + '") format("woff2")', {
      weight: '500',
      display: 'swap',
    })
    document.fonts.add(face)
    await face.load()
  }
  return (fonts ??= Promise.allSettled([
    load('Starbay Script', new URL('./fonts/script.woff2', import.meta.url)),
    load('Starbay Round', new URL('./fonts/round.woff2', import.meta.url)),
  ]).then(() => {}))
}
