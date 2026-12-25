// Serve the compiled site with its real CSP on loopback for browser tests.
import { preview } from 'vite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const port = Number(process.env.FMM_PREVIEW_PORT || 4390)
assert(Number.isInteger(port) && port > 1023 && port <= 65535)
const outDir = 'tmp/workers/multiplayer'
const csp = readFileSync(outDir + '/_headers', 'utf8').match(/Content-Security-Policy: ([^\r\n]+)/)[1]
const server = await preview({
  configFile: false,
  build: { outDir },
  preview: { host: '127.0.0.1', port, strictPort: true, headers: { 'Content-Security-Policy': csp } },
})
server.printUrls()
