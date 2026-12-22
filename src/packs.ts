import { decode, type PackInfo, type PackIndex, type PackData } from './pack-format.ts'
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
export type PackResult = { source: PackSource; data?: PackData }

async function valid(buf: ArrayBuffer, item: PackInfo) {
  if (buf.byteLength !== item.size || !crypto.subtle) return false
  const dig = await crypto.subtle.digest('SHA-256', buf)
  return [...new Uint8Array(dig)].map((n) => n.toString(16).padStart(2, '0')).join('') === item.hash
}
async function read(
  url: string,
  info: PackInfo,
  source: PackSource
): Promise<{ buf: ArrayBuffer; source: PackSource }> {
  let cache: Cache | undefined
  try {
    cache = await caches.open('fufu-new-year-2027-v1')
    const res = await cache.match(url)
    if (res) {
      const buf = await res.arrayBuffer()
      if (await valid(buf, info)) return { buf, source: '缓存' }
      await cache.delete(url)
    }
  } catch {
    /* CacheStorage is optional in private contexts. */
  }
  for (let i = 0; i < 2; i++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), source === 'R2' ? (i ? 2800 : 2200) : i ? 4100 : 2900)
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
      const buf = await res.arrayBuffer()
      if (!(await valid(buf, info))) throw Error('资源包大小或内容校验失败')
      if (cache)
        void cache
          .put(url, new Response(buf, { headers: { 'Content-Type': 'application/octet-stream' } }))
          .catch(() => {})
      return { buf, source }
    } catch (error) {
      if (i) throw error
    } finally {
      clearTimeout(timer)
    }
  }
  throw Error('资源包未能下载')
}

export async function fetchPack(zone: Zone): Promise<PackResult> {
  if (!index) return { source: '本地生成' }
  const info = index.packs[zone]
  if (!globalThis.DecompressionStream || !globalThis.crypto?.subtle) return { source: '生成回退' }
  const local = new URL(import.meta.env.BASE_URL + 'packs/' + info.file, document.baseURI).href
  const urls = external ? [...new Set([external + '/' + info.file, local])] : [local]
  for (const url of urls) {
    try {
      const { buf, source } = await read(url, info, url === local ? '站内包' : 'R2')
      const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
      const unpacked = await new Response(stream).arrayBuffer()
      if (unpacked.byteLength !== info.raw) throw Error('资源包展开长度不符')
      return { data: decode(zone, unpacked), source }
    } catch (err) {
      console.warn('[资源包]', zone, url === local ? '站内包不可用' : '远端包不可用，改用站内包', err)
    }
  }
  return { source: '生成回退' }
}
