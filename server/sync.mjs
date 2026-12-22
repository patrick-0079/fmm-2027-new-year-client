// Prepare the server's game rules. No HTML, browser entry point or media is needed.
import { mkdirSync, copyFileSync } from 'node:fs'
const dest = new URL('./.engine/src/', import.meta.url)
mkdirSync(dest, { recursive: true })
for (const file of ['rules.ts', 'inventory.ts'])
  copyFileSync(new URL('../src/' + file, import.meta.url), new URL(file, dest))
await import('./ops/layout.mjs')
