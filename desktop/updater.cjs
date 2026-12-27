const { createHash, randomUUID } = require('node:crypto')
const { createReadStream } = require('node:fs')
const { mkdir, open, readdir, rename, lstat, unlink } = require('node:fs/promises')
const { join } = require('node:path')
const { spawn } = require('node:child_process')

const maximumSize = 512 * 1024 * 1024
const metadataSize = 1024 * 1024
const mirrors = new Set(['release-assets.githubusercontent.com', 'objects.githubusercontent.com'])
const magic = Buffer.from('d0cf11e0a1b11ae1', 'hex')
const remove = (file) => file && unlink(file).catch(() => {})
class InvalidUpdate extends Error {}

function valid(condition) {
  if (!condition) throw new InvalidUpdate()
}
function parts(version) {
  valid(typeof version === 'string' && /^(0|[1-9]\d{0,2})\.(0|[1-9]\d?)\.(0|[1-9]\d?)$/.test(version))
  const [major, minor, patch] = version.split('.').map(Number)
  return major * 10000 + minor * 100 + patch
}
function release(body, repository, current) {
  valid(body?.draft === false && body.prerelease === false && typeof body.tag_name === 'string')
  const version = body.tag_name.match(/^v([\d.]+)-main$/)?.[1]
  if (parts(version) <= parts(current)) return
  const name = 'FMM-Garden-' + version + '-windows-x64.msi'
  const url = 'https://github.com/' + repository + '/releases/download/' + body.tag_name + '/' + name
  valid(Array.isArray(body.assets))
  const assets = body.assets.filter((file) => file?.name === name)
  valid(assets.length === 1)
  const asset = assets[0]
  valid(asset.state === 'uploaded' && asset.browser_download_url === url)
  valid(Number.isSafeInteger(asset.size) && asset.size > magic.length && asset.size <= maximumSize)
  valid(typeof asset.digest === 'string' && /^sha256:[a-f0-9]{64}$/.test(asset.digest))
  return { version, size: asset.size, digest: asset.digest.slice(7), url }
}

async function responseFor(url, signal, api, request) {
  const headers = {
    'User-Agent': 'FMM-Garden-Windows',
    Accept: api ? 'application/vnd.github+json' : 'application/octet-stream',
    'Accept-Encoding': 'identity',
  }
  for (let redirects = 0; ; redirects++) {
    const response = await request(url, {
      headers,
      signal,
      redirect: 'manual',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (response.status === 200 && response.body) return response
    await response.body?.cancel()
    if (![301, 302, 303, 307, 308].includes(response.status)) throw Error('Unavailable')
    const next = URL.parse(response.headers.get('location') || '')
    valid(!api && redirects < 3 && next?.protocol === 'https:' && mirrors.has(next.hostname))
    valid(!next.username && !next.password && !next.port && !next.hash)
    url = next.href
  }
}

async function verify(file, asset, signal) {
  const stat = await lstat(file)
  valid(stat.isFile() && stat.nlink === 1 && stat.size === asset.size)
  const digest = createHash('sha256')
  let count = 0
  for await (const chunk of createReadStream(file, { signal })) {
    if (!count) valid(chunk.subarray(0, magic.length).equals(magic))
    count += chunk.length
    valid(count <= asset.size)
    digest.update(chunk)
  }
  valid(count === asset.size && digest.digest('hex') === asset.digest)
}

// Only Windows Installer receives the verified path. No shell, command line
// supplied by the page, elevation request, or silent installation.
function openInstaller(file) {
  return new Promise((resolve, reject) => {
    const child = spawn(join(process.env.SystemRoot, 'System32', 'msiexec.exe'), ['/i', file, '/norestart'], {
      detached: true,
      windowsHide: true,
      stdio: 'ignore',
      shell: false,
    })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

function createUpdater({ repository, version, folder, onLaunch, request = fetch, install = openInstaller }) {
  valid(/^[\w.-]+\/[\w.-]+$/.test(repository) && !repository.includes('..'))
  const endpoint = 'https://api.github.com/repos/' + repository + '/releases/latest'
  let phase = 'idle'
  let asset, file, active
  let received = 0
  // Retain a just-launched MSI while the installer may still be reading it.
  const cleanup = readdir(folder)
    .then(async (names) => {
      for (const name of names) {
        if (!/^garden-[a-f0-9-]{36}\.msi(\.part)?$/.test(name)) continue
        const path = join(folder, name)
        const stat = await lstat(path).catch(() => null)
        if (stat?.isFile() && (name.endsWith('.part') || Date.now() - stat.mtimeMs > 86400000))
          await remove(path)
      }
    })
    .catch(() => {})

  function reset() {
    active?.abort()
    active = undefined
    void remove(file)
    asset = file = undefined
    received = 0
  }

  function start(initial, timeout, work) {
    phase = initial
    const job = new AbortController()
    active = job
    const signal = AbortSignal.any([job.signal, AbortSignal.timeout(timeout)])
    work(signal)
      .catch((error) => {
        if (active !== job) return
        reset()
        phase = error instanceof InvalidUpdate ? 'invalid' : initial === 'checking' ? 'offline' : 'failed'
      })
      .finally(() => {
        if (active === job) active = undefined
      })
  }

  async function check(signal) {
    const response = await responseFor(endpoint, signal, true, request)
    const chunks = []
    let size = 0
    for await (const chunk of response.body) {
      size += chunk.length
      valid(size <= metadataSize)
      chunks.push(chunk)
    }
    signal.throwIfAborted()
    try {
      asset = release(JSON.parse(Buffer.concat(chunks).toString('utf8')), repository, version)
    } catch {
      throw new InvalidUpdate()
    }
    phase = asset ? 'available' : 'current'
  }

  async function download(signal) {
    const expected = asset
    const target = join(folder, 'garden-' + randomUUID() + '.msi')
    const part = target + '.part'
    await cleanup
    await mkdir(folder, { recursive: true })
    signal.throwIfAborted()
    const response = await responseFor(expected.url, signal, false, request)
    const length = response.headers.get('content-length')
    valid(length === null || length === String(expected.size))
    const output = await open(part, 'wx', 0o600)
    try {
      try {
        for await (const chunk of response.body) {
          signal.throwIfAborted()
          valid(received + chunk.length <= expected.size)
          await output.writeFile(chunk)
          signal.throwIfAborted()
          received += chunk.length
        }
      } finally {
        await output.close()
      }
      signal.throwIfAborted()
      valid(received === expected.size)
      phase = 'verifying'
      await verify(part, expected, signal)
      signal.throwIfAborted()
      await rename(part, target)
      signal.throwIfAborted()
      file = target
      phase = 'ready'
    } catch (error) {
      await remove(part)
      await remove(target)
      throw error
    }
  }

  async function launch(signal) {
    await verify(file, asset, signal)
    signal.throwIfAborted()
    await install(file)
    file = undefined
    phase = 'opened'
    onLaunch()
  }

  return function update(command) {
    if (Object.keys(command).length !== 1) throw Error('更新参数无效')
    switch (command.action) {
      case 'updateCheck':
        if (!active && phase !== 'opened') {
          reset()
          start('checking', 15000, check)
        }
        break
      case 'updateDownload':
        if (phase === 'available') start('downloading', 600000, download)
        break
      case 'updateInstall':
        if (phase === 'ready') start('opening', 60000, launch)
        break
      case 'updateCancel':
        if (phase !== 'opening' && phase !== 'opened') {
          reset()
          phase = 'cancelled'
        }
        break
      case 'updateStatus':
        break
      default:
        throw Error('更新操作无效')
    }
    return JSON.stringify({ phase, version: asset?.version, size: asset?.size, received })
  }
}

module.exports = { createUpdater, release }
