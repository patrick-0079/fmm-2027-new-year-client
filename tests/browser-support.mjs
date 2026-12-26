import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdir } from 'node:fs/promises'

export const output = fileURLToPath(new URL('../artifacts/checks/', import.meta.url))

export async function checkCameraLayout(page, expected) {
  const conflicts = await page.evaluate((expected) => {
    const targets = '#camera-guide,#tip,#camera-bar,.focus-mark,#last-shot,#joystick,#crouch,#use,#jump,#belt'
    const boxes = new Map()
    const hits = []
    for (const element of document.querySelectorAll(targets)) {
      const box = element.getBoundingClientRect()
      if (!box.width || !box.height) continue
      const name = element.id ? '#' + element.id : '.focus-mark'
      if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight)
        hits.push(name + ' outside viewport')
      for (const [other, { left, right, top, bottom }] of boxes) {
        if (left < box.right && right > box.left && top < box.bottom && bottom > box.top)
          hits.push(name + ' overlaps ' + other)
      }
      boxes.set(name, box)
    }
    if (!boxes.has(expected)) hits.push(expected + ' missing')
    return hits
  }, expected)
  assert.deepEqual(conflicts, [], 'camera controls must stay visible and clear of each other')
}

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
