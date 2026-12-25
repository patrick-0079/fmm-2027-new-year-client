// Synthetic Rust vectors only. Benchmark the actual bundled browser decoder,
// excluding transport, MessagePack, game logic and drawing. No backend needed.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'vite'
import { launch } from '../../tests/browser-support.mjs'

const input = await readFile(process.argv[2])
assert(input.length > 0 && input.length < 16 * 1024 * 1024)
const entry = 'virtual:check-fmm-frames'
const [bundle] = await build({
  configFile: false,
  logLevel: 'error',
  publicDir: false,
  plugins: [
    {
      name: 'test-fmm-frames',
      resolveId(id) {
        if (id.endsWith(entry)) return '\0' + entry
      },
      load(id) {
        if (id === '\0' + entry)
          return `
      export {Blocks} from '/client/src/protocol/packed.ts'
      export {checked, seal} from '/client/src/protocol/binary.ts'
    `
      },
    },
  ],
  build: {
    write: false,
    lib: { entry, name: 'binaryCodec', formats: ['iife'], fileName: 'check' },
  },
})
const browser = await launch()
try {
  const page = await browser.newPage({ offline: true })
  await page.addScriptTag({ content: bundle.output.find((f) => f.type === 'chunk').code })
  const result = await page.evaluate((encoded) => {
    const { Blocks, checked, seal } = window.binaryCodec
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
    const read = new DataView(bytes.buffer)
    let pos = 0
    const take = () => {
      const len = read.getUint32(pos, true)
      pos += 4
      if (len < 1 || len > 66000 || pos + len > bytes.length) throw Error('Invalid fixture')
      const value = bytes.subarray(pos, pos + len)
      pos += len
      return value
    }
    const frames = []
    const decoder = new Blocks()
    let corruptions = 0,
      original = 0,
      packed = 0
    const counts = {}
    while (pos < bytes.length) {
      const bytes = take(),
        payload = take()
      const plain = new Uint8Array(bytes.length + 4)
      plain.set(bytes)
      seal(plain)
      const d = decoder.read(checked(payload, 66000))
      if (d.length !== bytes.length || !d.every((v, i) => v === bytes[i])) throw Error('Mismatched bytes')
      const tag = payload[0].toString(16)
      counts[tag] = (counts[tag] ?? 0) + 1
      original += plain.length
      packed += payload.length
      const damaged = payload.slice()
      damaged[frames.length % damaged.length] ^= 1
      try {
        checked(damaged, 66000)
      } catch {
        corruptions++
      }
      frames.push({ plain, payload })
    }
    const run = (compressed) => {
      const dec = new Blocks()
      const started = performance.now()
      let total = 0
      if (compressed) {
        for (const f of frames) total += dec.read(checked(f.payload, 66000)).length
      } else {
        for (const f of frames) total += checked(f.plain, 66000).length
      }
      const elapsed = performance.now() - started
      if (total !== original - frames.length * 4) throw Error('Lost frame')
      return elapsed
    }
    const rawMs = [],
      packedMs = []
    for (let i = -6; i < 31; i++) {
      const first = (i & 1) === 0
      const a = run(first),
        b = run(!first)
      if (i < 0) continue
      rawMs.push(first ? b : a)
      packedMs.push(first ? a : b)
    }
    const quantiles = (rows) => {
      rows.sort((a, b) => a - b)
      return {
        p50: rows[15],
        p95: rows[29],
        max: rows[30],
        medianUsPerFrame: (1000 * rows[15]) / frames.length,
      }
    }
    return {
      frames: frames.length,
      counts,
      corruptions,
      original,
      packed,
      rawMs: quantiles(rawMs),
      packedMs: quantiles(packedMs),
    }
  }, input.toString('base64'))
  assert.equal(result.frames, 2638)
  assert.equal(result.corruptions, result.frames)
  for (const tag of ['60', '68', '69', '6a', '6b', '6c']) assert(result.counts[tag])
  console.log(JSON.stringify({ browser: browser.version(), ...result }))
} finally {
  await browser.close()
}
