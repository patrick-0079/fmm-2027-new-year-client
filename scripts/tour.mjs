// Record a tour with the real game loop, browser audio graph and input handlers.
// Only this local script requires FFmpeg. The game has no video dependency.
import { createServer } from 'vite'
import { launch, watch } from '../tests/browser-support.mjs'
import { parcels } from '../src/core/trials.ts'
import { hoops, rangeSpot } from '../src/core/hoops.ts'
import { MIDNIGHT, FLOOR, THIRD, HOUSE_Z } from '../src/rules.ts'
import { marks } from '../src/landmarks.ts'
import { mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const folder = 'tmp/tour/'
const file = 'artifacts/fufu-2027-tour.mp4'
await mkdir(folder, { recursive: true })
const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5223, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
let browser, log
try {
  browser = await launch()
  const p = await browser.newPage({ viewport: { width: 1600, height: 900 }, acceptDownloads: true })
  const errors = watch(p)
  await p.addInitScript(() => {
    localStorage.setItem('fufu2027.seed', '2027')
  })
  await p.goto(server.resolvedUrls.local[0])
  await p.waitForFunction(() => window.game?.sources.size === 5)
  const press = (code) => p.keyboard.press(code)
  for (const id of ['ribbon', 'silver', 'stone']) {
    await p.evaluate((id) => {
      const q = game.land.actions.find((q) => q.id === id)
      game.teleport(q.x, q.z + 1.335, 0, -0.3)
    }, id)
    await p.waitForFunction((id) => game.near()?.id === id, id)
    await press('e')
  }
  await p.waitForFunction(() => game.ready)
  await press('m')
  await p.waitForFunction(() => audio.synth?.ctx.state === 'running')
  const download = p.waitForEvent('download', { timeout: 185000 })
  log = await p.evaluate(
    async ({ marks, midnight, house, third, hoop, spot, startPad, second }) => {
      const g = game
      const frame = () => new Promise((r) => requestAnimationFrame(r))
      const key = (code, down = true) =>
        window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, cancelable: true }))
      const press = (code) => {
        key(code)
        key(code, false)
      }
      const smooth = (r) => r * r * (3 - 2 * r)
      const bound = (r) => Math.max(0, Math.min(r, 1))
      g.quality = 'high'
      g.resize()
      g.clock.pause(false, Date.now())
      // Warm the meadow's materials before the first cut to the tent.
      g.travel()
      for (let i = 0; i < 12; i++) await frame()
      g.travel()
      g.home()
      g.clock.set(midnight - 1830000, Date.now())
      for (let i = 0; i < 18; i++) await frame()
      const stream = g.renderer.domElement.captureStream(30)
      const mixer = audio.synth.ctx.createMediaStreamDestination()
      audio.synth.main.connect(mixer)
      stream.addTrack(mixer.stream.getAudioTracks()[0])
      const recorder = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp8,opus',
        videoBitsPerSecond: 19_000_000,
        audioBitsPerSecond: 192000,
      })
      const chunks = []
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      const stopped = new Promise((r) => (recorder.onstop = r))
      const cuts = []
      const rolling = performance.now()
      recorder.start(800)
      // Start the encoder early. The first keyframe can take several frames
      // on integrated GPUs, long before the first recorded movement.
      while (performance.now() - rolling < 1710) await frame()
      const start = performance.now()
      const pre = (start - rolling) / 1000
      async function shot(title, mark, duration, opts = {}) {
        const {
          suit = 'berry',
          first = false,
          clean = false,
          time = -1830,
          slot = 1,
          events = [],
          pan = 0,
          tilt = 0,
          move = [0, 1],
        } = opts
        const coords = typeof mark === 'string' ? marks.find((m) => m[0] === mark).slice(1) : mark
        if (coords) g.go(...coords)
        g.first = first
        g.hideActor = clean
        g.wardrobe.wearSet(suit)
        g.pack.select(slot - 1)
        g.clock.set(midnight + time * 1000, Date.now())
        const yaw = g.yaw,
          pitch = g.pitch
        const begin = performance.now()
        let n = 0,
          elapsed = 0
        const info = { title, start: cuts.length ? Math.round(begin - start) : 0, frames: 0 }
        cuts.push(info)
        do {
          const progress = smooth(bound((elapsed / duration - move[0]) / (move[1] - move[0])))
          g.yaw = yaw + pan * progress
          g.pitch = pitch + tilt * progress
          while (n < events.length && events[n][0] <= elapsed) {
            const [, code, state] = events[n++]
            if (state == null) press(code)
            else key(code, state)
          }
          await frame()
          info.frames++
          elapsed = (performance.now() - begin) / 1000
        } while (elapsed < duration)
        key('KeyW', false)
        info.where = g.location
        info.y = g.pos.y
        info.effects = g.toys.active.map((q) => q.id)
      }
      await shot('初雪花园 · 走过花拱门', '花拱门', 4.1, {
        tilt: 0.202,
        move: [0.2, 0.96],
        events: [
          [0.43, 'KeyW', true],
          [1.05, 'Space'],
          [2.66, 'KeyW', false],
        ],
      })
      await shot('雪人换围巾', ['garden', -3.912, 7.623, 0.989, -0.169], 2.47, {
        first: true,
        suit: 'spring',
        time: -42400,
        slot: 8,
        events: [
          [0.67, 'KeyQ'],
          [1.63, 'KeyQ'],
        ],
      })
      const hits = g.motion.state.count('snow1')
      await shot('小屋和粉狐狸', ['garden', -1.215, house - 3.114, 0.001, -0.389], 2.95, {
        first: true,
        suit: 'ember',
        tilt: -0.197,
        move: [0.03, 0.55],
        events: [[1.04, 'KeyE']],
      })
      const pet = g.pet
      await shot('沿红毯上楼', ['garden', 6.088, house - 1.107, 0, 0.042], 3.95, {
        first: true,
        clean: true,
        tilt: -0.239,
        pan: 2.24,
        move: [0.545, 0.87],
        events: [
          [0.19, 'KeyW', true],
          [2.89, 'KeyW', false],
        ],
      })
      await shot('二楼回廊', '二楼回廊', 2.73, { first: true, clean: true, pan: 0.374, tilt: 0.085 })
      await shot('三楼星空灯', ['garden', -2.057, house - 5.862, Math.PI / 2, 0.022, third], 3.21, {
        first: true,
        clean: true,
        tilt: 0.898,
        move: [0.26, 0.85],
        events: [[0.286, 'KeyE']],
      })
      const projector = g.motion.state.count('projector')
      await shot('北窗边的雪兔八音盒', ['garden', -6.03, house - 10.04, 0, -0.312, third], 3.12, {
        first: true,
        clean: true,
        tilt: 0.072,
        events: [[0.25, 'KeyE']],
      })
      const music = g.motion.state.count('musicbox')
      await shot('迎新小镇', ['town', 0, 12, 0, -0.062], 3.5, {
        suit: 'spring',
        tilt: 0.207,
        events: [
          [0.1, 'KeyW', true],
          [2.02, 'KeyW', false],
        ],
      })
      await shot('邮局前的热可可', ['town', -6.187, -5.422, 0.86, -0.181], 2.85, {
        first: true,
        clean: true,
        tilt: 0.099,
        move: [0.36, 0.96],
        events: [
          [0.28, 'KeyE'],
          [1.12, 'KeyS', true],
          [1.468, 'KeyS', false],
        ],
      })
      const cocoa = g.motion.state.count('cocoa')
      await shot(
        '雪夜踏星 · 越过礼盒',
        [
          'town',
          startPad.x,
          startPad.z,
          Math.atan2(startPad.x - second.x, startPad.z - second.z),
          -0.301,
          startPad.y,
        ],
        3.61,
        {
          first: true,
          pan: 0.685,
          tilt: -0.05,
          move: [0.53, 0.85],
          events: [
            [0.514, 'KeyW', true],
            [0.638, 'Space'],
            [1.276, 'KeyW', false],
          ],
        }
      )
      const jump = g.trail.current
      await shot('敲响新年钟', '敲钟', 2.95, {
        first: true,
        clean: true,
        tilt: 0.114,
        events: [[0.58, 'KeyE']],
      })
      const bell = g.motion.state.count('bell')
      await shot('屋顶上的暮色', '观景台', 3.34, {
        first: true,
        clean: true,
        pan: -0.225,
        tilt: 0.1,
        time: -21800,
      })
      await shot('古树下的约定', ['courage', 0.26, 10.16, 0.371, -0.046], 3.27, {
        suit: 'forest',
        time: -22700,
        pan: 0.236,
        tilt: 0.284,
      })
      const at = marks.find((m) => m[0] === '借景寻星 · 朝霞').slice(1)
      at[3] -= 0.245
      await shot('借景寻星 · 朝霞开花', at, 4.371, {
        first: true,
        pan: 0.245,
        move: [0.112, 0.436],
        events: [[0.146, 'KeyP']],
      })
      const focus = g.motion.state.count('lightDawn')
      const pitch = Math.atan2(hoop.y - g.body.eye, Math.hypot(spot.x - hoop.x, spot.z - hoop.z))
      await shot(
        '飞雪穿环',
        [
          'garden',
          spot.x + 1.12,
          spot.z,
          Math.atan2(spot.x + 1.12 - hoop.x, spot.z - hoop.z) - 0.386,
          pitch + 0.14,
        ],
        3.379,
        {
          first: true,
          slot: 8,
          pan: 0.386,
          tilt: -0.14,
          move: [0.1, 0.414],
          events: [[1.654, 'KeyQ']],
        }
      )
      const ring = g.motion.state.count(hoop.id)
      await shot('寻星镜 · 抬头看', ['hill', -4.09, -4.28, 0.57, -0.08], 4.11, {
        first: true,
        clean: true,
        tilt: 0.811,
        move: [0.21, 0.61],
        events: [
          [0.47, 'KeyE'],
          [0.83, 'KeyS', true],
          [1.354, 'KeyS', false],
        ],
      })
      const whale = g.motion.state.count('telescope')
      await shot('月铃坡', ['hill', 0, 9.923, 0, -0.107], 3.16, {
        suit: 'bunny',
        time: -4547,
        slot: 9,
        events: [
          [0.2, 'KeyW', true],
          [2.23, 'KeyW', false],
          [2.65, 'KeyQ'],
        ],
      })
      const camp = [g.worldX, g.worldZ]
      await shot('月光铃 · 风里的营地', null, 5.935, {
        suit: 'bunny',
        time: -4544,
        pan: -0.327,
        tilt: 0.171,
        move: [0.05, 0.89],
        events: [
          [1.38, 'KeyW', true],
          [5.28, 'KeyW', false],
        ],
      })
      await shot('金穗喷泉', ['garden', 0, 11.09, 0, -0.225], 3.14, {
        first: true,
        suit: 'spring',
        slot: 4,
        tilt: 0.126,
        events: [[0.262, 'KeyQ']],
      })
      await shot('亲手点燃樱心礼花', ['garden', 0, 10, 0, -0.15], 4.266, {
        suit: 'nova',
        slot: 2,
        tilt: 1.21,
        move: [0.184, 0.539],
        events: [[0.268, 'KeyQ']],
      })
      g.pack.equip('rosette')
      await shot('双喜盘炮', ['garden', 0, 11.09, 0, -0.418], 2.95, {
        first: true,
        clean: true,
        slot: g.pack.selected + 1,
        events: [[0.32, 'KeyQ']],
      })
      g.pack.equip('wheel')
      await shot('流光风车', ['garden', 0, 11.09, 0, -0.304], 3.53, {
        first: true,
        clean: true,
        slot: g.pack.selected + 1,
        tilt: 0.18,
        events: [[0.13, 'KeyQ']],
      })
      for (const [title, item, pitch, duration] of [
        ['锦鲤花轮', 'pinwheel', -0.131, 3.42],
        ['彗尾礼炮', 'meteor', 0.689, 2.82],
        ['你好 2027', 'digits', -0.176, 4.25],
      ]) {
        g.pack.equip(item)
        await shot(title, ['garden', 0, 11.09, 0, pitch], duration, {
          first: true,
          clean: item === 'pinwheel',
          slot: g.pack.selected + 1,
          tilt: item === 'digits' ? 1.414 : 0,
          move: [0.165, 0.51],
          events: [[0.24, 'KeyQ']],
        })
      }
      g.pack.equip('camera')
      await shot('花拱门下留影', '花拱门', 3.9, {
        suit: 'spring',
        first: true,
        slot: g.pack.selected + 1,
        time: -20620,
        events: [
          [1.2, 'KeyT'],
          [2.96, 'KeyQ'],
        ],
      })
      const selfie = g.selfie
      g.selfie = false
      await shot('三脚架 · 定时合影', ['garden', 0, 11.09, 0, -0.035], 4.43, {
        suit: 'spring',
        slot: g.pack.selected + 1,
        events: [
          [0.24, 'KeyU'],
          [0.41, 'KeyN'],
          [0.698, 'KeyP'],
          [1.19, 'KeyA', true],
          [1.387, 'KeyA', false],
          [3.435, 'Space'],
        ],
      })
      const tripod = g.tripod.placed && !g.tripod.locked && !document.querySelector('#last-shot').hidden
      g.pack.swap(g.pack.selected, g.pack.slots.indexOf(null, 10))
      await shot('零点 · 新年快乐', '大屏观赏位', 10.57, {
        suit: 'berry',
        time: -3.34,
        tilt: 0.186,
        move: [0.42, 0.97],
      })
      recorder.stop()
      const end = Math.round(performance.now() - start)
      await stopped
      stream.getTracks().forEach((t) => t.stop())
      audio.synth.main.disconnect(mixer)
      const a = document.createElement('a')
      a.download = 'take.webm'
      a.href = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }))
      a.click()
      return {
        end,
        cuts,
        hits,
        bell,
        camp,
        pre,
        pet,
        selfie,
        music,
        cocoa,
        whale,
        tripod,
        ring,
        jump,
        focus,
        projector,
      }
    },
    {
      marks,
      midnight: MIDNIGHT,
      house: HOUSE_Z,
      third: FLOOR + THIRD,
      hoop: hoops[0],
      spot: rangeSpot,
      startPad: parcels[0],
      second: parcels[1],
    }
  )
  await (await download).saveAs(folder + 'take.webm')
  await writeFile(folder + 'chapters.json', JSON.stringify(log, null, 2))
  console.table(log.cuts)
  console.log(log.end, log.camp, log.hits, log.bell)
  assert.deepEqual(errors, [])
  assert.deepEqual(log.camp, [8, 12.5])
  assert.ok(log.hits === 2 && log.bell === 1 && log.pet > 0)
  for (const id of ['fountain', 'sakura', 'wheel', 'pinwheel', 'digits'])
    assert.ok(
      log.cuts.some((s) => s.effects.includes(id)),
      id
    )
  assert.deepEqual([log.projector, log.ring, log.focus, log.jump], [1, 1, 1, 2])
  assert.equal(log.music, 1)
  assert.equal(log.cocoa, 1)
  assert.equal(log.whale, 1)
  assert.ok(log.tripod)
  assert.ok(log.selfie)
  assert.ok(log.cuts[3].y > 5.7)
} finally {
  await browser?.close()
  await server.close()
}

// Keep the web build small. The archival MP4 is an independent deliverable,
// with an embedded chapter for each featured stop, separate from game packs.
const take = folder + 'take.webm'
const probe = (name) =>
  JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-of',
        'json',
        '-show_entries',
        'format=duration:stream=codec_name,width,height,channels:chapter=start,end',
        name,
      ],
      { encoding: 'utf8' }
    )
  )
const fps = 30
const duration = log.end / 1000
const chapters = log.cuts.map(({ title, start }, i) =>
  [
    '[CHAPTER]',
    'TIMEBASE=1/1000',
    'START=' + start,
    'END=' + (log.cuts[i + 1]?.start ?? log.end),
    'title=' + title,
  ].join('\n')
)
const meta = folder + 'tour.ffmeta'
await writeFile(meta, [';FFMETADATA1', 'title=芙芙的跨年夜 · 雪镇漫游', ...chapters].join('\n') + '\n')
const samples = execFileSync(
  'ffmpeg',
  ['-nostdin', '-v', 'error', '-i', take, '-vn', '-ac', '2', '-ar', '48000', '-f', 'f32le', 'pipe:1'],
  { maxBuffer: 64 * 1024 * 1024 }
)
const wave = new Float32Array(samples.buffer, samples.byteOffset, samples.length / 4)
let peak = 0,
  energy = 0
for (const x of wave) {
  peak = Math.max(peak, Math.abs(x))
  energy += x * x
}
assert.ok(peak > 0.02 && peak < 0.99 && energy > 50)
const gain = Math.min(0.72 / peak, 5)
execFileSync(
  'ffmpeg',
  [
    '-nostdin',
    '-y',
    '-v',
    'error',
    '-i',
    take,
    '-i',
    meta,
    '-map',
    '0:v',
    '-map',
    '0:a',
    '-map_metadata',
    '1',
    '-map_chapters',
    '1',
    '-vf',
    `trim=start=${log.pre},setpts=PTS-STARTPTS,fps=${fps},fade=in:d=0.43,fade=out:st=${duration - 1.15}:d=1.03`,
    '-af',
    `aresample=48000:async=1:first_pts=0,atrim=start=${log.pre},asetpts=PTS-STARTPTS,volume=${gain},afade=in:d=0.36,afade=out:st=${duration - 1.674}:d=1.525`,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-threads',
    '6',
    '-crf',
    '17',
    '-preset',
    'medium',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    '-shortest',
    file,
  ],
  { stdio: 'inherit' }
)
const info = probe(file)
const v = info.streams.find((s) => s.codec_name === 'h264')
assert.ok(v?.width === 1600 && v.height === 900)
assert.ok(info.streams.find((s) => s.codec_name === 'aac' && s.channels === 2))
assert.equal(info.chapters.length, log.cuts.length)
assert.ok(Math.abs(Number(info.format.duration) - duration) < 0.25)
console.log('实机漫游', file, info.format.duration, '秒', info.chapters.length, '章', peak.toFixed(2))
