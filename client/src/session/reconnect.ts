// Monotonic reconnect budget, independent of the wall clock or server clock.
// Randomize even the first attempt so clients from one room don't reconnect
// and request a complete frame on the same millisecond.
export const reconnectBudget = 90_000
export function nextDelay(attempt: number, suggested = 0, random = Math.random()) {
  const base = [1000, 2000, 4000, 8000][attempt] ?? 10000
  const spread = 0.85 + Math.min(1, Math.max(0, random)) * 0.3
  return Math.max(suggested, Math.min(10000, Math.round(base * spread)))
}
export function terminalMessage(code: number) {
  switch (code) {
    case 4001:
      return '登录已失效，可能已过期或在别处登录。请重新登录。'
    case 4004:
      return '账号已在别处登录。'
    case 4003:
      return '花园已满，请稍后再试。'
    case 4009:
      return '联机数据异常，请重新进入游戏。'
    default:
      return ''
  }
}
