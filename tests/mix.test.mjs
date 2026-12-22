import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FireworkAudio, MAX_VISITOR_VOICES, MAX_FIREWORK_VOICES } from '../src/firework-audio.ts'

function mixer() {
  const levels = []
  const sources = []
  const node = () => ({
    connect() {
      return this
    },
    disconnect() {},
  })
  const param = () => ({
    value: 0,
    setValueAtTime(value) {
      this.value = value
    },
    setTargetAtTime(value) {
      this.value = value
    },
  })
  const ctx = {
    state: 'running',
    currentTime: 0,
    createBuffer: (_, length) => ({ getChannelData: () => new Float32Array(length) }),
    createGain() {
      const gain = param()
      levels.push(gain)
      return { ...node(), gain }
    },
    createStereoPanner() {
      return { ...node(), pan: param() }
    },
    createBufferSource() {
      const source = { ...node(), playbackRate: param(), start() {} }
      sources.push(source)
      return source
    },
  }
  return { audio: new FireworkAudio(ctx, node()), levels, sources }
}
test('similar bursts select the nearer voice and preserve stereo separation', () => {
  const { audio, levels } = mixer()
  audio.play('bloom', -0.8, 0.2, 0, 'visitor')
  audio.play('ice', -0.7, 0.9, 0.028, 'visitor')
  assert.equal(audio.playing, 1)
  assert(levels[0].value > 0.75)
  audio.play('petals', 0.8, 0.7, 0.042, 'visitor')
  assert.equal(audio.playing, 2)
  audio.play('bloom', -0.8, 1, 0.05, 'local')
  assert.equal(audio.playing, 3)
  audio.dispose()
})
test('visitors cannot fill the local or midnight budget and voices are reused', () => {
  const { audio, levels, sources } = mixer()
  for (const id of [
    'bloom',
    'fuse',
    'wheel',
    'croak',
    'whistle',
    'shake',
    'twinkle',
    'deep',
    'sing',
    'sneeze',
  ])
    audio.play(id, 0, 1, 0.01, 'visitor')
  assert.equal(audio.playing, MAX_VISITOR_VOICES)
  audio.play('bloom', 0, 1, 0.02, 'show')
  audio.play('shoot', 0, 0.6, 0.03, 'local')
  assert.equal(audio.playing, MAX_VISITOR_VOICES + 2)
  for (let i = 0; i < 30; i++) audio.play('kick', 0, 1, i / 5)
  assert.equal(audio.playing, MAX_FIREWORK_VOICES)
  for (const s of sources) s.onended()
  assert.equal(audio.playing, 0)
  audio.play('bloom', 0, 1, 7)
  assert.equal(levels.length, MAX_FIREWORK_VOICES)
  audio.dispose()
  assert.equal(audio.playing, 0)
})
