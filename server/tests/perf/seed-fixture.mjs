// Run only in a throwaway test checkout. Reproducible gameplay shuffles do
// not touch account keys, sessions, tickets, WebSocket challenges or TLS.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
assert.equal(process.platform, 'linux')
assert(existsSync('../.ephemeral-benchmark') && !existsSync('../.git'))
assert.equal(readFileSync('../.ephemeral-benchmark', 'utf8').trim(), resolve('.'))
function fixture(path, ...changes) {
  let source = readFileSync(path, 'utf8')
  for (const [a, b] of changes) {
    assert.equal(source.split(a).length, 2, a)
    source = source.replace(a, () => b)
  }
  writeFileSync(path, source)
}
fixture(
  'src/room/tables.rs',
  ['fn new(kind: Kind) -> Self', 'fn new(kind: Kind, slot:u32) -> Self'],
  ['Bank::new(kind)', 'Bank::new(kind,key)'],
  ['rand::thread_rng().gen_range(0..4)', 'slot as usize%4'],
  ['fn deal(self, at: i64) -> Hand', 'fn deal(self, at: i64, seed:u64) -> Hand'],
  ['self.bank.deal(at)', 'self.bank.deal(at, ((self.key as u64)<<32) | (self.number as u64))'],
  [
    'let rng = &mut rand::thread_rng();',
    'let rng = &mut <rand::rngs::StdRng as rand::SeedableRng>::seed_from_u64(seed ^ 20271224);',
  ],
  ['property::Game::deal(r, at, rand::random())', 'property::Game::deal(r, at, seed ^ 2412)']
)
fixture('src/room/doudizhu/mod.rs', [
  'self.shuffle(at, &mut rand::thread_rng());',
  'self.shuffle(at, &mut <rand::rngs::StdRng as rand::SeedableRng>::seed_from_u64(2027 + u64::from(self.deals)));',
])
