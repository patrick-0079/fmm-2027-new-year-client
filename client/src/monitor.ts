import { command, isRebinding, keyName, onBindings, textInput } from '../../src/bindings.ts'
import type { PictureCache } from './protocol/art.ts'
import type { Hooks } from '../../src/hooks.ts'

const size = (n: number) => (n >= 1024 ? (n / 1024).toFixed(1) + ' KiB' : Math.round(n) + ' B')
const latency = (v?: number) => (v === undefined ? '—' : Math.round(v) + ' ms')
const percentile = (list: number[], p: number) =>
  list.length ? [...list].sort((a, b) => a - b)[Math.ceil(list.length * p) - 1] : undefined

// A display-only observer. Never retain payloads, account identifiers, URLs,
// passwords or authorization tokens. There is no command channel or debug flag.
export class Monitor {
  pictures?: PictureCache
  status = '正在连接'
  service = '—'
  refreshRate = '—'
  spectatorRate = '—'
  online = 0
  nearby = 0
  meadow = false
  snow?: number
  snowName = ''
  reconnects = 0
  corrupt = 0
  buffered = 0
  unsaved = 0
  code = 0
  private panel = document.createElement('aside')
  private ping: number[] = []
  private lastRx = 0
  private lastPose = 0
  private lastTick = performance.now()
  private frameCount = 0
  private latest = { tx: 0, rx: 0, expanded: 0, sent: 0, got: 0, full: 0, delta: 0 }
  private info = new Map<string, HTMLElement>()
  private bars: HTMLElement[] = []
  private active = false
  private rates = { ...this.latest, fps: 0 }
  constructor() {
    const panel = this.panel
    panel.id = 'network-monitor'
    panel.setAttribute('aria-label', '联机状态，只读')
    panel.setAttribute('popover', 'manual')
    panel.hidden = true
    panel.innerHTML =
      '<div class="net-heading"><strong>联机状态</strong><small>只读　F3 收起</small></div><div class="net-bars" aria-hidden="true"></div>'
    const bars = panel.querySelector('.net-bars')!
    for (let i = 0; i < 24; i++) {
      const bar = document.createElement('i')
      bars.append(bar)
      this.bars.push(bar)
    }
    for (const caption of [
      '连接',
      '服务',
      '大厅 / 观战',
      '网络',
      '在线人数',
      '地图 / 同步人数',
      '往返延迟',
      'P95 / 抖动',
      '上行',
      '下行',
      '压缩节省',
      '位置帧',
      '最近收包',
      '待发数据',
      '收集存档',
      '图案等待',
      '图案缓存命中率',
      '重连 / 校验失败',
      '上次断开',
      '画面帧率',
    ]) {
      const line = document.createElement('div'),
        key = document.createElement('span'),
        value = document.createElement('b')
      key.textContent = caption
      line.append(key, value)
      panel.append(line)
      this.info.set(caption, value)
    }
    panel.addEventListener('click', () => {
      if (panel.hasAttribute('data-tappable')) this.dismiss()
    })
    onBindings(() => this.caption())
    this.caption()
    document.body.append(panel)
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || textInput(event) || isRebinding()) return
        const key = command(
          event,
          document.body.classList.contains('at-rink')
            ? 'fight'
            : document.body.classList.contains('at-mahjong')
              ? 'mahjong'
              : document.body.classList.contains('at-doudizhu')
                ? 'doudizhu'
                : document.body.classList.contains('at-property')
                  ? 'property'
                  : 'play'
        )
        if (key !== 'F3' && !(key === 'KeyX' && this.active)) return
        if (
          key === 'F3' &&
          event.code !== 'F3' &&
          document.querySelector('dialog[open]:not(#snow-panel,#games-menu)')
        )
          return
        event.preventDefault()
        event.stopImmediatePropagation()
        if (event.repeat) return
        if (!this.dismiss()) this.show()
      },
      true
    )
    window.setInterval(() => {
      const now = performance.now(),
        dt = (now - this.lastTick) / 1000
      if (dt >= 0.92) {
        const l = this.latest
        this.rates = {
          tx: l.tx / dt,
          rx: l.rx / dt,
          expanded: l.expanded / dt,
          sent: l.sent / dt,
          got: l.got / dt,
          full: l.full / dt,
          delta: l.delta / dt,
          fps: this.frameCount / dt,
        }
        this.frameCount = 0
        this.lastTick = now
        this.latest = { tx: 0, rx: 0, expanded: 0, sent: 0, got: 0, full: 0, delta: 0 }
      }
      if (this.active) this.draw()
    }, 250)
  }
  private caption() {
    this.panel.querySelector('small')!.textContent = this.panel.hasAttribute('data-tappable')
      ? '只读　点按面板收起'
      : '只读　' + keyName('F3') + ' 收起'
  }
  show(tappable = false) {
    this.active = true
    this.panel.toggleAttribute('data-tappable', tappable)
    this.caption()
    this.draw()
    this.panel.hidden = false
    this.panel.showPopover?.()
  }
  dismiss() {
    if (!this.active) return false
    this.active = false
    this.panel.hidePopover?.()
    this.panel.hidden = true
    return true
  }
  attach(api: Hooks) {
    api.on('frame', () => this.frame())
  }
  frame() {
    this.frameCount++
  }
  reset() {
    this.lastRx = this.lastPose = this.buffered = 0
    this.ping.length = 0
    this.service = this.refreshRate = this.spectatorRate = '—'
  }
  rtt(v: number) {
    if (v >= 0 && v < 30000) {
      this.ping.push(v)
      if (this.ping.length > 24) this.ping.shift()
    }
  }
  send(n: number, queued: number) {
    this.latest.tx += n
    this.latest.sent++
    this.buffered = queued
  }
  receive(n: number, expanded = n) {
    this.latest.rx += n
    this.latest.expanded += expanded
    this.latest.got++
    this.lastRx = performance.now()
  }
  pose(full: boolean) {
    this.latest[full ? 'full' : 'delta']++
    this.lastPose = performance.now()
  }
  private draw() {
    const put = (key: string, value: string) => {
      this.info.get(key)!.textContent = value
    }
    const p = this.ping,
      r = this.rates
    const changes = p.slice(1).map((v, i) => Math.abs(v - p[i]))
    const jitter = changes.length ? changes.reduce((a, b) => a + b) / changes.length : undefined
    const now = performance.now()
    const link = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection
    put('连接', this.status)
    put('服务', this.service)
    put('大厅 / 观战', this.refreshRate + ' / ' + this.spectatorRate)
    put(
      '网络',
      navigator.onLine ? ['设备在线', link?.effectiveType?.toUpperCase()].filter(Boolean).join(' · ') : '离线'
    )
    put('在线人数', this.online ? String(this.online) + ' 人' : '—')
    put(
      '地图 / 同步人数',
      this.online
        ? (this.snow !== undefined ? this.snowName : this.meadow ? '花海' : '主地图') +
            ' · ' +
            (this.snow ?? this.nearby) +
            ' 人'
        : '—'
    )
    put('往返延迟', latency(p.at(-1)))
    put('P95 / 抖动', latency(percentile(p, 0.95)) + ' / ' + latency(jitter))
    put('上行', size(r.tx) + '/s · ' + Math.round(r.sent) + ' 包/s')
    put('下行', size(r.rx) + '/s · ' + Math.round(r.got) + ' 包/s')
    const saved = r.expanded - r.rx
    put(
      '压缩节省',
      r.rx ? (saved > 0 ? Math.round((100 * saved) / r.expanded) + '% · ' + size(saved) + '/s' : '0%') : '—'
    )
    put(
      '位置帧',
      this.lastPose && now - this.lastPose < 3000
        ? '全量 ' + Math.round(r.full) + ' · 增量 ' + Math.round(r.delta) + ' /s'
        : '—'
    )
    put('最近收包', this.lastRx ? latency(now - this.lastRx) + ' 前' : '—')
    put('待发数据', size(this.buffered))
    put('收集存档', this.unsaved ? this.unsaved + ' 项待保存' : '无待存项')
    const art = this.pictures
    put(
      '图案等待',
      art ? art.pending + ' 个' + (art.pending ? ' · 最长 ' + latency(art.oldest(now)) : '') : '—'
    )
    put(
      '图案缓存命中率',
      art && art.hits + art.misses ? Math.round((100 * art.hits) / (art.hits + art.misses)) + '%' : '—'
    )
    put('重连 / 校验失败', this.reconnects + ' / ' + this.corrupt)
    put('上次断开', this.code ? String(this.code) : '—')
    put('画面帧率', r.fps ? Math.round(r.fps) + ' FPS' : '—')
    for (let i = 0; i < this.bars.length; i++) {
      const v = p[i + p.length - this.bars.length]
      const bar = this.bars[i]
      bar.style.height = v === undefined ? '2px' : Math.min(100, 8 + v * 0.48) + '%'
      bar.style.background =
        v === undefined ? '#526083' : v > 180 ? '#ff9faf' : v > 85 ? '#ffdb94' : '#74e4c5'
    }
  }
}
