import * as T from 'three'
import { type Game } from './game.ts'
import { byId } from './input.ts'
import { MIDNIGHT, beijing, type Zone, TOWER, FLOOR, LOFT } from './rules.ts'
import { shopData } from './surfaces.ts'
import { pieces } from './bell.ts'
import type { Action } from './blocks.ts'

type Marker = [string, Zone, number, number, number?, number?, number?]
export const marks: Marker[] = [
  ['花拱门', 'garden', 0, 11.09],
  ['爱心广场', 'garden', 0, 1],
  ['大屏观赏位', 'garden', 1.27, 1.475, -0.658, 0.245],
  ['气球摊', 'garden', -8.569, 1.593, 0.45],
  ['小屋门廊', 'garden', 0, -11.801, 0, -0.081],
  ['小狐狸', 'garden', -1.215, -16.114, 0, -0.519],
  ['粉色电视', 'garden', -4.993, -22.861, 0.256, -0.116],
  ['月窗', 'garden', 0, -24.328, 0, 0.074],
  ['小屋楼梯', 'garden', 6.088, -14.107, 0, 0.285],
  ['小屋二楼', 'garden', 5.811, -24.231, 1.57, -0.157, FLOOR + LOFT],
  ['二楼衣橱', 'garden', -4.717, -23.539, 1.576, -0.115, FLOOR + LOFT],
  ['二楼回廊', 'garden', -1.984, -14.647, -0.303, -0.511, FLOOR + LOFT],
  ['星光卧室', 'garden', -4.332, -14.13, 0.284, -0.194, FLOOR + LOFT],
  ['木桥', 'garden', 18.4, -8.4, -1.57, -0.216],
  ['烟花摊', 'garden', 8.922, 7.794, -1.269, -0.33],
  ['小镇入口', 'town', 0, 11, 0, 0.119],
  ['许愿喷泉', 'town', 0, 2.939],
  ['钟楼大门', 'town', 0, TOWER.z + 8.156, 0, 0.294],
  ['钟楼楼梯', 'town', 3.969, TOWER.z + 3.985, 0, 0.26],
  ['敲钟', 'town', 0, TOWER.z + 3.263, 0, 0.228, TOWER.deck],
  ['观景台', 'town', 1.239, TOWER.z + 4.654, Math.PI, -0.278, TOWER.deck],
  ...shopData.map(
    ([x, z, a, , name]) =>
      [name, 'town', x + 1.413 * Math.sin(a), z + 1.413 * Math.cos(a), a, -0.119, 0.0695] as Marker
  ),
  ['古树全景', 'courage', 0.26, 11.984, 0.371, 0.043],
  ['园丁和花圃', 'courage', -4.331, 10.498, 0, -0.332],
  ['石桥', 'courage', 5.94, 1, -1.57, -0.151],
  ['苹果树', 'courage', 14.528, -2.726, 0, 0.071],
  ['勇气之花', 'courage', 1.025, -9.736],
  ['月铃坡', 'hill', 0, 11.44, 0, -0.129],
  ['月牙亭', 'hill', 0, -9.62, 0, 0.126],
  ...pieces.map((p) => ['收集 · ' + p.name, p.zone, p.x, p.z + 1.335, 0, -0.304] as Marker),
]

function colliderLines(game: Game) {
  const edges = new T.EdgesGeometry(new T.BoxGeometry())
  const pts = edges.attributes.position
  const pos: number[] = [],
    colors: number[] = []
  const p = new T.Vector3()
  for (const b of game.build.blocks.concat(game.toys.blocks)) {
    for (let i = 0; i < pts.count; i++) {
      p.fromBufferAttribute(pts, i).multiply(new T.Vector3(b.w * 2, b.hi - b.lo, b.d * 2))
      pos.push(b.x + p.x * b.c + p.z * b.s, p.y + (b.lo + b.hi) * 0.5, b.z + p.z * b.c - p.x * b.s)
      colors.push(...(b.solid ? [0.99, 0.36, 0.63] : [0.427, 0.69, 1]))
    }
  }
  for (const a of game.build.actions) {
    const y = a.y + 0.042
    for (let j = 0; j < 32; j++)
      for (const k of [j, j + 1]) {
        const theta = (k * Math.PI) / 16
        pos.push(a.x + a.range * Math.sin(theta), y, a.z + a.range * Math.cos(theta))
        colors.push(0.197, 1, 0.729)
      }
  }
  edges.dispose()
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const mat = new T.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
  })
  const lines = new T.LineSegments(geo, mat)
  game.scene.add(lines)
  return lines
}
export function debug(game: Game, tip: (s: string) => void, release: () => void, trial: () => void) {
  const panel = byId('debug')
  panel.innerHTML = `
    <div class="title">验收调试 <span><button id="swap">换边</button> <button id="fold">收起</button> <button id="debug-close">关闭</button></span></div>
    <output id="stats"></output>
    <div id="tools">
    <hr>
    <label>快速定位<select id="marker">${marks.map(([name], i) => '<option value="' + i + '">' + name + '</option>').join('')}</select>
      <button id="warp">前往</button></label>
    <label>地图坐标<input type="number" id="dx" aria-label="X" step=".5" value="0" style="width:26%"><input type="number" id="dz" aria-label="Z" step=".5" value="0" style="width:26%"><button id="move">定位</button></label>
    <div class="row"><button id="trial">试用月光铃</button><button id="entry">回营地</button></div>
    <label id="field-lookup" hidden>花海试游<select id="spot">
      <option value="benchcamp">营火长椅</option><option value="wreath">七色花丛</option>
      <option value="lamb">小羊</option><option value="jelly">下一只水母</option>
      <option value="echo">回声石堆</option></select><button id="find-spot">查找</button></label>
    <small>试游不消耗烟花，不解锁道具或写入收集进度。花海内可直接定位远方坐标。</small>
    <hr>
    <span class="desk">模拟北京时间</span>
    <div class="row"><input id="date" aria-label="北京时间" type="datetime-local" step="1" value="2026-12-31T23:59:50"><button id="apply">应用</button></div>
    <div class="row">${['清晨', '正午', '黄昏', '夜晚'].map((item, i) => '<button data-h="' + [6, 12, 18, 22][i] + '">' + item + '</button>').join('')}</div>
    <div class="row">${[-10, -3, 0, 1.6, 10, 32].map((n) => '<button data-t="' + n + '">' + (n > 0 ? '+' : '') + n + 's</button>').join('')}</div>
    <div class="row"><button id="pause">定格时钟</button><button id="restore" class="reset">恢复真实时间</button></div>
    <hr>
    <label class="flag"><input type="checkbox" id="wire">碰撞体与互动范围</label>
    <label class="flag"><input type="checkbox" id="free-pyro">试放烟花（不扣库存）</label>
    <label class="flag"><input type="checkbox" id="hide-actor">隐藏人物</label>
    <div class="row"><button id="dv">切换视角</button><button id="dg">回花拱门</button></div>
    <small>粉线为实体，蓝线为镜头边界，绿圈为互动距离。模拟时间只在本次打开期间生效。</small>
    </div>`
  let lines: ReturnType<typeof colliderLines> | undefined
  let blocks = ''
  const input = byId<HTMLInputElement>('date')
  function toggle() {
    release()
    if (document.pointerLockElement) document.exitPointerLock()
    panel.hidden = !panel.hidden
    if (!panel.hidden) input.value = game.clockView.input
    if (panel.hidden) {
      byId('world').focus()
      if (lines) lines.visible = false
    }
  }
  byId('debug-close').onclick = toggle
  byId('swap').onclick = () => panel.classList.toggle('on-left')
  byId('fold').onclick = () => {
    const small = panel.classList.toggle('mode-small')
    byId('fold').textContent = small ? '展开' : '收起'
  }
  byId('warp').onclick = () => {
    const [, id, x, z, yaw, pitch, level] = marks[Number(byId<HTMLSelectElement>('marker').value)]
    game.go(id, x, z, yaw, pitch, level)
    byId('world').focus()
  }
  const freePyro = byId<HTMLInputElement>('free-pyro')
  freePyro.checked = game.debugPyro
  freePyro.onchange = () => {
    game.debugPyro = freePyro.checked
    tip(
      game.debugPyro
        ? '试放已开启，刷新后恢复库存显示'
        : game.trialVisit
          ? '花海试游期间仍可免费试放'
          : '试放已关闭，恢复原有库存'
    )
    byId('world').focus()
  }
  byId('trial').onclick = trial
  byId('entry').onclick = () => game.camp()
  byId('find-spot').onclick = () => {
    if (!game.away || !game.trialVisit) return
    const prefix = byId<HTMLSelectElement>('spot').value
    const nearby = () => {
      const score = (a: Action) =>
        Math.hypot(a.x - game.pos.x, a.z - game.pos.z) + (game.wonders.hasHeard(a.id) ? 1000 : 0)
      return game.build.actions.filter((a) => a.id.startsWith(prefix)).sort((a, b) => score(a) - score(b))[0]
    }
    let a = nearby()
    if (!a) {
      game.camp()
      a = nearby()
    }
    if (!a) return tip('附近没有找到，换个区块试试')
    const x = a.x + game.field!.ox,
      z = a.z + game.field!.oz
    if (prefix === 'benchcamp') game.teleport(7.77, 11.34, 0, 0.12)
    else game.teleport(x, z + Math.min(1.52, a.range - 0.246), 0, prefix === 'jelly' ? 0.025 : -0.274)
    byId('world').focus()
  }
  byId('move').onclick = () => {
    const x = byId<HTMLInputElement>('dx').valueAsNumber,
      z = byId<HTMLInputElement>('dz').valueAsNumber
    if (!Number.isFinite(x + z) || !game.canStand(x, z)) {
      tip('该坐标在道路之外或有障碍物')
      return
    }
    game.teleport(x, z, game.yaw, game.pitch)
    byId('world').focus()
  }
  function set(ms: number) {
    if (!Number.isFinite(ms)) return tip('请填写有效的日期和时间')
    game.festival.rehearsal = null
    game.clock.set(ms, Date.now())
    input.value = beijing(ms).input
  }
  byId('apply').onclick = () => set(Date.parse(input.value + '+08:00'))
  panel
    .querySelectorAll<HTMLButtonElement>('[data-t]')
    .forEach((b) => (b.onclick = () => set(MIDNIGHT + Number(b.dataset.t) * 1000)))
  panel
    .querySelectorAll<HTMLButtonElement>('[data-h]')
    .forEach((b) => (b.onclick = () => set(MIDNIGHT - (24 - Number(b.dataset.h)) * 3600000)))
  byId('pause').onclick = () => {
    const now = Date.now()
    if (game.festival.rehearsal !== null) set(MIDNIGHT + game.clock.now(now) - game.festival.rehearsal)
    game.clock.pause(!game.clock.paused, now)
    input.value = beijing(game.clock.now(now)).input
  }
  byId('restore').onclick = () => {
    game.festival.rehearsal = null
    game.clock.reset()
    input.value = beijing(Date.now()).input
    tip('已恢复北京时间')
  }
  byId('dv').onclick = () => {
    game.first = !game.first
  }
  byId('dg').onclick = () => game.home()
  let frames = 0,
    total = 0,
    fps = 0
  function tick(dt: number, action: Action | undefined) {
    if (dt > 0 && dt < 0.5) {
      total += dt
      frames++
    }
    if (total > 0.45) {
      fps = Math.round(frames / total)
      frames = 0
      total = 0
    }
    if (panel.hidden) return
    const show = byId<HTMLInputElement>('wire').checked
    const key =
      (game.away
        ? 'field' + game.field!.revision + ':' + Math.floor(game.time * 3)
        : 'main' + game.build.blocks.length) +
      ':' +
      game.toys.revision
    if (show && (!lines || blocks !== key)) {
      if (lines) {
        game.scene.remove(lines)
        lines.geometry.dispose()
        lines.material.dispose()
      }
      lines = colliderLines(game)
      blocks = key
    }
    if (lines) lines.visible = show
    game.hideActor = byId<HTMLInputElement>('hide-actor').checked
    if (frames % 6 !== 0 && dt < 0.052) return
    const r = game.renderer,
      info = r.info.render
    const pos = game.pos,
      v = game.clockView
    byId('trial').textContent = game.away ? '摇铃返回' : '试用月光铃'
    byId('field-lookup').hidden = !game.trialVisit
    byId<HTMLButtonElement>('entry').disabled = !game.away
    byId('pause').textContent = game.clock.paused ? '继续时钟' : '定格时钟'
    const mode =
      game.festival.rehearsal !== null
        ? '预演'
        : game.clock.override === null
          ? '真实'
          : game.clock.paused
            ? '定格'
            : '模拟'
    byId('stats').textContent = [
      mode + '  ' + v.input.replace('T', ' ') + '  ' + v.phase,
      game.location + '   ' + (game.first ? '第一' : '第三') + '人称  ' + fps + ' FPS',
      'XYZ  ' + [game.worldX, pos.y, game.worldZ].map((n) => n.toFixed(2)).join(' / '),
      (game.seated ? '坐姿' : game.crouching ? '蹲姿' : game.grounded ? '站立' : '腾空') +
        '  水平 ' +
        game.speed.toFixed(2) +
        '  垂直 ' +
        game.vy.toFixed(2) +
        '  实体 ' +
        (game.build.blocks.length + game.toys.blocks.length),
      '视角 ' +
        [game.yaw, game.pitch].map((n) => Math.round((n * 180) / Math.PI) + '°').join('  ') +
        '   镜距 ' +
        game.distance.toFixed(2),
      r.domElement.width +
        '×' +
        r.domElement.height +
        '   ' +
        info.calls +
        ' 次绘制  ' +
        (info.triangles / 10000).toFixed(1) +
        ' 万三角形',
      '资源 ' + game.sources.size + '/5  ' + game.source + '   ' + (action?.title ?? '附近无互动'),
      game.away
        ? '花海种子 ' + game.seed + '  区块 ' + game.field!.tiles.size
        : '信物 ' + game.pieces.size + '/3  ' + (game.ready ? '月光铃已合成' : '月光铃未合成'),
    ].join('\n')
  }
  return { toggle, tick }
}
