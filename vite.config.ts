import { defineConfig, loadEnv } from 'vite'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs'
import { obsolete } from './scripts/pack-policy.ts'
import { join, resolve } from 'node:path'
import { construct } from './src/world.ts'
import { zoneKeys } from './src/rules.ts'
import { shadows } from './src/lighting.ts'
import { encode, type PackIndex } from './src/pack-format.ts'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // A compile-time flag only. URLs and saved preferences cannot enable it.
  const debug = mode === 'debug' || /^(1|true)$/i.test(env.VITE_DEBUG ?? '')
  const channel = env.PACK_CHANNEL || (debug || env.WORKERS_CI_BRANCH === 'preview' ? 'preview' : 'main')
  if (!['main', 'preview'].includes(channel)) throw Error('PACK_CHANNEL 只能是 main 或 preview')
  if (env.VITE_PACK_BASE_URL) {
    const url = new URL(env.VITE_PACK_BASE_URL)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
      throw Error('VITE_PACK_BASE_URL 应为资源目录的公开地址')
  }
  const index: PackIndex = { format: 1, channel, packs: {} as PackIndex['packs'] }
  const files = new Map<string, Uint8Array>()
  if (command === 'build') {
    const root = join('artifacts', 'r2', '2027-new-year', 'packs', channel)
    mkdirSync(root, { recursive: true })
    for (const zone of zoneKeys) {
      const { build } = construct(zone)
      const baked =
        zone === 'meadow' ? undefined : { lamps: build.lights, ...shadows(build.bricks, zone === 'garden') }
      const raw = encode(zone, { bricks: build.bricks, baked })
      const compressed = gzipSync(raw, { level: 6 })
      const hash = createHash('sha256').update(compressed).digest('hex')
      const file = channel + '-' + zone + '-' + hash + '.pack'
      index.packs[zone] = { file, hash, size: compressed.byteLength, raw: raw.byteLength }
      files.set(file, compressed)
      writeFileSync(join(root, file), compressed)
      console.info(
        '[pack]',
        zone,
        build.bricks.length,
        'blocks',
        Math.round(compressed.byteLength / 1024),
        'KiB'
      )
    }
    writeFileSync(join(root, 'game-packs.json'), JSON.stringify(index, null, 2))
    // This is only the local staging area. Live objects are retired after
    // the deployed site, backup URLs and CDN have all been verified.
    for (const file of obsolete(index, channel, readdirSync(root))) unlinkSync(join(root, file))
  }
  return {
    base: './',
    // Generated archives and browser recordings may be exclusively locked
    // while written on Windows. They never supply live game modules.
    server: {
      watch: { ignored: ['tmp', 'artifacts'].map((dir) => resolve(dir).replaceAll('\\', '/') + '/**') },
    },
    define: {
      __GAME_DEBUG__: JSON.stringify(debug),
      __PACKS__: JSON.stringify(command === 'build' ? index : null),
    },
    build: {
      target: 'es2020',
      // One entry page. Include the optional inspector styles in this
      // sheet only when the inspector itself is part of the build.
      cssCodeSplit: false,
      license: { fileName: 'third-party-licenses.md' },
      chunkSizeWarningLimit: 650,
      rolldownOptions: {
        output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } },
      },
    },
    plugins: [
      {
        name: 'fufu-inline-game-ui',
        apply: 'build',
        transformIndexHtml: {
          order: 'post',
          handler(html, { bundle }) {
            // A lost stylesheet used to leave the canvas running behind
            // an unstyled dialog with full-width SVG icons.
            if (!bundle) throw Error('找不到站点构建产物')
            const link = html.match(
              /<link\b[^>]*\brel="stylesheet"[^>]*\bhref="(?:\.\/|\/)?([^"]+\.css)"[^>]*>/
            )
            const asset = link && bundle[link[1]]
            if (!link || !asset || asset.type !== 'asset') throw Error('找不到游戏界面的样式表')
            const css = Buffer.from(asset.source).toString('utf8')
            if (!css || /<\/style/i.test(css)) throw Error('游戏界面样式无法内嵌')
            delete bundle[link[1]]
            return html.replace(link[0], () => '<style id="game-ui">' + css + '</style>')
          },
        },
      },
      {
        name: 'fufu-scene-packs',
        apply: 'build',
        generateBundle() {
          for (const [name, source] of files)
            this.emitFile({ type: 'asset', fileName: 'packs/' + name, source })
          this.emitFile({
            type: 'asset',
            fileName: 'game-packs.json',
            source: JSON.stringify(index, null, 2),
          })
        },
      },
    ],
  }
})
