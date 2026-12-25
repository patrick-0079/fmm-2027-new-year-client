import { type Plugin, defineConfig, loadEnv, mergeConfig } from 'vite'
import solo from '../vite.config.ts'

export default defineConfig((options) => {
  const origin = loadEnv('multiplayer', process.cwd(), 'FMM_').FMM_API_ORIGIN
  if (!origin) throw Error('请在构建环境配置 FMM_API_ORIGIN')
  const url = new URL(origin)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.origin !== origin || (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)))
    throw Error('FMM_API_ORIGIN 必须是 HTTPS 源且不含路径、账号或查询参数，仅本地环回可用 HTTP')
  // Reuse the solo engine, packer and inline styles. Never include the
  // single-player inspector, even if the parent environment set VITE_DEBUG.
  process.env.VITE_DEBUG = '0'
  const base = solo({ ...options, mode: 'production' })
  return mergeConfig(base, {
    // The shared build moves the stylesheet from assets/ into index.html.
    // Resolve its images from the HTML entry while keeping the relative base.
    experimental: {
      renderBuiltUrl(filename: string, { hostType }: { hostType: string }) {
        if (hostType === 'css') return './' + filename
      },
    },
    define: { __FMM_API_ORIGIN__: JSON.stringify(origin), __GAME_DEBUG__: 'false' },
    build: { outDir: 'tmp/workers/multiplayer', emptyOutDir: true },
    plugins: [
      {
        name: 'fmm-optional-room',
        transformIndexHtml: {
          order: 'pre',
          handler(html, { server, path }) {
            // Offline measurement reports share the local Vite port. Only
            // the actual game entry is transformed during a release build.
            if (server && path.startsWith('/artifacts/')) return html
            if (!html.includes('src="/src/main.ts"')) throw Error('游戏入口已变更')
            return html
              .replace('src="/src/main.ts"', 'src="/client/src/main.ts"')
              .replace('<title>', '<title>【联机】')
              .replace('<body>', '<body class="at-door">')
          },
        },
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'robots.txt', source: 'User-agent: *\nDisallow: /\n' })
        },
      } satisfies Plugin,
    ],
  })
})
