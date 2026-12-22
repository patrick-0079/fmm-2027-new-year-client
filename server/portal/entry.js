// Shared by the optional static site and the self-contained solo game.
// Mount only after the single-player UI exists. No network work on mount.
;(() => {
  const configured = document.currentScript?.dataset.garden
  function mount(origin) {
    const tools = document.getElementById('hud-tools')
    const menu = document.querySelector('#options .menu-actions')
    const hud = document.getElementById('hud')
    const panel = document.getElementById('panel')
    if (!tools || !menu || !hud || !panel || document.getElementById('garden-link')) return
    const login = new URL('/login', origin)
    const local = login.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(login.hostname)
    if (login.origin !== origin || (login.protocol !== 'https:' && !local)) return

    const style = document.createElement('style')
    style.textContent = `
      #hud-tools #garden-link, #panel #garden-menu {
        color:#fff4de; background:linear-gradient(118deg,#60355df5,#382956f5);
        border:1px solid #ffb9aeaa; box-shadow:inset 0 1px #ffe1bc24,0 3px 10px #1b103244;
        white-space:nowrap; letter-spacing:.03em;
      }
      #hud-tools #garden-link:hover, #panel #garden-menu:hover { border-color:#ffda95; filter:brightness(1.16) }
      #hud-tools #garden-link:disabled, #panel #garden-menu:disabled {cursor:progress; opacity:.9}
      #garden-link svg, #garden-menu svg { flex:none; width:24px; height:22px }
      #garden-link kbd, #garden-menu kbd { color:#ffe4a9; background:#221e44ac; border-color:#ffdd965e }
      #hud-tools #garden-link span {display:inline}
      #garden-status, #garden-menu-status { font-size:13px; color:#ffe6b7; text-align:center; text-wrap:balance }
      #garden-status { position:absolute;top:calc(100% + 9px);right:0;padding:9px 13px;width:max-content;max-width:min(88vw,330px);border-radius:11px; pointer-events:none }
      #garden-menu-status { margin:8px 0 }
      #hud:has(#garden-status:not([hidden])) #tip {visibility:hidden}
      #hud:has(#notice:not([hidden])) #garden-status {top:calc(100% + 120px)}
      #panel #garden-menu { flex:1.15;gap:6px }
      @media(max-width:800px) {
        #panel #garden-menu svg, #panel #garden-menu kbd {display:none}
        #hud-tools #garden-link {font-size:12px}
      }
      @media(min-width:991px) and (max-width:1350px) {
        body:not(.photographing) #hud #tip { top:calc(var(--edge) + 112px);max-width:min(480px,75vw) }
      }
      @media(max-width:460px) {
        #hud #hud-tools {top:calc(max(var(--edge),env(safe-area-inset-top)) + 96px)}
        #hud-tools #garden-link kbd{display:none}
      }
      @media(min-width:461px) and (max-width:620px) {
        #hud-tools #garden-link svg {display:none}
        body.photographing #hud-tools #garden-link span{display:none}
        body.photographing #hud-tools #garden-link svg{display:block}
      }
      @media(max-width:540px) {
        #panel #options .menu-actions{flex-wrap:wrap}
        #panel #garden-menu{flex:1 0 100%;order:-1}
      }
    `
    document.head.append(style)
    function createButton(id) {
      const b = document.createElement('button')
      b.id = id
      b.type = 'button'
      b.className = 'glass'
      b.title = '进入联机模式（N）'
      b.setAttribute('aria-label', '进入联机模式')
      b.setAttribute('aria-keyshortcuts', 'N')
      b.innerHTML = `<svg viewBox="0 0 24 22" aria-hidden="true" shape-rendering="crispEdges">
        <path fill="#9fe2ed" d="M15 4h6v2h2v6h-2v2h-6v-2h-2V6h2zM15 15h6v2h3v4H14v-4h1z"/>
        <path fill="#ff9db3" d="M3 3h7v2h2v7h-2v2H3v-2H1V5h2zM3 15h7v2h3v4H0v-4h3z"/>
        <path fill="#ffe4c0" d="M3 8h7v4H3zM15 8h6v4h-6z"/>
        <path fill="#462442" d="M4 9h1v2H4zm4 0h1v2H8zm8 0h1v2h-1zm3 0h1v2h-1z"/>
        <path fill="#ffdb87" d="M11 0h2v2h2v1h-2v2h-2V3H9V2h2z"/>
      </svg><span>进入联机模式</span><kbd aria-hidden="true">N</kbd>`
      b.onclick = enter
      return b
    }
    function status(id) {
      const el = document.createElement('div')
      el.setAttribute('role', 'status')
      el.id = id
      el.hidden = true
      return el
    }
    const primary = createButton('garden-link')
    const secondary = createButton('garden-menu')
    const notice = status('garden-status')
    const menuNotice = status('garden-menu-status')
    notice.className = 'glass'
    tools.prepend(primary)
    tools.append(notice)
    menu.before(menuNotice)
    menu.prepend(secondary)

    let pending
    let hide
    function show(message) {
      clearTimeout(hide)
      for (const el of [notice, menuNotice]) {
        el.textContent = message
        el.hidden = !message
      }
      if (message) hide = window.setTimeout(() => show(''), 4700)
    }
    function busy(value) {
      for (const b of [primary, secondary]) {
        b.disabled = value
        b.setAttribute('aria-busy', String(value))
        b.querySelector('span').textContent = value ? '正在连接…' : '进入联机模式'
      }
    }
    async function enter() {
      if (pending) return
      if (document.pointerLockElement) document.exitPointerLock()
      const request = new AbortController()
      pending = request
      busy(true)
      show('')
      const timer = window.setTimeout(() => request.abort(), 3000)
      try {
        const result = await fetch(login, {
          method: 'HEAD',
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store',
          redirect: 'error',
          referrerPolicy: 'no-referrer',
          signal: request.signal,
        })
        if (!result.ok || result.headers.get('X-Fmm-Login') !== '1') throw Error()
        if (pending !== request) return
        const next = new URL(login)
        next.searchParams.set('mode', 'online')
        next.searchParams.set('from', 'solo')
        const link = document.createElement('a')
        link.href = next.href
        link.target = '_self'
        link.referrerPolicy = 'no-referrer'
        link.rel = 'noreferrer'
        link.click()
      } catch {
        if (pending === request) show('联机暂不可用，可以继续单机游玩。稍后再试吧。')
      } finally {
        clearTimeout(timer)
        if (pending === request) {
          pending = undefined
          busy(false)
        }
      }
    }
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)
        return
      if (e.code !== 'KeyN' && !(!e.code && /^n$/i.test(e.key))) return
      if (hud.hidden || e.target?.closest?.('input,textarea,select,[contenteditable=true]')) return
      const b = panel.open ? secondary : primary
      if (!b.getClientRects().length) return
      e.preventDefault()
      b.click()
    })
    window.addEventListener('pagehide', () => {
      const previous = pending
      pending = undefined
      previous?.abort()
      show('')
      busy(false)
    })
  }
  if (configured) mount(configured)
  else window.addEventListener('fmm:solo', () => mount(location.origin), { once: true })
})()
