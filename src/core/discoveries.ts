import type { Secret } from './items.ts'

// Visit rules only. The game applies rewards to private storage, and an
// independent presenter animates the melody, whale and collectible marker.
export class Discoveries {
  private touched = new Set<string>()
  private seated = 0
  private bells = 0
  private lastBell = -100
  get voices() {
    return this.touched.size
  }
  heard(id: string) {
    return this.touched.has(id)
  }
  clear(visit: boolean) {
    if (visit) this.touched.clear()
    this.bells = this.seated = 0
    this.lastBell = -100
  }
  meet(id: string, time: number, crouching: boolean, foxSuit: boolean): Secret | undefined {
    if (id === 'echo') return 'echo'
    if (id.startsWith('jelly') && this.touched.size < 3) {
      this.touched.add(id)
      if (this.voices === 3) return 'choir'
    }
    if (id.startsWith('lamb') && crouching) return 'flock'
    if (id === 'memory') return 'calendar'
    if (id === 'fox' && foxSuit) return 'foxnote'
    if (id === 'bell') {
      this.bells = time - this.lastBell < 4.8 ? this.bells + 1 : 1
      this.lastBell = time
      if (this.bells >= 3) {
        this.bells = 0
        return 'midbell'
      }
    }
  }
  rest(seat: string | undefined, dt: number) {
    const previous = this.seated
    this.seated = seat === 'benchcamp' ? previous + dt : 0
    return this.seated >= 6 && previous < 6
  }
}
