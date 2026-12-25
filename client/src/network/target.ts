// Use the canonical origin for fetch, WebSocket and credential storage alike.
// URL alone also accepts userinfo, backslashes and path normalization.
export function canonicalOrigin(value: string) {
  const raw = value.trim()
  if (raw.length > 320 || !/^https?:\/\/[^\s/?#@%\\]+\/?$/i.test(raw))
    throw Error('请输入完整的 HTTPS 地址，可带端口，不含路径、账号或参数。')
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw Error('服务器地址或端口无效。')
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
    throw Error('远程服务器必须使用 HTTPS。')
  if (url.port === '0' || raw.replace(/\/$/, '').endsWith(':') || url.hostname.endsWith('.'))
    throw Error('服务器地址或端口无效。')
  return url.origin
}
