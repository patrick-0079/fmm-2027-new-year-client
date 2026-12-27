import { byId } from './input.ts'
import { keycap } from './keyboard.ts'
import {
  TILE,
  patterns,
  hexColor,
  swatches,
  surfaces,
  type Fabric,
  type Pattern,
  type Surface,
} from './fabrics.ts'
import {
  changeGarment,
  garmentNames,
  isSuit,
  isTrouser,
  optional,
  partLabels,
  suits,
  type Appearance,
  type Suit,
} from './wardrobe.ts'
import { editorPixels, fabricFor } from './textiles.ts'

type Ink = 'base' | 'thread' | 'brush'
const inkLabels = { base: '底色', thread: '纹色', brush: '画笔色' }
const tools = { pen: '画笔', eraser: '橡皮', pick: '吸色' } as const
type Tool = keyof typeof tools
type Snapshot = { part: Surface; look: Appearance }

export function textileStudio(
  read: () => Appearance,
  change: (look: Appearance) => void,
  owns: (id: Suit | 'none', part: Surface) => boolean
) {
  let part: Surface = 'top',
    tool: Tool = 'pen',
    ink: Ink = 'base',
    brush = 0xffdb75
  let cursor = 7 * TILE + 7
  const undo: Snapshot[] = [],
    redo: Snapshot[] = []
  const root = byId('closet-studio')
  root.innerHTML = `
    <div class="design-header">
      <div id="fabric-parts">${surfaces.map((id) => '<button data-surface="' + id + '">' + partLabels[id] + '</button>').join('')}</div>
      <label>款式<select id="fabric-style"></select></label>
    </div>
    <div class="studio-grid">
      <div class="drawing">
        <canvas id="fabric-grid" width="384" height="384" tabindex="0" role="application" aria-label="16 乘 16 织纹画板，方向键移动，空格落笔，E 橡皮，Q 吸色"></canvas>
        <div class="tile-legend"><span id="surface-name"></span><output id="cell-position"></output></div>
        <div id="drawing-tools" class="studio-tools">
          <button data-tool="pen">画笔</button><button data-tool="eraser">橡皮</button><button data-tool="pick">吸色</button>
        </div>
      </div>
      <div class="dye-desk">
        <label class="weave">花纹<select id="fabric-pattern">${Object.entries(patterns)
          .map(([key, name]) => '<option value="' + key + '">' + name + '</option>')
          .join('')}</select></label>
        <div id="inks">${Object.entries(inkLabels)
          .map(([id, name]) => '<button data-ink="' + id + '"><i></i>' + name + '</button>')
          .join('')}</div>
        <div id="swatches" role="group" aria-label="常用色">${swatches.map((rgb) => '<button style="--dye:' + hexColor(rgb) + '" data-rgb="' + rgb + '" aria-label="' + hexColor(rgb) + '"></button>').join('')}</div>
        <label class="picker"><span id="color-label">自选色</span><input id="fabric-color" type="color" aria-label="自选颜色"><output id="color-value"></output></label>
        <div class="studio-tools"><button id="undo-paint">撤销</button><button id="redo-paint">重做</button></div>
        <div class="studio-tools"><button id="clear-paint">清除笔迹</button><button id="reset-fabric">恢复原版</button></div>
      </div>
    </div>
    <p id="fabric-note"></p>`
  const canvas = byId<HTMLCanvasElement>('fabric-grid')
  const ctx = canvas.getContext('2d')!
  const style = byId<HTMLSelectElement>('fabric-style')
  const pattern = byId<HTMLSelectElement>('fabric-pattern')
  const color = byId<HTMLInputElement>('fabric-color')
  const chips = [...root.querySelectorAll<HTMLButtonElement>('[data-rgb]')]
  const options = root.querySelectorAll<HTMLButtonElement>('[data-ink]')
  const surfaceButtons = root.querySelectorAll<HTMLButtonElement>('[data-surface]')
  const toolButtons = root.querySelectorAll<HTMLButtonElement>('[data-tool]')
  const check = (b: HTMLElement, on: boolean) => b.setAttribute('aria-pressed', String(on))
  let image: number[] = []
  let lastPart: Surface | undefined
  let available = ''
  let pointer = -1,
    previous = -1
  const cloth = () => fabricFor(read(), part)
  const currentInk = (key: Ink) => (key === 'brush' ? brush : cloth()[key])
  const snapshot = (): Snapshot => ({ part, look: read() })
  function remember() {
    undo.push(snapshot())
    if (undo.length > 48) undo.shift()
    redo.length = 0
  }
  function history(back: boolean) {
    const next = (back ? undo : redo).pop()
    if (!next) return
    ;(back ? redo : undo).push(snapshot())
    part = next.part
    change(next.look)
  }
  function setFabric(fabric: Fabric | undefined, record = true) {
    if (record) remember()
    const current = read()
    const designs = { ...current.designs }
    if (fabric) designs[part] = fabric
    else delete designs[part]
    change({ ...current, designs })
  }
  function setColor(rgb: number, record = true) {
    if (ink === 'brush') {
      brush = rgb
      tool = 'pen'
      refresh()
    } else if (rgb !== currentInk(ink)) setFabric({ ...cloth(), [ink]: rgb }, record)
  }
  function colors() {
    for (const b of options) {
      const key = b.dataset.ink as Ink
      check(b, ink === key)
      b.querySelector('i')!.style.backgroundColor = hexColor(currentInk(key))
    }
    const rgb = currentInk(ink)
    for (const b of chips) check(b, Number(b.dataset.rgb) === rgb)
    const value = hexColor(rgb)
    if (color.value !== value) color.value = value
    byId('color-label').textContent = '自选' + inkLabels[ink]
    byId('color-value').textContent = value.toUpperCase()
  }
  function grid() {
    const pitch = canvas.width / TILE
    for (let i = 0; i < image.length; i++) {
      const x = (i % TILE) * pitch,
        y = (i >> 4) * pitch
      ctx.fillStyle = hexColor(image[i])
      ctx.fillRect(x, y, pitch, pitch)
      ctx.strokeStyle = 'rgba(8,16,49,.22)'
      ctx.lineWidth = 1
      ctx.strokeRect(x + 0.5, y + 0.5, pitch, pitch)
    }
    const x = cursor % TILE,
      y = cursor >> 4
    if (document.activeElement === canvas || canvas.matches(':hover')) {
      ctx.strokeStyle = '#10152d'
      ctx.lineWidth = 5
      ctx.strokeRect(x * pitch + 2, y * pitch + 2, pitch - 4, pitch - 4)
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.strokeRect(x * pitch + 2, y * pitch + 2, pitch - 4, pitch - 4)
    }
    byId('cell-position').textContent = x + 1 + ' × ' + (y + 1)
  }
  function refresh() {
    const look = read()
    for (const b of surfaceButtons) {
      const id = b.dataset.surface as Surface
      b.hidden = !suits.some((suit) => owns(suit, id) && (id !== 'back' || suit !== 'berry'))
      if (b.hidden && part === id) part = 'top'
    }
    for (const b of surfaceButtons) check(b, part === b.dataset.surface)
    for (const b of toolButtons) check(b, tool === b.dataset.tool)
    const keys = suits.filter((id) => owns(id, part) && (part !== 'back' || id !== 'berry'))
    const blank = optional(part) && owns('none', part)
    const key = String(blank) + keys.join()
    if (lastPart !== part || available !== key) {
      lastPart = part
      available = key
      style.replaceChildren()
      if (blank) style.add(new Option(part === 'shoes' ? '不穿鞋' : '不佩戴', 'none'))
      for (const id of keys) style.add(new Option(garmentNames[id][part], id))
    }
    const garment = look[part]
    style.value = garment
    const blocked = garment === 'none'
    const plain = cloth().pattern === 'solid'
    if (plain && ink === 'thread') ink = 'base'
    for (const b of root.querySelectorAll<HTMLButtonElement | HTMLSelectElement | HTMLInputElement>(
      '.studio-grid :is(button,select,input):not([id$="-paint"],#reset-fabric)'
    ))
      b.disabled = blocked || (plain && b.dataset.ink === 'thread')
    canvas.tabIndex = blocked ? -1 : 0
    canvas.setAttribute('aria-disabled', String(blocked))
    byId('fabric-note').textContent = blocked
      ? '请先选择' + partLabels[part] + '款式，再绘制图案。'
      : document.body.classList.contains('touch')
        ? '拖动手指连续绘制。点「吸色」后轻触画板可取色，橡皮只擦除笔迹。'
        : '16 × 16 像素纹理平铺到衣料。按 E 切换橡皮，Shift 点击吸色。'
    byId('surface-name').textContent = {
      top: '衣身',
      bottom: isTrouser(look.bottom) ? '裤腿' : '裙摆',
      shoes: '鞋面',
      head: '帽饰',
      back: '背饰',
    }[part]
    pattern.value = cloth().pattern
    colors()
    function disable(id: string, disabled: boolean) {
      const button = byId(id)
      // Keep keyboard shortcuts in the studio when clicking consumes the last action.
      if (disabled && document.activeElement === button) {
        const next = blocked ? style : canvas
        next.focus({ preventScroll: true })
      }
      button.toggleAttribute('disabled', disabled)
    }
    disable('undo-paint', !undo.length)
    disable('redo-paint', !redo.length)
    disable('clear-paint', blocked || !Object.keys(cloth().pixels).length)
    disable('reset-fabric', blocked || !look.designs[part])
    image = editorPixels(look, part)
    grid()
  }

  function useTool(next: Tool) {
    tool = next
    if (tool === 'pen') ink = 'brush'
    refresh()
  }
  toolButtons.forEach((b, i) => {
    keycap(b, ['KeyB', 'KeyE', 'KeyQ'][i])
    b.onclick = () => useTool(b.dataset.tool as Tool)
  })
  surfaceButtons.forEach(
    (b) =>
      (b.onclick = () => {
        part = b.dataset.surface as Surface
        change(read())
      })
  )
  style.onchange = () => {
    if (!isSuit(style.value) && style.value !== 'none') return
    remember()
    change(changeGarment(read(), part, style.value, true))
  }
  pattern.onchange = () => setFabric({ ...cloth(), pattern: pattern.value as Pattern })
  options.forEach(
    (b) =>
      (b.onclick = () => {
        ink = b.dataset.ink as Ink
        if (ink === 'brush') tool = 'pen'
        refresh()
      })
  )
  chips.forEach((b, i) => {
    b.tabIndex = i === 0 ? 0 : -1
    b.onclick = () => setColor(Number(b.dataset.rgb))
    b.onkeydown = (e) => {
      const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6 } as Record<string, number>)[
        e.key
      ]
      if (!step) return
      e.preventDefault()
      b.tabIndex = -1
      const next = chips[(i + step + chips.length) % chips.length]
      next.tabIndex = 0
      next.focus()
    }
  })
  let picking = false
  color.oninput = () => {
    setColor(parseInt(color.value.slice(1), 16), !picking)
    picking = true
  }
  color.onchange = () => {
    picking = false
  }
  byId('clear-paint').onclick = () => setFabric({ ...cloth(), pixels: {} })
  byId('reset-fabric').onclick = () => setFabric(undefined)
  byId('undo-paint').onclick = () => history(true)
  byId('redo-paint').onclick = () => history(false)
  keycap(byId('undo-paint'), 'KeyZ')
  keycap(byId('redo-paint'), 'Shift+Z')
  let strokeChanged = false
  function draw(from: number, to: number, erase = false, continued = false) {
    if (!continued) strokeChanged = false
    let changed = false
    if (read()[part] === 'none') return
    const x = from % TILE,
      y = from >> 4,
      dx = (to % TILE) - x,
      dy = (to >> 4) - y
    const count = Math.max(1, Math.abs(dx), Math.abs(dy))
    const f = cloth(),
      pixels = { ...f.pixels }
    for (let j = 0; j <= count; j++) {
      const index = Math.round(x + (dx * j) / count) + TILE * Math.round(y + (dy * j) / count)
      if (erase || tool === 'eraser') {
        if (pixels[index] === undefined) continue
        delete pixels[index]
      } else {
        if (pixels[index] === brush) continue
        pixels[index] = brush
      }
      changed = true
    }
    // A stroke can start on an empty cell. Record it only on the first change.
    if (!changed) return grid()
    if (!strokeChanged) remember()
    strokeChanged = true
    setFabric({ ...f, pixels }, false)
  }
  function pick() {
    brush = image[cursor]
    useTool('pen')
  }
  function index(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    const cell = (v: number) => Math.max(0, Math.min(TILE - 1, Math.floor(v * TILE)))
    return cell((e.clientX - r.left) / r.width) + TILE * cell((e.clientY - r.top) / r.height)
  }
  canvas.onpointerdown = (e) => {
    if (pointer >= 0 || !e.isPrimary || read()[part] === 'none') return
    e.preventDefault()
    canvas.focus({ preventScroll: true })
    cursor = index(e)
    if (tool === 'pick' || e.shiftKey) return pick()
    pointer = e.pointerId
    canvas.setPointerCapture(pointer)
    previous = cursor
    if (tool === 'pen') ink = 'brush'
    draw(cursor, cursor, e.button === 2)
  }
  canvas.onpointermove = (e) => {
    if (!e.isPrimary) return
    const i = index(e)
    if (cursor === i) return
    cursor = i
    if (pointer === e.pointerId) {
      draw(previous, cursor, (e.buttons & 2) !== 0, true)
      previous = cursor
    } else grid()
  }
  canvas.onlostpointercapture = canvas.onpointercancel = () => {
    pointer = -1
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onfocus = canvas.onblur = canvas.onpointerleave = grid
  function key(code: string, e: KeyboardEvent) {
    if (code === 'KeyZ') {
      if (!e.repeat) history(!e.shiftKey)
      return true
    }
    if (read()[part] === 'none') return false
    if (code === 'KeyE' || code === 'KeyB' || code === 'KeyQ') {
      if (!e.repeat) useTool(code === 'KeyE' ? 'eraser' : code === 'KeyQ' ? 'pick' : 'pen')
      return true
    }
    if (e.target !== canvas) return false
    const dir = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -TILE, ArrowDown: TILE } as Record<string, number>)[
      code
    ]
    if (dir) {
      const old = cursor
      // Do not draw a line across a whole row when reaching a canvas edge.
      const limit = (v: number) => Math.max(0, Math.min(TILE - 1, v))
      cursor = limit((cursor % TILE) + (dir % TILE)) + TILE * limit((cursor >> 4) + Math.trunc(dir / TILE))
      if (cursor === old) return true
      if (e.shiftKey) {
        if (tool === 'pick') useTool('pen')
        draw(old, cursor, false, e.repeat)
      } else grid()
      return true
    }
    if (code === 'Space' || code === 'Backspace' || code === 'Delete') {
      if (tool === 'pick') pick()
      else {
        if (tool === 'pen') ink = 'brush'
        draw(cursor, cursor, code !== 'Space', e.repeat)
      }
      return true
    }
    return false
  }
  return {
    refresh,
    key,
    get part() {
      return part
    },
    reset(next: Surface = 'top') {
      undo.length = redo.length = 0
      pointer = -1
      part = next
      ink = 'base'
      tool = 'pen'
    },
  }
}
