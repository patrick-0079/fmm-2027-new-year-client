import { test } from 'node:test'
import assert from 'node:assert/strict'
import { installHost, getHost, storageKey } from '../src/host.ts'

test('the default save namespace stays compatible, embedded profiles cannot change mid-session', () => {
  assert.equal(storageKey('photos'), 'fufu2027.photos')
  assert.throws(() => installHost({ scope: 'profile.sub' }))
  const options = { scope: 'one' }
  installHost(options)
  options.scope = 'another'
  assert.equal(getHost().scope, 'one')
  assert.equal(storageKey('photos'), 'fufu2027.profile.one.photos')
  assert.throws(() => installHost({ scope: 'two' }))
})
