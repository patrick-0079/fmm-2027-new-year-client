// Optional observer, entirely in the load generator. Measure only the game
// child's process across all of its threads. Never read command lines or memory.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const hz = Number(execFileSync('getconf', ['CLK_TCK']))
const round = (n) => Math.round(n * 1000) / 1000
function points(pid) {
  const s = readFileSync('/proc/' + pid + '/stat', 'utf8')
  const stat = s.slice(s.lastIndexOf(')') + 2).split(' ')
  return { t: performance.now(), u: Number(stat[11]), s: Number(stat[12]), faults: Number(stat[9]) }
}
function memory(pid) {
  const proc = '/proc/' + pid + '/'
  const map = readFileSync(proc + 'smaps_rollup', 'utf8')
  const status = readFileSync(proc + 'status', 'utf8')
  const kb = (key, text = map) => Number(text.match(new RegExp('^' + key + ':\\s+(\\d+)', 'm'))[1])
  return {
    rss: round(kb('Rss') / 1024),
    pss: round(kb('Pss') / 1024),
    private: round((kb('Private_Clean') + kb('Private_Dirty')) / 1024),
    anon: round(kb('Anonymous') / 1024),
    swap: round(kb('Swap') / 1024),
    highWater: round(kb('VmHWM', status) / 1024),
    threads: kb('Threads', status),
  }
}
export function watchProcess(pid) {
  assert.ok(Number.isSafeInteger(pid) && pid > 0 && hz > 0)
  const start = memory(pid)
  const first = points(pid)
  let last = first
  const windows = []
  const sample = () => {
    const at = points(pid)
    const ms = at.t - last.t
    if (ms >= 900) {
      windows.push(round(((at.u + at.s - last.u - last.s) * 100000) / hz / ms))
      last = at
    }
    return at
  }
  const timer = setInterval(sample, 1000).unref()
  return () => {
    clearInterval(timer)
    const end = sample()
    const seconds = (end.t - first.t) / 1000
    const scale = 100 / hz / seconds
    return {
      start,
      end: memory(pid),
      seconds: round(seconds),
      userCpu: round((end.u - first.u) * scale),
      systemCpu: round((end.s - first.s) * scale),
      cpu: round((end.u + end.s - first.u - first.s) * scale),
      maxOneSecond: windows.length ? Math.max(...windows) : null,
      windows,
      majorPageFaults: end.faults - first.faults,
    }
  }
}
