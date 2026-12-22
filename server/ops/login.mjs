import { build } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'

// Two self-contained views of /login. The public solo build never imports the
// online controller. Neither view needs a public game asset prefix.
async function inline(entry) {
  const result = await build({
    define: { __GAME_DEBUG__: 'false', __PACKS__: 'null' },
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: {
      lib: { entry, name: 'FmmEntry', formats: ['iife'] },
      write: false,
      minify: true,
      reportCompressedSize: false,
    },
  })
  const output = [result].flat().flatMap((item) => item.output)
  if (output.length !== 1 || output[0].type !== 'chunk') throw Error('Login must be self-contained')
  return output[0].code.replace(/<\/script/gi, '<\\/script')
}

const solo = await inline('client/landing.ts')
if (solo.includes('/api/ticket') || solo.includes('new WebSocket(') || solo.includes('/api/register'))
  throw Error('单机入口包含联机客户端')
writeFileSync(
  'dist/landing.html',
  `<!doctype html><html lang="zh-CN"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#101835"><link rel="icon" href="data:,">
<title>芙芙的跨年夜 · 单人游戏</title>
<style>body{margin:0;background:#0b163a;color:#fff6eb}</style>
</head><body><noscript>请开启 JavaScript 后重新加载。</noscript><script>${solo}</script></body></html>`
)
const script = await inline('client/login.ts')
const css = readFileSync('client/style.css', 'utf8')
const art = readFileSync('client/login-garden.jpg').toString('base64')
const html = readFileSync('client/login.html', 'utf8')
  .replace(
    '/* inline */',
    () =>
      css +
      '\nbody{background:#10142a url(data:image/jpeg;base64,' +
      art +
      ') center center/cover fixed no-repeat}'
  )
  .replace('/* login */', () => script)
if (!html.includes(script) || !html.includes(art) || !/<script>[\s\S]+?<\/script>/.test(html))
  throw Error('独立登录页的占位符已变更')
writeFileSync('dist/login.html', html)
console.log('单机入口与联机登录页已分别构建，登录前不加载联机客户端。')
