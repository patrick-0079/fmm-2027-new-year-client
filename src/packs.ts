import { decode, type PackInfo, type PackIndex } from './pack-format.ts'
import type { Brick, Baked } from './lighting.ts'
import { irradiance, type Lamp } from './probes.ts'
import ProbeWorker from './probe-worker.ts?worker&inline'
import type { Zone } from './rules.ts'

declare const __PACKS__: PackIndex | null
const index = typeof __PACKS__ === 'undefined' ? null : __PACKS__
// A static ZIP can be pointed at a deployment's own CDN without rebuilding.
function publicDirectory() {
  const override = document.querySelector<HTMLMetaElement>('meta[name="fufu-pack-base"]')?.content.trim()
  const raw = override || import.meta.env.VITE_PACK_BASE_URL?.trim()
  if (!raw) return ''
  try {
    const url = new URL(raw)
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.hash ||
      url.search ||
      (location.protocol === 'https:' && url.protocol !== 'https:')
    )
      throw Error()
    return url.href.replace(/\/+$/, '')
  } catch {
    console.warn('[资源包] 公开资源目录无效，改用站内包')
    return ''
  }
}
const external = publicDirectory()
export type PackSource = '缓存' | '站内包' | 'R2' | '本地生成' | '生成回退'
export type PackResult = { source: PackSource; data?: { bricks: Brick[]; baked?: Baked } }
type Progress = (loaded: number, total: number) => void

async function prepareLights(lamps: Lamp[]): Promise<Baked['light']> {
  let worker: Worker | undefined
  let timer = 0
  try {
    if (typeof Worker === 'undefined') return irradiance(lamps)
    const task = (worker = new ProbeWorker())
    return await new Promise<Baked['light']>((resolve, reject) => {
      timer = window.setTimeout(() => reject(new Error('光照计算超时')), 4000)
      task.onmessage = (e) => resolve(e.data)
      task.onerror = (e) => {
        e.preventDefault()
        reject(e)
      }
      task.onmessageerror = reject
      task.postMessage(lamps)
    })
  } catch {
    return irradiance(lamps)
  } finally {
    window.clearTimeout(timer)
    worker?.terminate()
  }
}

async function receive(res: Response, info: PackInfo, pulse: () => void, progress?: Progress) {
  if (!res.body?.getReader) return res.arrayBuffer()
  const reader = res.body.getReader()
  const bytes = new Uint8Array(info.size)
  let at = 0
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      if (at + chunk.value.byteLength > bytes.length) {
        await reader.cancel()
        throw Error('资源包超出清单大小')
      }
      bytes.set(chunk.value, at)
      at += chunk.value.byteLength
      pulse()
      progress?.(at, info.size)
    }
  } finally {
    reader.releaseLock()
  }
  if (at !== info.size) throw Error('资源包下载不完整')
  return bytes.buffer
}

async function valid(buf: ArrayBuffer, item: PackInfo) {
  if (buf.byteLength !== item.size || !crypto.subtle) return false
  const dig = await crypto.subtle.digest('SHA-256', buf)
  return [...new Uint8Array(dig)].map((n) => n.toString(16).padStart(2, '0')).join('') === item.hash
}
// CacheStorage can stall during browser profile maintenance. Network loading
// must not depend on this optional optimisation becoming available.
async function cached(url: string, info: PackInfo) {
  let timer = 0
  try {
    return await Promise.race([
      (async () => {
        const cache = await caches.open('fufu-new-year-2027-v1')
        const res = await cache.match(url)
        if (res) {
          const buf = await res.arrayBuffer()
          if (await valid(buf, info)) return { cache, buf }
          await cache.delete(url)
        }
        return { cache, buf: undefined }
      })(),
      new Promise<undefined>((resolve) => {
        timer = window.setTimeout(() => resolve(undefined), 1200)
      }),
    ])
  } catch {
    return undefined
  } finally {
    window.clearTimeout(timer)
  }
}
async function read(
  url: string,
  info: PackInfo,
  source: PackSource,
  progress?: Progress
): Promise<{ buf: ArrayBuffer; source: PackSource }> {
  const hit = await cached(url, info)
  if (hit?.buf) return { buf: hit.buf, source: '缓存' }
  const cache = hit?.cache
  for (let i = 0; i < 2; i++) {
    const controller = new AbortController()
    // A large scene can stream for several seconds on a slow connection.
    // Reset on each chunk instead of aborting a healthy download.
    let timer = 0
    const pulse = () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => controller.abort(), 5700)
    }
    pulse()
    try {
      const res = await fetch(url, {
        credentials: 'omit',
        mode: 'cors',
        signal: controller.signal,
        cache: i ? 'reload' : 'default',
      })
      if (!res.ok) {
        // A missing channel or deleted version cannot be fixed by retrying.
        if (res.status === 404 || res.status === 403) i = 1
        throw Error('HTTP ' + res.status)
      }
      pulse()
      const buf = await receive(res, info, pulse, progress)
      if (!(await valid(buf, info))) throw Error('资源包大小或内容校验失败')
      if (cache)
        void cache
          .put(url, new Response(buf, { headers: { 'Content-Type': 'application/octet-stream' } }))
          .catch(() => {})
      return { buf, source }
    } catch (error) {
      // The Worker already has a byte-identical copy. On a CDN failure
      // try it immediately, without repeating a blocked cross-origin call.
      if (source === 'R2' || i || controller.signal.aborted) throw error
    } finally {
      clearTimeout(timer)
    }
  }
  throw Error('资源包未能下载')
}

export async function fetchPack(zone: Zone, progress?: Progress): Promise<PackResult> {
  if (!index) return { source: '本地生成' }
  const info = index.packs[zone]
  if (!globalThis.DecompressionStream || !globalThis.crypto?.subtle) return { source: '生成回退' }
  const local = new URL(import.meta.env.BASE_URL + 'packs/' + info.file, document.baseURI).href
  const urls = external ? [...new Set([external + '/' + info.file, local])] : [local]
  for (const url of urls) {
    try {
      const { buf, source } = await read(url, info, url === local ? '站内包' : 'R2', progress)
      const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
      const unpacked = await new Response(stream).arrayBuffer()
      if (unpacked.byteLength !== info.raw) throw Error('资源包展开长度不符')
      const { bricks, baked } = decode(zone, unpacked)
      if (!baked) return { data: { bricks }, source }
      const { lamps, occupancy, contact } = baked
      const light = await prepareLights(lamps)
      return { data: { bricks, baked: { light, occupancy, contact } }, source }
    } catch (err) {
      console.warn('[资源包]', zone, url === local ? '站内包不可用' : '远端包不可用，改用站内包', err)
    }
  }
  return { source: '生成回退' }
}
