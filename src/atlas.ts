import { chart, type Tile } from './chart.ts'
import { renderChart, type Hit } from './chart-overlay.ts'
import { WalkingRoute } from './chart-route.ts'
import { zoneAt } from './rules.ts'
import { type Point, type Sheet, type District } from './chart-sites.ts'
import {
  areas,
  bearing,
  connected,
  constrain,
  extent,
  inside,
  magnify,
  nextStop,
  pinnable,
  sheetAt,
  type Destination,
  type Spot,
  type View,
} from './chart-navigation.ts'
import type { Game } from './game.ts'
import { byId } from './input.ts'
import './atlas.css'

function controls() {
  const page = byId('map-page')
  const tools = document.createElement('div')
  tools.id = 'atlas-index'
  tools.innerHTML = `
    <div id="atlas-selectors">
      <select id="atlas-area" aria-label="选择地图分区"></select>
      <select id="atlas-site" aria-label="选择目的地"></select>
    </div>
    <div id="atlas-detail">
      <div><strong id="atlas-name"></strong><span id="atlas-metric"></span></div>
      <p id="atlas-hint"></p>
      <div>
        <button type="button" id="atlas-follow" aria-pressed="false"></button>
        <button type="button" id="atlas-fit" hidden>查看路线</button>
      </div>
    </div>
    <div id="atlas-picks" aria-label="常用地点"></div>
    <div id="atlas-key">
      <span>小径</span><span>栈桥</span><span>航线</span>
    </div>`
  page.append(tools)
  const guide = document.createElement('div')
  guide.id = 'atlas-guide'
  guide.hidden = true
  guide.className = 'glass'
  guide.innerHTML = `<i></i><div><strong></strong><span></span></div><button type="button" aria-label="结束地图指引">×</button>`
  byId('hud').append(guide)
  return {
    page,
    region: byId<HTMLSelectElement>('atlas-area'),
    site: byId<HTMLSelectElement>('atlas-site'),
    name: byId('atlas-name'),
    metric: byId('atlas-metric'),
    hint: byId('atlas-hint'),
    follow: byId<HTMLButtonElement>('atlas-follow'),
    fit: byId<HTMLButtonElement>('atlas-fit'),
    picks: byId('atlas-picks'),
    key: byId('atlas-key'),
    guide,
    arrow: guide.querySelector('i')!,
    title: guide.querySelector('strong')!,
    distance: guide.querySelector('span')!,
    cancel: guide.querySelector('button')!,
  }
}

export function atlas(game: Game) {
  const ui = controls()
  const canvas = byId<HTMLCanvasElement>('atlas-view')
  const panel = byId<HTMLDialogElement>('panel')
  const scale = byId('map-scale')
  const position = (): Spot => ({ x: game.worldX, y: game.pos.y, z: game.worldZ })
  const local = () => sheetAt(position(), game.away)
  let current: Sheet = 'main'
  let group: District | undefined
  let tile: Tile | undefined
  let view: View
  let selected: Destination | undefined, guide: Destination | undefined
  const guides = new WeakMap<object, Destination>()
  let route: WalkingRoute | undefined
  let blocks = 0,
    revision = 0,
    height = 0,
    radius = 0
  let started: Spot
  let choices: Destination[] = []
  let hits: ReturnType<typeof renderChart> | undefined
  let next = 0,
    compass = 0

  function focus(sheet: Sheet, p: Point, span?: number) {
    const bounds = extent(sheet, p)
    if (!tile || tile.sheet !== sheet || tile.x !== bounds.x || tile.z !== bounds.z) {
      // Discard the last backing store before allocating a different page.
      if (tile) tile.image.width = 1
      tile = chart(sheet, bounds, game.seed)
    }
    view = span ? constrain({ ...p, span }, tile) : bounds
    hits = undefined
    next = 0
  }
  function guideToggle() {
    ui.follow.hidden = !selected
    const following = !!guide && guide.site === selected?.site
    ui.follow.textContent = following ? '结束指引' : '在画面中指路'
    ui.follow.setAttribute('aria-pressed', String(following))
    ui.fit.hidden = !following || game.away
  }
  function guideTo(a?: Destination) {
    route = undefined
    guide = a
    guideToggle()
    next = compass = 0
    // Closing the map in the same frame must show the new bearing, even
    // while the walking route is still being calculated.
    if (a) nav(performance.now(), position())
    else ui.guide.hidden = true
  }
  ui.cancel.onclick = () => guideTo()
  ui.follow.onclick = () => guideTo(guide?.site === selected?.site ? undefined : selected)
  ui.fit.onclick = () => {
    if (!guide) return
    const sheet = local()
    const p = position()
    const aim = nextStop(sheet, guide, p, typeof sheet === 'number' ? game.dreamBook.save() : undefined)
    if (!aim) return
    const destination = aim.approach ?? aim
    let x0 = Math.min(p.x, destination.x),
      x1 = Math.max(p.x, destination.x)
    let z0 = Math.min(p.z, destination.z),
      z1 = Math.max(p.z, destination.z)
    if (route)
      for (let i = route.first; i < route.points.length; i++) {
        const a = route.points[i]
        x0 = Math.min(x0, a.x)
        x1 = Math.max(x1, a.x)
        z0 = Math.min(z0, a.z)
        z1 = Math.max(z1, a.z)
      }
    group = sheet === 'main' ? undefined : areas(sheet).find((a) => a.sheet === sheet)
    focus(sheet, { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, Math.max(x1 - x0, z1 - z0) * 1.3 + 10)
    refresh()
  }
  function nav(now: number, p: Spot) {
    if (!guide) return
    const sheet = sheetAt(p, game.away)
    const target = nextStop(sheet, guide, p, typeof sheet === 'number' ? game.dreamBook.save() : undefined)
    ui.guide.hidden = !target
    if (!target) {
      route = undefined
      compass = 0
      return
    }
    // Do not load a district to satisfy a route query. A compass bearing is
    // always available while the player is in transit or a pack is pending.
    const walking = !game.away && !game.rides.active && !game.dreamBook.busy && !game.seated
    const body = game.body
    const loaded = game.districts.has(zoneAt(target.x, target.z))
    if (
      !walking ||
      !loaded ||
      route?.target !== target ||
      blocks !== game.land.blocks.length ||
      revision !== game.dreamBook.revision ||
      body.height !== height ||
      body.radius !== radius
    )
      route = undefined
    if (walking && loaded && game.grounded && !route) {
      blocks = game.land.blocks.length
      revision = game.dreamBook.revision
      height = body.height
      radius = body.radius
      started = p
      route = new WalkingRoute(p, target, body, (x, z) =>
        game.districts.has(zoneAt(x, z)) ? game.nearby(x, z) : undefined
      )
    }
    route?.advance(game.lightMode ? 0.93 : 1.35)
    if (now < compass) return
    compass = now + 62
    const path = route?.locate(p)
    if (
      game.grounded &&
      (path?.off || (route?.failed && Math.hypot(p.x - started.x, p.y - started.y, p.z - started.z) > 4))
    )
      route = undefined
    const active = route && path
    const dir = bearing(p, target.approach ? { ...target, ...target.approach } : target, game.yaw)
    const turn = active ? bearing(p, active.aim, game.yaw) : dir
    const arrived = active ? active.near : dir.close
    ui.title.textContent = target === guide.site ? target.name : '先到' + target.name
    ui.distance.textContent = arrived
      ? '已到附近'
      : active && route?.done
        ? '沿路约 ' + Math.ceil(active.remaining) + ' m'
        : dir.label
    ui.arrow.style.transform = 'rotate(' + turn.angle + 'rad)'
    ui.guide.classList.toggle('arrived', arrived)
    ui.guide.dataset.route = active ? 'walking' : route && !route.done ? 'searching' : 'bearing'
  }

  function choose(target: Destination) {
    group = target.district
    selected = target
    focus(
      group.sheet,
      target.site.approach ?? target.site,
      group.sheet === 'main' ? 65 : Math.min(52, group.span * 0.7)
    )
    refresh()
  }
  function show(region?: District) {
    group = region
    selected = undefined
    if (region) focus(region.sheet, region, region.span)
    else focus('main', position())
    refresh()
  }
  // Store the selection separately from zoom and pan. Moving the paper or
  // centring on the avatar must not drop a pinned destination.
  function refresh() {
    const all = areas(current)
    ui.region.replaceChildren()
    if (all.length > 1) ui.region.add(new Option('全境总览', ''))
    for (const district of all) ui.region.add(new Option(district.name, district.name))
    ui.region.disabled = all.length === 1
    ui.region.value = group?.name ?? ''
    choices = []
    ui.site.replaceChildren(new Option('寻找地标', ''))
    for (const district of group ? [group] : all) {
      const list = document.createElement('optgroup')
      list.label = district.name
      for (const site of district.sites) {
        choices.push({ site, district })
        list.append(new Option(site.name, String(choices.length)))
      }
      ui.site.append(list)
    }
    const chosen = choices.findIndex((t) => t.site === selected?.site)
    if (chosen >= 0) ui.site.value = String(chosen + 1)
    ui.key.hidden = tile?.sheet !== 'main'
    guideToggle()
    const { x, z } = position()
    const byDistance = (a: Destination) => Math.hypot(a.site.x - x, a.site.z - z)
    const nearby = choices
      .filter((a) => a.site !== selected?.site)
      .sort((a, b) => byDistance(a) - byDistance(b))
    const picks = group
      ? nearby.slice(0, 8)
      : [
          '相册书屋',
          '海湾广场',
          '星环摩天轮',
          '浮鲸空港',
          '白鲸大剧院',
          '地下星湖',
          '月相天文台',
          '玻璃海廊',
          '灯河码头',
          '雪兔地洞',
        ].map((name) => choices.find((a) => a.site.name === name))
    ui.picks.replaceChildren()
    for (const target of picks) {
      if (!target) continue
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = target.site.name
      button.onclick = () => choose(target)
      ui.picks.append(button)
    }
    next = 0
  }
  ui.region.onchange = () => show(areas(current).find((a) => a.name === ui.region.value))
  ui.site.onchange = () => {
    const target = choices[Number(ui.site.value) - 1]
    if (target) choose(target)
    else show(group)
  }

  function change(factor: number, from = { x: 0, z: 0 }, to = from) {
    if (!tile) return
    view = magnify(view, tile, factor, from, to)
    next = 0
  }
  const relative = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width - 0.5, z: (e.clientY - r.top) / r.height - 0.5 }
  }
  canvas.onwheel = (e) => {
    if (e.ctrlKey) return
    e.preventDefault()
    change(e.deltaY < 0 ? 1.25 : 0.8, relative(e))
  }
  function pick(p: Point) {
    if (!hits || !tile) return
    const x = canvas.clientWidth * (p.x + 0.5),
      y = canvas.clientHeight * (p.z + 0.5)
    if (hits.edge && inside(hits.edge, x, y, 3)) {
      byId('atlas-center').click()
      return
    }
    const distance = ({ box }: Hit) => Math.hypot(box.x + box.w / 2 - x, box.y + box.h / 2 - y)
    const label = hits.labels.find((a) => inside(a.box, x, y, 1))
    const icon =
      label ?? hits.icons.filter((a) => inside(a.box, x, y)).sort((a, b) => distance(a) - distance(b))[0]
    if (icon) {
      if ('site' in icon.target) choose(icon.target)
      else show(icon.target)
      return
    }
    const point = { x: view.x + p.x * view.span, z: view.z + p.z * view.span }
    if (!pinnable(tile.sheet, point)) return
    const district = areas(current)
      .filter((a) => a.sheet === tile?.sheet)
      .sort((a, b) => Math.hypot(a.x - point.x, a.z - point.z) - Math.hypot(b.x - point.x, b.z - point.z))[0]
    if (!district) return
    const floor = tile.sheet === 'grotto' ? -8.4 : tile.sheet === 'reef' ? -12 : undefined
    selected = {
      district,
      site: {
        name: '我的标记',
        ...point,
        y: floor,
        major: true,
        tip: '开启指引后，沿金线前往标记。道路不通时，箭头指向标记的方位。',
      },
    }
    refresh()
  }
  const touches = new Map<number, Point>()
  let tap: Point | undefined
  function gesture() {
    const [a, b] = touches.values()
    return b
      ? {
          centre: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 },
          span: Math.max(0.04, Math.hypot(a.x - b.x, a.z - b.z)),
        }
      : { centre: a, span: 1 }
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || touches.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    const p = relative(e)
    touches.set(e.pointerId, p)
    tap = touches.size === 1 ? p : undefined
  }
  canvas.onpointermove = (e) => {
    if (!touches.has(e.pointerId)) return
    const from = gesture()
    const p = relative(e)
    if (tap && Math.hypot(p.x - tap.x, p.z - tap.z) * canvas.clientWidth > 5) tap = undefined
    touches.set(e.pointerId, p)
    const to = gesture()
    if (!tap) change(to.span / from.span, from.centre, to.centre)
  }
  canvas.onpointerup = (e) => {
    if (touches.delete(e.pointerId) && tap) pick(tap)
    tap = undefined
  }
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    touches.delete(e.pointerId)
    tap = undefined
  }
  byId('atlas-plus').onclick = () => change(1.428)
  byId('atlas-minus').onclick = () => change(0.7)
  byId('atlas-center').onclick = () => {
    const real = local()
    focus(real, position(), Math.min(view.span, real === 'main' ? 92 : 52))
    group = real === 'main' ? undefined : areas(real).find((a) => a.sheet === real)
    refresh()
  }

  function tick(now: number) {
    if (guide) nav(now, position())
    if (now < next || !panel.open || ui.page.hidden || !canvas.clientWidth || !tile) return
    const actual = local()
    if (current !== actual) {
      current = actual
      if (!selected || !connected(actual, selected.district.sheet)) {
        selected = undefined
        group = actual === 'main' ? undefined : areas(actual).find((a) => a.sheet === actual)
        focus(actual, position())
      }
      refresh()
    }
    next = now + 100
    const p = position()
    if (selected) {
      const dir = bearing(p, { ...selected.site, ...selected.site.approach }, game.yaw)
      ui.name.textContent = selected.site.name
      const guiding = guide?.site === selected.site
      ui.metric.textContent = guiding && !ui.guide.hidden ? ui.distance.textContent : dir.label
      const intermediate = guiding && route && route.target !== selected.site ? route.target : undefined
      ui.hint.textContent = intermediate
        ? '先到' + intermediate.name + '。' + intermediate.tip
        : selected.site.tip
      if (guiding) ui.fit.textContent = route?.failed ? '查看方位' : '查看路线'
    } else {
      ui.name.textContent = game.location
      ui.metric.textContent = '当前位置'
      ui.hint.textContent = '轻点图上的名字寻找地标，拖动或缩放查看小路。'
    }
    hits = renderChart(
      game,
      canvas,
      scale,
      tile,
      view,
      selected,
      guide?.site === selected?.site ? route : undefined
    )
  }
  return {
    switchProfile(from: object, to: object) {
      if (guide) guides.set(from, guide)
      else guides.delete(from)
      touches.clear()
      tap = hits = selected = group = undefined
      guideTo()
      // The returning player's pose is restored after the profile. Wait
      // until the next frame to calculate a route from that position.
      guide = guides.get(to)
    },
    open() {
      current = local()
      panel.querySelector('h2')!.textContent =
        typeof current === 'number' ? '雪国立体书' : current === 'bloom' ? '花海地图' : '雪夜地图'
      if (guide && connected(current, guide.district.sheet)) choose(guide)
      else {
        selected = undefined
        group = current === 'main' ? undefined : areas(current).find((a) => a.sheet === current)
        focus(current, position())
        refresh()
      }
      tick(performance.now())
    },
    tick,
  }
}
