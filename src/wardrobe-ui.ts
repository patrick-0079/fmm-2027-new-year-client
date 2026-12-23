import type { Game } from './game.ts'
import type { Portrait, Detail } from './fitting.ts'
import { byId } from './input.ts'
import { physicalKey } from './keyboard.ts'
import {
  avatarModels,
  modelIds,
  adjustments,
  adjustmentKeys,
  preset,
  bodyFor,
  sameForm,
  type Form,
} from './avatar-models.ts'
import { ensemble, outfits, suits, sameAppearance, type Appearance } from './wardrobe.ts'
import { choice, makeRack, makeBeauty, pressed } from './wardrobe-parts.ts'
import { modelIcon, lockIcon } from './wardrobe-icons.ts'
import { sameState, savedSlots } from './closet.ts'
import { textileStudio } from './studio.ts'

const pages = ['sets', 'beauty', 'styles', 'extras', 'shape', 'studio'] as const
type Page = (typeof pages)[number]
const descriptions = {
  sets: [
    ['方向键', '试穿'],
    ['空格', '选择'],
  ],
  beauty: [
    ['↑ ↓', '部位'],
    ['← →', '切换'],
  ],
  styles: [
    ['↑ ↓', '部位'],
    ['← →', '款式'],
  ],
  extras: [
    ['↑ ↓', '部位'],
    ['← →', '款式'],
  ],
  shape: [
    ['↑ ↓', '参数'],
    ['← →', '调节'],
  ],
  studio: [
    ['方向键', '移笔'],
    ['空格', '落笔'],
    ['Shift + 方向', '连画'],
  ],
}

export function wardrobeUI(
  game: Game,
  portrait: Portrait,
  done: (changed: boolean, pending: boolean) => void
) {
  const page = byId('wardrobe')
  const closet = game.wardrobe
  const save = byId<HTMLButtonElement>('save-look')
  const feedback = byId('fitting-feedback')
  const zoom = byId<HTMLButtonElement>('zoom-look')
  const controls = byId('closet-options')
  const tabs = [...byId('closet-tabs').querySelectorAll('button')]
  const keep = byId<HTMLInputElement>('keep-hair')
  const sets = byId('ensemble-list'),
    favorites = byId('favorites-list')
  const modelList = byId('model-list')
  let state = closet.state,
    active: Page = 'sets',
    enlarged = false,
    savedView = false
  const dirty = () => !sameState(state, closet.state)
  const read = () => state.look
  function change(look: Appearance) {
    if (!closet.permits(look)) return warn('当前角色未获此装扮')
    state = { ...state, look }
    draw()
  }
  function reshape(form: Form) {
    if (closet.fixed) return
    state = { ...state, form }
    draw()
  }
  const actions = {
    read,
    change,
    earned: closet.earned,
    allows: closet.allows.bind(closet),
    canEarn: closet.canEarn.bind(closet),
  }
  const beauty = makeBeauty(actions)
  const styles = makeRack(false, actions),
    extras = makeRack(true, actions)
  const studio = textileStudio(
    read,
    change,
    (id, part) => (id === 'none' || closet.has(id)) && closet.allows(part, id)
  )

  const cards = suits.map((id) => {
    const entry = choice(
      sets,
      'set',
      id,
      outfits[id].name,
      '<canvas aria-hidden="true"></canvas><span>' + outfits[id].name + '</span>',
      () => change(closet.outfit(id, read(), keep.checked))
    )
    entry.title = outfits[id].detail
    return entry
  })
  const slots = Array.from({ length: savedSlots }, (_, i) => {
    const wrap = document.createElement('div')
    const b = choice(
      wrap,
      'favorite',
      String(i),
      '试穿收藏 ' + (i + 1),
      '<canvas></canvas><span></span>',
      () => {
        const favorite = state.favorites[i]
        if (favorite) change(favorite)
      }
    )
    const store = document.createElement('button')
    store.onclick = () => {
      const next = [...state.favorites]
      next[i] = read()
      state = { ...state, favorites: next }
      draw()
      byId('set-note').textContent = '已暂存到收藏 ' + (i + 1) + '。点击「保存搭配」生效，取消可还原。'
    }
    wrap.append(store)
    favorites.append(wrap)
    return { b, store }
  })
  function saved(on: boolean, initial = false) {
    savedView = on
    sets.hidden = savedView
    favorites.hidden = !savedView
    keep.parentElement!.hidden = savedView
    byId('favorite-mode').setAttribute('aria-pressed', String(on))
    byId('preset-mode').setAttribute('aria-pressed', String(!on))
    if (!initial) draw()
  }
  byId('favorite-mode').onclick = () => saved(true)
  byId('preset-mode').onclick = () => saved(false)
  keep.onchange = () => showSets()

  // Static catalogue thumbnails use the actual fitted meshes. Render once, in
  // small batches after the modal is visible, without delaying the main preview.
  let request = 0
  const portraits = new WeakMap<HTMLCanvasElement, Appearance>()
  const examples = suits.map((id) => ensemble(id))
  const shown = examples.slice()
  let columns = 4
  function previews() {
    request = 0
    if (active !== 'sets' || !page.getClientRects().length) return
    let count = 0
    const buttons = savedView ? slots.map(({ b }) => b) : cards
    for (const [i, b] of buttons.entries()) {
      if (b.disabled) continue
      const look = savedView ? state.favorites[i] : shown[i]
      const c = b.querySelector('canvas')!
      if (!look || portraits.get(c) === look) continue
      if (count++ === 3) {
        request = requestAnimationFrame(previews)
        return
      }
      portrait().thumbnail(c, look)
      portraits.set(c, look)
    }
  }
  function showSets() {
    const note = byId('set-note')
    if (savedView) {
      note.textContent = '收藏保存整套外观和自绘纹理，试穿时保留当前体型。'
      slots.forEach(({ b, store }, i) => {
        const item = state.favorites[i]
        b.disabled = !item
        b.tabIndex = item ? 0 : -1
        b.querySelector('canvas')!.hidden = !item
        b.querySelector('span')!.textContent = item ? closet.name(item) : '空位 ' + (i + 1)
        store.textContent = item ? '覆盖收藏 ' + (i + 1) : '存入收藏 ' + (i + 1)
      })
    } else {
      const match = closet.match(read())
      cards.forEach((b, i) => {
        const id = suits[i]
        const special = closet.special(id)
        const look = closet.restricted || keep.checked ? closet.outfit(id, read(), keep.checked) : examples[i]
        const locked = !closet.has(id) || !closet.permits(look)
        const obtainable =
          id === 'tide' && closet.canEarn(id) && closet.allows('top', id) && closet.allows('bottom', id)
        b.hidden = locked && !obtainable
        if (!sameAppearance(shown[i], look)) shown[i] = look
        const label = special?.name ?? outfits[id].name
        b.querySelector('span')!.textContent = label
        b.title = locked
          ? obtainable
            ? '在花海中听水母合唱后解锁'
            : ''
          : (special?.name ?? outfits[id].detail)
        b.setAttribute('aria-label', label + (locked ? ' · ' + b.title : ''))
        if (locked !== b.disabled) {
          b.disabled = locked
          b.querySelector('canvas')!.hidden = locked
          if (locked) b.insertAdjacentHTML('afterbegin', '<i>' + lockIcon + '</i>')
          else b.querySelector('i')?.remove()
        }
        pressed(b, id === match && !locked)
      })
      const count = cards.filter((b) => !b.hidden).length
      columns = count > 6 ? 4 : count > 2 ? 3 : Math.max(count, 1)
      sets.style.setProperty('--columns', String(columns))
      sets.style.setProperty('--rows', String(Math.ceil(count / columns) || 1))
      sets.classList.toggle('few', count <= 2)
      const firstAvailable = cards.find((b) => !b.disabled)
      if (firstAvailable && !cards.some((b) => b.tabIndex === 0 && !b.disabled)) firstAvailable.tabIndex = 0
      note.textContent = match
        ? closet.special(match)
          ? '专属套装 · ' + closet.name(read())
          : outfits[match].detail
        : '当前为自由搭配，试穿套装会替换各件衣物和自绘纹理。'
    }
    if (!request) request = requestAnimationFrame(previews)
  }
  const models = modelIds.map((id) => {
    const { name, silhouette } = avatarModels[id]
    return choice(
      modelList,
      'model',
      id,
      name + ' · ' + silhouette,
      '<i>' +
        modelIcon(id) +
        '</i><span><strong>' +
        name +
        '</strong><small>' +
        silhouette +
        '</small></span>',
      () => reshape(preset(id))
    )
  })
  const sliders = adjustmentKeys.map((key) => {
    const [name, min, max] = adjustments[key]
    const label = document.createElement('label')
    label.innerHTML =
      name +
      '<input type="range" min="' +
      min +
      '" max="' +
      max +
      '" step="1" aria-label="' +
      name +
      '" id="shape-' +
      key +
      '"><output for="shape-' +
      key +
      '"></output>'
    const slider = label.querySelector('input')!
    slider.oninput = () => reshape({ ...state.form, [key]: slider.valueAsNumber })
    byId('model-sliders').append(label)
    return { key, slider, value: label.querySelector('output')! }
  })
  byId('reset-form').onclick = () => reshape(preset(state.form.model))
  function showShape() {
    models.forEach((b, i) => {
      pressed(b, state.form.model === modelIds[i])
      b.disabled = closet.fixed
    })
    byId<HTMLButtonElement>('reset-form').disabled = closet.fixed
    sliders.forEach(({ key, slider, value }) => {
      slider.disabled = closet.fixed
      slider.value = String(state.form[key])
      value.value = slider.value + '%'
    })
  }
  function targetDetail(): Detail {
    if (active === 'studio') return studio.part
    if (active === 'styles')
      return styles.part === 'socks' ? 'shoes' : styles.part === 'belt' ? 'bottom' : (styles.part as Detail)
    if (active === 'extras') {
      if (extras.part === 'back' || extras.part === 'head') return extras.part
      if (extras.part === 'neck' || extras.part === 'charm') return 'top'
    }
    return active === 'sets' || active === 'shape' ? 'top' : 'face'
  }
  let checked: Form | undefined,
    blocked = '',
    nextCheck = 0
  let body = closet.body
  function warn(message: string) {
    feedback.textContent = message
    feedback.hidden = !message
  }
  // A burning firework can finish or the player may land while fitting a body.
  // Refresh the warning without rebuilding thumbnails or redrawing the doll.
  function check(now: number) {
    if (now < nextCheck || (!closet.wearProblem && sameForm(state.form, closet.state.form))) return
    nextCheck = now + 250
    const reason = game.modelProblem(state.form, body) || closet.warning(state)
    if (reason === blocked) return
    blocked = reason
    warn(reason)
    save.disabled = !!reason
  }
  function draw(reset = false) {
    const { form, look } = state
    if (checked !== form) {
      checked = form
      body = bodyFor(form)
      byId('model-name').textContent = body.name
      byId('measurements').innerHTML = [
        ['站高', body.height],
        ['蹲高', body.crouch],
        ['碰撞直径', body.radius * 2],
      ]
        .map(([key, value]) => '<span>' + key + '<b>' + Number(value).toFixed(2) + '</b></span>')
        .join('')
    }
    byId('look-name').textContent = closet.name(look)
    if (active === 'sets') showSets()
    if (active === 'shape') showShape()
    if (active === 'beauty') beauty()
    if (active === 'styles') styles.refresh()
    if (active === 'extras') extras.refresh()
    if (active === 'studio') studio.refresh()
    blocked = game.modelProblem(form, body) || closet.warning(state)
    warn(blocked)
    save.disabled = !!blocked
    byId('restore-look').toggleAttribute('disabled', !dirty())
    zoom.setAttribute('aria-pressed', String(enlarged))
    zoom.querySelector('span')!.textContent = enlarged ? '全身' : '近看'
    page.classList.toggle('zoomed', enlarged)
    const area = targetDetail()
    portrait().show(body, look, true, reset, enlarged ? area : undefined, area === 'back')
  }
  function preferred() {
    const area = byId('closet-' + active)
    if (active === 'studio')
      return byId<HTMLButtonElement>('fabric-grid').tabIndex >= 0 ? byId('fabric-grid') : byId('fabric-style')
    const selector =
      active === 'sets'
        ? savedView
          ? '#favorites-list button:not(:disabled)'
          : '#ensemble-list button[tabindex="0"]:not(:disabled)'
        : '[data-part][aria-pressed=true]:not(:disabled)'
    return area.querySelector<HTMLElement>(selector) ?? tabs[pages.indexOf(active)]
  }
  function show(next: Page, initial = false) {
    if (tabs[pages.indexOf(next)].hidden) return
    if (next === 'studio' && active !== 'studio') {
      const area = targetDetail()
      studio.reset(area === 'face' ? 'top' : area)
    }
    active = next
    tabs.forEach((b, i) => {
      const on = pages[i] === next
      pressed(b, on)
      byId('closet-' + pages[i]).hidden = !on
    })
    byId('closet-help').innerHTML = descriptions[active]
      .map(([k, t]) => '<span><kbd>' + k + '</kbd>' + t + '</span>')
      .join('')
    draw(initial)
    if (!initial) preferred().focus({ preventScroll: true })
  }
  tabs.forEach((b, i) => (b.onclick = () => show(pages[i])))
  function restore() {
    state = closet.state
    checked = undefined
    studio.reset()
    enlarged = false
    draw(true)
    preferred().focus({ preventScroll: true })
  }
  function commit() {
    if (game.play.inputBlocked) return
    const changed = dirty()
    const message = closet.warning(state) || game.tryDress(state)
    if (message) {
      warn(message)
      return
    }
    done(changed, dirty())
  }
  save.onclick = commit
  byId('restore-look').onclick = restore
  byId('turn-left').onclick = () => portrait().rotate(-2)
  byId('turn-right').onclick = () => portrait().rotate(2)
  zoom.onclick = () => {
    enlarged = !enlarged
    draw()
    preferred().focus({ preventScroll: true })
  }
  function move(group: HTMLElement, delta: number) {
    const items = [...group.querySelectorAll<HTMLButtonElement>('[data-choice]:not([hidden])')]
    let index = items.findIndex((b) => b.getAttribute('aria-pressed') === 'true')
    if (index < 0) index = items.findIndex((b) => b === document.activeElement)
    if (index < 0) index = delta > 0 ? -1 : 0
    // Retain empty grid positions so vertical movement stays in its column.
    for (let i = 0; i < items.length; i++) {
      index = (index + delta + items.length) % items.length
      if (!items[index].disabled) return items[index].click()
    }
  }

  function navigate(code: string, e: KeyboardEvent) {
    const target = e.target as HTMLElement
    if (active === 'studio' && studio.key(code, e)) return true
    const repeatable = target.hasAttribute('data-choice') || target.matches('input[type=range],#fabric-grid')
    if (code === 'Enter' && repeatable) {
      if (!e.repeat) commit()
      return true
    }
    if (!code.startsWith('Arrow') || !controls.contains(target)) return false
    const upDown = code === 'ArrowDown' || code === 'ArrowUp'
    const dir = code === 'ArrowUp' || code === 'ArrowLeft' ? -1 : 1
    if (target.matches('[data-page]')) {
      const visible = pages.filter((_, i) => !tabs[i].hidden)
      show(visible[(visible.indexOf(active) + dir + visible.length) % visible.length])
      return true
    }
    const area = byId('closet-' + active)
    if (active === 'sets' && !savedView) {
      move(sets, dir * (upDown ? columns : 1))
    } else if (active === 'beauty') {
      const rows = [...area.querySelectorAll<HTMLElement>('.wear-row')]
      const index = Math.max(0, rows.indexOf(target.closest('.wear-row')!))
      if (upDown)
        rows[(index + dir + rows.length) % rows.length]
          .querySelector<HTMLElement>('[aria-pressed=true]')!
          .focus()
      else move(rows[index], dir)
    } else if (active === 'shape') {
      if (!upDown) {
        if (target.matches('input[type=range]')) return false
        move(modelList, dir)
      } else {
        const inputs = [models[modelIds.indexOf(state.form.model)], ...sliders.map((x) => x.slider)]
        const i = inputs.indexOf(target as HTMLButtonElement)
        inputs[(i + dir + inputs.length) % inputs.length].focus()
      }
    } else if (active === 'styles' || active === 'extras') {
      const group = area.querySelector<HTMLElement>(upDown ? '.categories' : '.rack-grid:not([hidden])')!
      move(group, dir)
    } else return false
    return true
  }
  page.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || e.altKey) return
    if ((e.ctrlKey || e.metaKey) && (active !== 'studio' || physicalKey(e) !== 'KeyZ')) return
    if (navigate(physicalKey(e), e)) e.preventDefault()
  })
  return {
    check,
    open() {
      state = closet.state
      tabs[pages.indexOf('shape')].hidden = closet.fixed
      tabs[pages.indexOf('extras')].hidden = !extras.available()
      styles.available()
      studio.reset()
      checked = undefined
      enlarged = false
      saved(false, true)
      show('sets', true)
    },
  }
}
