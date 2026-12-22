// Wall time comes exclusively from the room. The browser's monotonic clock
// measures transit time and advances the estimate between server messages.
export class ServerClock {
  private offset?: number
  private last = -Infinity
  private lastSnapshot = -Infinity
  private samples: { lag: number; offset: number; received: number }[] = []

  welcome(server: number, sent: number, received: number) {
    this.samples.length = 0
    this.last = -Infinity
    this.lastSnapshot = -Infinity
    this.offset = server - received + (received - sent) / 2
  }

  pong(server: number, sent: number, received: number) {
    const lag = received - sent
    if (
      this.offset === undefined ||
      !Number.isFinite(server) ||
      !Number.isFinite(lag) ||
      lag < 0 ||
      lag > 3000
    )
      return
    const offset = server - received + lag / 2
    // Prefer recent low-latency exchanges. Discard an old baseline after a
    // clock change or sleep, instead of waiting for every old sample to expire.
    if (Math.abs(offset - this.offset) > 500 + lag / 2) {
      this.samples.length = 0
      this.last = -Infinity
    }
    this.samples = this.samples.filter((s) => received - s.received < 15000)
    this.samples.push({ lag, offset, received })
    this.offset = this.samples.reduce((a, b) => (a.lag < b.lag ? a : b)).offset
  }

  snapshot(server: number, received: number) {
    if (this.offset === undefined || !Number.isFinite(server)) return false
    // WebSocket delivers snapshots in order. Latency can delay a message
    // but only a clock adjustment at the source can reverse its timestamp.
    const rewound = server < this.lastSnapshot - 500
    this.lastSnapshot = server
    // Even a delayed snapshot gives a lower bound on server time. This
    // recovers immediately if performance.now() paused while the OS slept.
    if (rewound || server > received + this.offset + 50) {
      this.offset = server - received
      this.samples.length = 0
      if (rewound) this.last = -Infinity
    }
    return rewound
  }

  now(local: number) {
    if (this.offset === undefined) return
    // A jittery reply must not replay a countdown second or a fireworks cue.
    this.last = Math.max(this.last, local + this.offset)
    return this.last
  }
}
