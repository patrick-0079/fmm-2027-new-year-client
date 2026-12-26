import test from 'node:test'
import assert from 'node:assert/strict'
import { nicknameError } from '../src/session/nickname.ts'

test('nickname length counts Unicode characters, including supplementary Han', () => {
  assert.match(nicknameError(''), /输入昵称/)
  assert.equal(nicknameError('雪'), '')
  assert.equal(nicknameError('𠮷'.repeat(12)), '')
  assert.match(nicknameError('𠮷'.repeat(13)), /最多 12/)
})

test('nickname rules distinguish unsupported characters from consecutive digits', () => {
  assert.equal(nicknameError('A1234雪5678'), '')
  assert.match(nicknameError('雪12345'), /连续 5 位数字/)
  for (const char of ['!', ' ', '々', '〇', 'Ａ', '１', '🌸', '\u{2ee60}', '\u{323b0}'])
    assert.match(nicknameError('雪' + char), /不支持的字符/)
  for (const cp of [0x3400, 0x4dbf, 0x4e00, 0x9fff, 0x20000, 0x2ee5f, 0x30000, 0x323af])
    assert.equal(nicknameError(String.fromCodePoint(cp)), '')
})
