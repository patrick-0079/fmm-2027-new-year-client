// Client build inputs are local copies, never fetched from the game API.
import { mkdirSync, cpSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
const root = fileURLToPath(new URL('.', import.meta.url))
const target = join(root, '.engine')
mkdirSync(target, { recursive: true })
cpSync(join(root, '../src'), join(target, 'src'), { recursive: true })
cpSync(join(root, '../server/shared'), join(target, 'shared'), { recursive: true })
await import('./ops/furniture.mjs')
