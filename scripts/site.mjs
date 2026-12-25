import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

export function siteConfig(channel, origin, name) {
  assert(['main', 'preview', 'multiplayer'].includes(channel), '未知站点')
  assert(typeof name === 'string' && /^[a-z0-9][a-z0-9-]{0,62}$/.test(name), '请配置 Worker 名称')
  const site = new URL(origin)
  assert(site.protocol === 'https:' && site.origin === origin && !site.port, '站点必须是无路径的 HTTPS 来源')
  const assets = { directory: '../workers/' + channel }
  const common = { name, compatibility_date: '2026-10-23', assets }
  if (channel === 'preview') return { ...common, previews: {} }
  const route = { pattern: site.hostname, custom_domain: true }
  if (channel === 'main') route.previews_enabled = true
  return { ...common, workers_dev: false, preview_urls: false, routes: [route] }
}

export const configPath = (channel) => 'tmp/config/' + channel + '.json'

// Configuration is generated after the build and never included in the site.
export async function prepareSite(channel, origin, worker, dryRun) {
  const config = siteConfig(channel, origin, worker || (dryRun ? 'local-rehearsal' : undefined))
  if (!dryRun) assert(!new URL(origin).hostname.endsWith('.invalid'), '请配置真实站点来源')
  await mkdir('tmp/config', { recursive: true })
  await writeFile(configPath(channel), JSON.stringify(config, null, 2) + '\n', { mode: 0o600 })
}
