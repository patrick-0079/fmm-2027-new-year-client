import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { mkdir } from 'node:fs/promises'

export const output = fileURLToPath(new URL('../artifacts/checks/', import.meta.url))

// Test processes only. Do not import the desktop proxy environment or
// change the user's system, Edge profile, DNS or machine-wide settings.
export function directEnvironment() {
  const env = { ...process.env }
  for (const key of Object.keys(env))
    if (/^(?:(?:http|https|all|ftp|socks|no)_proxy|node_use_env_proxy)$/i.test(key)) delete env[key]
  env.NO_PROXY = '*'
  return env
}

export async function launch() {
  await mkdir(output, { recursive: true })
  const options = {
    headless: true,
    env: directEnvironment(),
    args: ['--no-proxy-server', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  }
  if (process.env.BROWSER_CHANNEL)
    return chromium.launch({ ...options, channel: process.env.BROWSER_CHANNEL })
  if (process.platform === 'win32') {
    try {
      return await chromium.launch({ ...options, channel: 'msedge' })
    } catch {
      /* Try Playwright's bundled version. */
    }
  }
  return chromium.launch(options)
}

export function watch(page) {
  const errors = []
  page.on('console', (msg) => {
    const text = msg.text()
    if (msg.type() === 'error' && !text.includes('Failed to load resource:')) errors.push(text)
    if (/INVALID_OPERATION|GL_INVALID|THREE.WebGLProgram|WebGL: CONTEXT_LOST/.test(text)) errors.push(text)
  })
  page.on('pageerror', (err) => errors.push(String(err.stack || err)))
  return errors
}
