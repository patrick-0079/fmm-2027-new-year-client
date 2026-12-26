import { type Plugin, defineConfig, loadEnv, mergeConfig } from 'vite'
import solo from '../vite.config.ts'
import { canonicalOrigin } from './src/network/target.ts'

export function clientConfig(entry: string, fixed: boolean, title: string) {
  return defineConfig((options) => {
    if (process.env.WORKERS_CI || process.env.WORKERS_CI_BRANCH) throw Error('请在本机手动构建')
    const origin = fixed
      ? canonicalOrigin(
          loadEnv('multiplayer', process.cwd(), 'FMM_').FMM_API_ORIGIN || 'http://127.0.0.1:15790'
        )
      : undefined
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
      define: { ...(origin ? { __FMM_API_ORIGIN__: JSON.stringify(origin) } : {}), __GAME_DEBUG__: 'false' },
      build: {
        outDir: 'tmp/workers/multiplayer',
        emptyOutDir: true,
        // Keep rules shared with the sign-in screen out of the world builder.
        // Otherwise a static import of the rules also preloads every landscape
        // and the Three.js renderer before the player has chosen to enter.
        rolldownOptions: {
          output: {
            codeSplitting: { groups: [{ name: 'before-login', tags: ['$initial'], priority: 20 }] },
          },
        },
      },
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
                .replace('src="/src/main.ts"', 'src="/' + entry + '"')
                .replace('<title>', '<title>' + title)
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
}

export default clientConfig('client/src/entry.ts', true, '【联机】')
