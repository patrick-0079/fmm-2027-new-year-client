import type { Game } from './game.ts'
import { Album, type Photo } from './album.ts'
import { byId } from './input.ts'
import './photos.css'

type Actions = {
  tip: (text: string) => void
  open: () => void
  close: () => void
  click: () => void
  sound: (id: string) => void
  sync: () => void
}
export function cameraUI(game: Game, actions: Actions) {
  const album = new Album()
  const canvas = game.renderer.domElement
  const panel = byId<HTMLDialogElement>('panel')
  const finder = byId('viewfinder')
  const selfie = byId('selfie')
  const rig = game.tripod
  const timerButton = byId('timer')
  const mountButton = byId('tripod')
  const countdown = byId('cancel-capture')
  const delays = [0, 3, 5, 10]
  let delayIndex = 0,
    deadline = 0,
    seconds = 0,
    revision = 0
  let mounted = false,
    mode = ''
  const print = byId<HTMLImageElement>('photo')
  const preview = byId('last-shot')
  const thumb = preview.querySelector('img')!
  const message = byId('photo-message')
  const previous = byId<HTMLButtonElement>('older')
  const next = byId<HTMLButtonElement>('newer')
  const download = byId<HTMLButtonElement>('download-photo')
  const remove = byId<HTMLButtonElement>('remove-photo')
  const isOpen = () => panel.open && !byId('photo-page').hidden
  let url = '',
    thumbURL = '',
    fade = 0,
    version = 0,
    confirming = 0
  let selected: Photo | undefined
  let ids: string[] = []
  let index = 0
  let busy = false
  function clearPreview() {
    window.clearTimeout(fade)
    preview.hidden = true
    thumb.removeAttribute('src')
    if (thumbURL) URL.revokeObjectURL(thumbURL)
    thumbURL = ''
  }
  function clearConfirm() {
    window.clearTimeout(confirming)
    confirming = 0
    remove.querySelector('span')!.textContent = '删除'
    remove.classList.remove('confirm')
  }
  function reset() {
    ++version
    clearConfirm()
    selected = undefined
    print.removeAttribute('src')
    if (url) URL.revokeObjectURL(url)
    url = ''
    previous.disabled = next.disabled = download.disabled = remove.disabled = true
  }
  panel.addEventListener('close', () => {
    if (!isOpen()) reset()
  })
  async function show(at: number) {
    reset()
    const v = version
    index = at
    const id = ids[index]
    message.textContent = '正在读取照片…'
    let photo
    try {
      photo = await album.read(id)
    } catch {
      /* A site may disallow reads after a storage change. */
    }
    if (v !== version || !isOpen()) return
    byId('photo-count').textContent = index + 1 + ' / ' + ids.length
    previous.disabled = index === 0
    next.disabled = index >= ids.length - 1
    byId('photo-sheet').hidden = true
    if (
      !photo ||
      photo.id !== id ||
      typeof photo.time !== 'string' ||
      typeof photo.location !== 'string' ||
      !(photo.blob instanceof Blob) ||
      !photo.blob.size
    ) {
      message.textContent = '这张照片暂时无法读取，请重新打开相册。'
      return
    }
    byId('photo-sheet').hidden = false
    selected = photo
    url = URL.createObjectURL(photo.blob)
    print.src = url
    print.alt = photo.location + ' · ' + photo.time.replace('T', ' ')
    byId('photo-place').textContent = photo.location
    byId('photo-time').textContent = photo.time.replace('T', ' ')
    byId('photo-size').textContent = photo.width + ' × ' + photo.height
    download.disabled = remove.disabled = false
    message.textContent = album.temporary(id)
      ? '未能写入浏览器存储，这张照片仅本次可见，请及时下载。'
      : '照片保存在此浏览器中，清除网站数据前请先下载。'
  }
  async function load(at?: number) {
    reset()
    const v = version
    clearPreview()
    byId('photo-empty').hidden = byId('photo-sheet').hidden = true
    byId('photo-count').textContent = '…'
    message.textContent = busy ? '正在保存新照片…' : '正在打开相册…'
    const { keys, readable } = await album.list()
    if (v !== version || !isOpen()) return
    ids = keys
    const empty = !ids.length
    byId('photo-empty').hidden = !empty
    for (const el of [byId('photo-pager'), download, remove]) el.hidden = empty
    if (!empty) return show(Math.min(at ?? ids.length - 1, ids.length - 1))
    message.textContent = busy
      ? '正在保存新照片…'
      : readable
        ? '相册中还没有照片。'
        : '浏览器存储不可用，拍照后请下载保存。'
  }
  function navigate(direction: number) {
    if (index + direction >= 0 && index + direction < ids.length) void show(index + direction)
  }
  previous.onclick = () => navigate(-1)
  next.onclick = () => navigate(1)
  remove.onclick = async () => {
    if (!selected) return
    if (!confirming) {
      remove.querySelector('span')!.textContent = '确认删除'
      remove.classList.add('confirm')
      confirming = window.setTimeout(clearConfirm, 3500)
      return
    }
    clearConfirm()
    const v = version
    remove.disabled = true
    try {
      await album.remove(selected.id)
      if (v === version && isOpen()) await load(index)
    } catch {
      if (v === version) {
        remove.disabled = false
        message.textContent = '未能删除这张照片，请稍后再试。'
      }
    }
  }
  download.onclick = () => {
    if (!url || !selected) return
    clearConfirm()
    const link = document.createElement('a')
    link.download =
      '芙芙的跨年夜-' +
      selected.location +
      '-' +
      selected.time.replaceAll(':', '-').replace('T', '_') +
      '.png'
    link.href = url
    document.body.append(link)
    link.click()
    link.remove()
  }
  function equip() {
    if (panel.open) actions.close()
    game.pack.equip('camera')
    actions.sync()
    game.spark = 0
    canvas.focus({ preventScroll: true })
    rig.viewing = rig.placed
    actions.tip(rig.placed ? '已切回三脚架取景，按 T 自由走动' : 'P 或 Q 拍照，U 架设支架，N 选定时')
  }
  function stand() {
    if (game.takingPhoto) return
    cancel()
    if (rig.placed) {
      rig.clear()
      game.session.note({ type: 'camera', action: 'pack' })
      mounted = false
      actions.sound('tripod')
      actions.tip('已收起相机支架')
      return
    }
    if (game.pack.hand !== 'camera') equip()
    const error = rig.place(game)
    if (error) return actions.tip(error)
    mounted = true
    game.session.note({ type: 'camera', action: 'tripod' })
    actions.sound('tripod')
    actions.tip(
      rig.group ? '合照机位已架好，可沿地上的金星站位，T 切回人物' : '方向键调构图，WASD 走入画面，T 切回人物'
    )
  }
  function delay() {
    if (game.pack.hand !== 'camera') equip()
    cancel()
    delayIndex = (delayIndex + 1) % delays.length
    const delay = delays[delayIndex]
    timerButton.setAttribute('aria-pressed', String(!!delay))
    timerButton.querySelector('span')!.textContent = delay ? delay + ' 秒' : '定时'
    actions.tip(delay ? '按 P 开始 ' + delay + ' 秒定时拍照' : '已关闭定时拍照')
  }
  function cancel() {
    if (!deadline) return
    game.session.note({ type: 'camera', action: 'cancel' })
    deadline = seconds = 0
    rig.locked = false
    countdown.hidden = true
  }
  function toggle() {
    if (game.pack.hand !== 'camera') return
    if (rig.placed) {
      rig.viewing = !rig.viewing
      actions.tip(
        rig.viewing
          ? rig.locked
            ? '已锁定构图'
            : '支架取景，方向键调整构图'
          : '自由走动中，拍照仍使用支架机位'
      )
      return
    }
    game.selfie = !game.selfie
    if (game.selfie) {
      game.distance = 2.82
      game.spark = 0
    }
  }
  function expose() {
    if (game.selfie && game.hideActor) return actions.tip('请先显示人物再自拍')
    if (game.selfie && game.distance < game.nearView) return actions.tip('离墙稍远一点，再试试自拍吧')
    game.session.note({ type: 'camera', action: 'shutter' })
    game.takingPhoto = true
  }
  function shoot() {
    if (deadline) {
      cancel()
      return actions.tip('已取消定时拍照')
    }
    if (game.pack.hand !== 'camera' || panel.open) return equip()
    if (busy || game.takingPhoto) return actions.tip('上一张照片正在保存')
    if (!delays[delayIndex]) return expose()
    clearPreview()
    if (delays[delayIndex]) game.session.note({ type: 'camera', action: 'timer' })
    deadline = performance.now() + delays[delayIndex] * 1000
    revision = rig.revision
    rig.locked = rig.placed
    countdown.hidden = false
  }
  // Only expose a frame in the same world, after a real-time delay. No
  // deferred callback is allowed to take a picture after a tab is hidden.
  function beforeFrame(now: number, transitioning: boolean) {
    if (!deadline) return
    if (
      transitioning ||
      panel.open ||
      rig.revision !== revision ||
      (!rig.placed && game.pack.hand !== 'camera')
    ) {
      cancel()
      return actions.tip('已取消定时拍照')
    }
    const left = Math.min(delays[delayIndex], Math.ceil((deadline - now) / 1000))
    if (left <= 0) {
      deadline = seconds = 0
      countdown.hidden = true
      expose()
      if (!game.takingPhoto) rig.locked = false
      return
    }
    if (left !== seconds) {
      seconds = left
      countdown.querySelector('strong')!.textContent = left + ' 秒'
      if (left <= 3) actions.sound(left === 1 ? 'timer-last' : 'timer')
    }
  }
  function sync() {
    if (mounted && !rig.placed) {
      mounted = false
      if (!panel.open) actions.tip('已自动收起远处的支架')
    }
    const active = game.pack.hand === 'camera'
    if (finder.hidden === active) {
      finder.hidden = !active
      document.body.classList.toggle('photographing', active)
      byId('use').textContent = active ? '拍' : '用'
      byId('use').setAttribute('aria-label', active ? '拍照' : '使用手中道具')
      if (!active) clearPreview()
    }
    const nextMode =
      (rig.placed ? (rig.viewing ? 'fixed' : 'free') : game.selfie ? 'self' : 'hand') +
      (deadline ? 'timer' : '')
    if (active && mode !== nextMode) {
      mode = nextMode
      finder.dataset.mounted = String(rig.placed)
      finder.querySelector<HTMLElement>('.focus-mark')!.hidden = rig.placed && !rig.viewing
      mountButton.setAttribute('aria-pressed', String(rig.placed))
      mountButton.querySelector('span')!.textContent = rig.placed ? '收起' : '架设'
      byId('shutter').querySelector('span')!.textContent = deadline ? '取消' : rig.placed ? '支架拍' : '拍照'
      selfie.setAttribute('aria-pressed', String(rig.viewing || game.selfie))
      selfie.querySelector('span')!.textContent = rig.placed
        ? rig.viewing
          ? '回人物'
          : '看取景'
        : game.selfie
          ? '退出自拍'
          : '自拍'
    }
  }
  function finishFrame() {
    if (!game.takingPhoto) return
    game.takingPhoto = false
    rig.locked = false
    if (game.selfie && !game.hero.root.visible) return actions.tip('离墙稍远一点，再试试自拍吧')
    const frame = {
      id: new Date().toISOString() + '-' + Math.random().toString(36).slice(2),
      location: game.location,
      time: game.clockView.input,
      width: canvas.width,
      height: canvas.height,
    }
    actions.click()
    if (!game.reduced)
      finder.querySelector('.focus-mark')?.animate?.(
        [
          { scale: '1', opacity: 1 },
          { scale: '.79', opacity: 0.3 },
          { scale: '1', opacity: 1 },
        ],
        { duration: 232 }
      )
    // Copy in the same frame as WebGL rendering. No preserved drawing
    // buffer, extra renderer or webcam permissions are needed.
    busy = true
    let encoding = true
    const timer = window.setTimeout(failed, 8000)
    function failed() {
      if (!encoding) return
      game.session.note({ type: 'camera', action: 'error' })
      window.clearTimeout(timer)
      encoding = false
      busy = false
      if (isOpen()) message.textContent = '未能拍下照片，请重试。'
      else actions.tip('未能拍下照片，请重试')
    }
    try {
      canvas.toBlob(async (blob) => {
        if (!encoding) return
        if (!blob || !blob.size) return failed()
        window.clearTimeout(timer)
        encoding = false
        const permanent = await album.save({ ...frame, blob })
        game.session.note({ type: 'camera', action: 'saved' })
        busy = false
        if (isOpen()) return load()
        clearPreview()
        if (finder.hidden || byId('hud').hidden) {
          actions.tip(permanent ? '已拍下照片，按 K 查看' : '照片仅本次可见，按 K 下载保存')
          return
        }
        thumbURL = URL.createObjectURL(blob)
        thumb.src = thumbURL
        preview.querySelector('span')!.textContent = permanent ? '已存入相册' : '仅本次可见 · 请下载'
        preview.hidden = false
        fade = window.setTimeout(clearPreview, permanent ? 3480 : 8150)
      }, 'image/png')
    } catch {
      failed()
    }
  }
  byId('continue-photo').onclick = equip
  byId('pictures').onclick = actions.open
  return { load, shoot, toggle, stand, delay, sync, cancel, beforeFrame, finishFrame }
}
