// Logical scene state. t is in seconds, stamps on the wire use milliseconds.
// Renderers only require this read-only projection, including after a snapshot.
export interface SceneRead {
  readonly t: number
  count(id: string): number
  age(id: string): number
}
export type Mark = Readonly<{ key: string; count: number; at: number }>
export type Change = Mark | Readonly<{ key: string; count: null }>
export class Timeline implements SceneRead {
  private slots = new Map<string, Mark>()
  t = 0
  count = (id: string) => this.slots.get(id)?.count ?? 0
  age = (id: string) => Math.max(0, this.t - (this.slots.get(id)?.at ?? -1e12) / 1000)
  apply(changes: readonly Change[]) {
    for (const row of changes) {
      if (row.count === null) this.slots.delete(row.key)
      else this.slots.set(row.key, { ...row })
    }
  }
  snapshot() {
    return Array.from(this.slots.values(), (row) => ({ ...row }))
  }
  reset(marks: readonly Mark[] = []) {
    this.slots.clear()
    this.apply(marks)
  }
  shift(offset: number) {
    for (const row of this.slots.values())
      this.slots.set(row.key, { ...row, at: Math.max(0, row.at + offset) })
  }
  forget(id: string) {
    this.slots.delete(id)
  }
}

// A single action can change several entries atomically. The host sends
// absolute values, so a replay never re-runs a timing or chance check.
export class Transaction implements SceneRead {
  readonly t: number
  private base: Timeline
  private changes = new Map<string, Change>()
  constructor(base: Timeline, at: number) {
    this.base = base
    this.t = at / 1000
  }
  write(key: string, count: number | null) {
    this.changes.set(key, count === null ? { key, count } : { key, count, at: Math.round(this.t * 1000) })
  }
  tick(key: string) {
    this.write(key, this.count(key) + 1)
  }
  count(key: string) {
    const current = this.changes.get(key)
    return current ? (current.count ?? 0) : this.base.count(key)
  }
  age(key: string) {
    const current = this.changes.get(key)
    if (current) return current.count === null ? 1e12 : 0
    return Math.max(0, this.base.age(key) + this.t - this.base.t)
  }
  finish() {
    return [...this.changes.values()]
  }
}
