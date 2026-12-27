import { getHost } from './host.ts'
import { hints, onBindings, titleFor } from './bindings.ts'
import type { Game } from './game.ts'
import { Album, type Photo } from './album.ts'
import { capturePNG } from './photo-encoder.ts'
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
function photoName(photo: Photo) {
  return '芙芙的跨年夜-' + photo.location + '-' + photo.time.replaceAll(':', '-').replace('T', '_') + '.png'
}

export function cameraUI(game: Game, actions: Actions) {
  const album = new Album()
  const canvas = game.renderer.domElement
  const panel = byId<HTMLDialogElement>('panel')
  const finder = byId('viewfinder')
  const selfie = byId('selfie')
  const rig = game.tripod
  const touch = () => document.body.classList.contains('touch')
  const mountButton = byId('tripod')
  const guide = byId('camera-guide')
  const zoomLevel = byId('zoom-level')
  const zoomIn = byId<HTMLButtonElement>('zoom-in')
  const zoomOut = byId<HTMLButtonElement>('zoom-out')
  const steps = [0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3, 3.5, 4]
  const framing = () => game.pack.hand === 'camera' && (!rig.placed || rig.viewing)
  function zoom(step: number) {
    if (!framing()) return
    const i = Math.min(steps.length - 1, Math.max(0, steps.indexOf(game.photoZoom) + step))
    game.photoZoom = steps[i]
    zoomLevel.textContent = game.photoZoom + '×'
    zoomIn.disabled = i === steps.length - 1
    zoomOut.disabled = i === 0
  }
  let mounted = false,
    mode = ''
  const print = byId<HTMLImageElement>('photo')
  const preview = byId('last-shot')
  const thumb = preview.querySelector('img')!
  const message = byId('photo-message')
  const previous = byId<HTMLButtonElement>('older')
  const next = byId<HTMLButtonElement>('newer')
  const download = byId<HTMLButtonElement>('download-photo')
  const savePhoto = getHost()?.savePhoto
  const handheld = !!getHost()?.screen?.handheld
  const destination = handheld ? '系统相册' : '图片'
  const exportAction = savePhoto ? '导出' : '下载'
  if (savePhoto) download.querySelector('span')!.textContent = '导出 PNG'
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
    if (photo.autoSaved)
      message.textContent = '已存至「' + destination + '／芙芙的跨年夜」。删除只移除游戏内副本。'
    else if (album.temporary(id)) message.textContent = '这张照片仅本次可见，请及时' + exportAction + '。'
    else if (photo.autoSaved === false) message.textContent = '拍摄时自动保存失败，可点「导出 PNG」另存。'
    else
      message.textContent = savePhoto
        ? '照片保存在应用内。清除数据或卸载前请先导出。'
        : '照片保存在此浏览器中，清除网站数据前请先下载。'
  }
  async function load(at?: number) {
    reset()
    const v = version
    clearPreview()
    byId('photo-empty').hidden = byId('photo-sheet').hidden = true
    byId('photo-count').textContent = '…'
    // The save will refresh the album. Don't briefly offer the previous
    // photo for deletion or export while the new one is being encoded.
    if (busy) {
      message.textContent = '正在保存新照片…'
      return
    }
    message.textContent = '正在打开相册…'
    const { keys, readable } = await album.list()
    if (v !== version || !isOpen()) return
    ids = keys
    const empty = !ids.length
    byId('photo-empty').hidden = !empty
    for (const el of [byId('photo-pager'), download, remove]) el.hidden = empty
    if (!empty) return show(Math.min(at ?? ids.length - 1, ids.length - 1))
    message.textContent = readable
      ? '相册中还没有照片。'
      : '本机存储不可用，拍照后请' + exportAction + '保存。'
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
    const filename = photoName(selected)
    if (savePhoto) {
      const current = selected
      download.disabled = true
      void savePhoto(current.blob, filename, 'export')
        .then((saved) => {
          if (selected === current) message.textContent = saved ? '已导出这张照片。' : '已取消导出。'
        })
        .catch(() => {
          if (selected === current) message.textContent = '照片导出失败，请检查可用空间。'
        })
        .finally(() => {
          if (selected === current) download.disabled = false
        })
      return
    }
    const link = document.createElement('a')
    link.download = filename
    link.href = url
    document.body.append(link)
    link.click()
    link.remove()
  }
  let stowed: typeof game.pack.hand = null
  function switchCamera() {
    if (game.pack.hand !== 'camera') return equip()
    if (busy || game.takingPhoto) return
    game.selfie = rig.viewing = false
    if (!game.pack.hold(stowed) && !game.pack.hold(null)) game.pack.select((game.pack.selected + 1) % 9)
    stowed = null
    actions.sync()
    sync()
  }
  function equip() {
    if (game.pack.hand !== 'camera') stowed = game.pack.hand
    if (panel.open) actions.close()
    game.pack.equip('camera')
    actions.sync()
    game.spark = 0
    canvas.focus({ preventScroll: true })
    rig.viewing = rig.placed
    if (rig.placed)
      actions.tip(touch() ? '已切回支架取景，推摇杆移动人物' : '已切回三脚架取景，按 T 自由走动')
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
    const pose = rig.group ? '合照机位已架好，可沿地上的金星站位' : ''
    actions.tip(
      touch()
        ? (pose || '拖动画面调构图，推摇杆移动人物') + '，点旋转箭头切回人物'
        : (pose || '方向键调构图，WASD 走入画面') + '，T 切回人物'
    )
  }
  function cancel() {
    game.takingPhoto = false
  }
  function toggle() {
    if (game.pack.hand !== 'camera') return
    if (rig.placed) {
      rig.viewing = !rig.viewing
      actions.tip(
        rig.viewing
          ? '支架取景，' + (touch() ? '拖动画面' : '方向键') + '调整构图'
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
    if (game.selfie && !game.gala.active) {
      if (game.hideActor) return actions.tip('请先显示人物再自拍')
      if (game.distance < game.nearView) return actions.tip('离墙稍远一点，再试试自拍吧')
    }
    game.session.note({ type: 'camera', action: 'shutter' })
    game.takingPhoto = true
  }
  function shoot() {
    if (game.pack.hand !== 'camera' || panel.open) return equip()
    if (busy || game.takingPhoto) return actions.tip('上一张照片正在保存')
    expose()
  }
  onBindings(() => {
    mode = ''
    sync()
  })
  function sync() {
    if (mounted && !rig.placed) {
      mounted = false
      if (!panel.open) actions.tip('已自动收起远处的支架')
    }
    const active = game.pack.hand === 'camera'
    if (!active) stowed = null
    if (finder.hidden === active) {
      finder.hidden = !active
      titleFor(byId('equip-camera'), active ? '收起相机' : '拿起相机', 'KeyP')
      document.body.classList.toggle('photographing', active)
      byId('use').textContent = active ? '拍' : '用'
      byId('use').setAttribute('aria-label', active ? '拍照' : '使用手中道具')
      if (!active) {
        mode = ''
        clearPreview()
      }
    }
    const nextMode = rig.placed ? (rig.viewing ? 'fixed' : 'free') : game.selfie ? 'self' : 'hand'
    const guideMode = touch() ? 'touch-' + nextMode : nextMode
    if (!active || mode === guideMode) return
    mode = guideMode
    finder.dataset.mounted = String(rig.placed)
    finder.querySelector<HTMLElement>('.focus-mark')!.hidden = rig.placed && !rig.viewing
    mountButton.setAttribute('aria-pressed', String(rig.placed))
    selfie.setAttribute('aria-pressed', String(rig.viewing || game.selfie))
    const toggle = rig.placed ? (rig.viewing ? '回人物' : '看取景') : game.selfie ? '退出自拍' : '自拍'
    titleFor(mountButton, rig.placed ? '收起支架' : '架设支架', 'KeyU')
    titleFor(selfie, toggle, 'KeyT', 'camera')
    const shutter = framing() ? '左键 / Q 拍照' : 'Q 支架拍照'
    guide.textContent = touch()
      ? (framing() ? '拖动取景 · 点「拍」拍照' : '点「拍」用支架拍照') + ' · 点旋转箭头' + toggle
      : hints(
          shutter +
            '　T ' +
            toggle +
            '　U ' +
            (rig.placed ? '收起' : '架设') +
            '支架' +
            (framing() ? '　滚轮变焦' : '') +
            '　P 收起相机',
          'camera'
        )
    for (const b of [zoomLevel, zoomIn, zoomOut]) b.hidden = !framing()
    zoom(0)
  }
  function finishFrame() {
    if (!game.takingPhoto) return
    game.takingPhoto = false
    if (game.selfie && !game.gala.active && !game.hero.root.visible)
      return actions.tip('离墙稍远一点，再试试自拍吧')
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
    busy = true
    const pending = saveFrame(frame)
    getHost()?.onPhotoSave?.(pending)
  }
  async function saveFrame(frame: Omit<Photo, 'blob'>) {
    let blob: Blob
    try {
      blob = await capturePNG(canvas, handheld || touch())
    } catch {
      game.session.note({ type: 'camera', action: 'error' })
      busy = false
      if (isOpen()) {
        await load()
        if (isOpen()) message.textContent = '未能拍下新照片，请重试。'
      } else actions.tip('未能拍下照片，请重试')
      return
    }
    const photo: Photo = { ...frame, blob }
    if (savePhoto) {
      try {
        photo.autoSaved = await savePhoto(blob, photoName(photo), 'automatic')
      } catch {
        photo.autoSaved = false
      }
    }
    const permanent = await album.save(photo)
    game.session.note({ type: 'camera', action: 'saved' })
    busy = false
    if (isOpen()) return load()
    clearPreview()
    const saved = photo.autoSaved ? '已存入' + destination : ''
    if (photo.autoSaved === false)
      actions.tip(permanent ? '自动保存失败，可从游戏相册导出' : '照片仅本次可见，请立即从相册导出')
    if (finder.hidden || byId('hud').hidden) {
      if (saved) actions.tip(saved + '「芙芙的跨年夜」')
      else if (!savePhoto) {
        if (permanent) actions.tip(touch() ? '已拍下照片，可在相册查看' : '已拍下照片，按 K 查看')
        else actions.tip('照片仅本次可见，' + (touch() ? '请到相册' : '按 K ') + exportAction + '保存')
      }
      return
    }
    thumbURL = URL.createObjectURL(blob)
    thumb.src = thumbURL
    preview.querySelector('span')!.textContent =
      saved || (photo.autoSaved === false ? '请手动导出' : permanent ? '已存入相册' : '仅本次可见 · 请下载')
    preview.hidden = false
    fade = window.setTimeout(clearPreview, saved || (permanent && !savePhoto) ? 3480 : 8150)
  }
  byId('continue-photo').onclick = equip
  return { load, shoot, toggle, stand, zoom, sync, cancel, finishFrame, switchCamera, framing }
}
