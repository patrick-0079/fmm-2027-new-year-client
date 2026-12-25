import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { command, Decoder, move, snowInput } from '../src/protocol/wire.ts'
import { apiFrame, apiValue, checked, media } from '../src/protocol/binary.ts'
import { games } from '../src/protocol/short.ts'
import messages from '../../protocol/messages.json' with { type: 'json' }

test('game IDs follow the wire order', () => assert.deepEqual(games, messages.games))
for (const group of ['login', 'world', ...messages.games]) {
  const cases = JSON.parse(
    readFileSync(new URL('../../protocol/fixtures/' + group + '/frames.json', import.meta.url))
  )
  for (const { kind, value, hex } of cases)
    test(group + ' / ' + kind, async () => {
      const frame = Buffer.from(hex, 'hex')
      const corrupted = Uint8Array.from(frame)
      corrupted[1] ^= 1
      assert.throws(() => checked(corrupted, messages.transport.maxInput))
      if (kind === 'pong') {
        assert.deepEqual(new Decoder().read(frame), { type: 'control', value })
        return
      }
      let bytes
      if (kind === 'api') {
        bytes = apiFrame(value)
        assert.deepEqual(await apiValue(new Response(frame, { headers: { 'content-type': media } })), value)
      } else if (kind === 'move') bytes = move(value)
      else if (kind === 'snowInput') bytes = snowInput(...value)
      else bytes = command(value)
      assert.equal(Buffer.from(bytes).toString('hex'), hex)
    })
}
