import { defineConfig, loadEnv } from 'vite'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import { construct } from './src/world.ts'
import { zoneKeys } from './src/rules.ts'
import { shadows } from './src/lighting.ts'
import { encode, type PackIndex } from './src/pack-format.ts'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // A compile-time flag only. URLs and saved preferences cannot enable it.
  const offline = mode === 'offline'
  const debug =
    !offline && (mode === 'debug' || mode === 'preview' || /^(1|true)$/i.test(env.VITE_DEBUG ?? ''))
  const channel = debug ? 'preview' : 'main'
  const index: PackIndex = { format: 1, channel, packs: {} as PackIndex['packs'] }
  const files = new Map<string, Uint8Array>()
  if (command === 'build' && !offline) {
    for (const zone of zoneKeys) {
      const { build } = construct(zone)
      const baked = zone === 'meadow' ? undefined : { lamps: build.lights, ...shadows(build.bricks, zone) }
      const raw = encode(zone, { bricks: build.bricks, baked })
      const compressed = gzipSync(raw, { level: 6 })
      // Keep the gzip OS field identical to the Linux builds already in browser caches.
      // Node writes a different byte on Windows, changing every pack and JS hash.
      compressed[9] = 3
      const hash = createHash('sha256').update(compressed).digest('hex')
      const file = channel + '-' + zone + '-' + hash + '.pack'
      index.packs[zone] = { file, hash, size: compressed.byteLength, raw: raw.byteLength }
      files.set(file, compressed)
      console.info(
        '[pack]',
        zone,
        build.bricks.length,
        'blocks',
        Math.round(compressed.byteLength / 1024),
        'KiB'
      )
    }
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
      __PACKS__: JSON.stringify(command === 'build' && !offline ? index : null),
    },
    build: {
      target: 'es2020',
      assetsInlineLimit: (path) => (offline && path.endsWith('.woff2') ? true : undefined),
      // One entry page. Include the optional inspector styles in this
      // sheet only when the inspector itself is part of the build.
      cssCodeSplit: false,
      license: { fileName: 'third-party-licenses.md' },
      chunkSizeWarningLimit: offline ? 1800 : 650,
      rolldownOptions: {
        output: {
          codeSplitting: offline
            ? false
            : {
                groups: [
                  { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 30 },
                  { name: 'landscape', test: /[\\/]src[\\/]world\.ts$/, priority: 10 },
                ],
              },
        },
      },
    },
    plugins: [
      {
        name: 'fufu-inline-game-ui',
        apply: 'build',
        transformIndexHtml: {
          order: 'post',
          handler(html, { bundle }) {
            if (mode === 'preview') html = html.replace('<title>', '<title>【单机预览】')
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
          if (offline) return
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
