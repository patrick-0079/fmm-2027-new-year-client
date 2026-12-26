import { paint } from '../src/icons.ts'
import background from '../client/src/login-garden.jpg'
import license from '../LICENSE?raw'
import { clientVersion, protocol } from '../client/src/network/version.ts'
import type { DeviceInfo } from './platform.ts'
import './style.css'

export function layout(info: DeviceInfo) {
  const root = document.createElement('main')
  root.id = 'welcome'
  root.style.setProperty('--scene', 'url("' + background + '")')
  root.innerHTML = `
    <div class="welcome-tools">
      <button id="about-app" aria-label="关于游戏" title="关于游戏"><i data-icon="book"></i></button>
      <button id="window-mode" aria-label="全屏" title="全屏"><i></i></button>
      <button id="exit-app" aria-label="退出应用" title="退出应用"><i data-icon="close"></i></button>
    </div>
    <div class="welcome-scroll">
      <section id="welcome-choose" aria-labelledby="welcome-heading">
        <div class="welcome-year" aria-hidden="true"><i data-icon="fox"></i><b>2 0 2 7</b><i data-icon="rabbit"></i></div>
        <h1 id="welcome-heading">芙芙的<span>跨年夜</span></h1>
        <div class="welcome-paths">
          <button id="choose-solo"><i data-icon="home"></i><span><b>单机游玩</b><small>离线探索 · 存档在本机</small></span><em>›</em></button>
          <button id="choose-online"><i data-icon="balloons"></i><span><b>联机游玩</b><small>选择服务器，与朋友相聚</small></span><em>›</em></button>
        </div>
      </section>
      <section id="welcome-panel" aria-labelledby="welcome-title" hidden>
        <div class="welcome-panel-header"><button id="welcome-back" aria-label="返回">‹</button><h2 id="welcome-title" tabindex="-1"></h2><button id="add-server">添加</button></div>
        <p id="welcome-note"></p>
        <div id="welcome-list"></div>
        <form id="server-form" hidden>
          <label>名称<input name="name" placeholder="我的花园" maxlength="48" autocomplete="off"></label>
          <label>服务器地址<input name="origin" placeholder="https://garden.example.invalid" required maxlength="320" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
          <p>使用管理员提供的 HTTPS 地址。仅在本机调试时允许回环 HTTP。</p>
          <button type="submit" class="welcome-action">保存服务器</button>
        </form>
      </section>
    </div>
    <footer><span id="welcome-version"></span><span id="welcome-status" role="status"></span></footer>`
  const confirm = document.createElement('dialog')
  confirm.id = 'welcome-confirm'
  confirm.setAttribute('aria-labelledby', 'confirm-title')
  confirm.innerHTML = `<h2 id="confirm-title"></h2><p></p><div class="welcome-answers"><button id="confirm-no">取消</button><button id="confirm-yes" class="welcome-action">确认</button></div>`
  const about = document.createElement('dialog')
  about.id = 'welcome-about'
  about.setAttribute('aria-labelledby', 'about-title')
  about.innerHTML = `<i data-icon="lantern"></i><h2 id="about-title">芙芙的跨年夜</h2><strong></strong>
    <p>单机存档保存在这台设备。联机角色由所在服务器保存，设置和游戏内相册按服务器与账号分开。</p>
    <p>电脑用 WASD 移动，按 O 打开设置。手机请横屏游玩。</p>
    <p class="welcome-photos"></p>
    <details><summary>许可与第三方组件</summary><pre></pre></details><button class="welcome-action">知道了</button>`
  const platform = { windows: 'Windows', android: 'Android', browser: '本机预览' }[info.runtime]
  about.querySelector('.welcome-photos')!.textContent = {
    windows: '拍照自动保存到「图片／芙芙的跨年夜」。同一系统用户的游戏账号共用这个文件夹。',
    android: '拍照自动保存到系统相册「芙芙的跨年夜」。同一设备上的游戏账号共用这个相簿。',
    browser: '照片保存在浏览器中，可以从游戏内相册下载。',
  }[info.runtime]
  const version = platform + '  ·  v' + info.version
  root.querySelector('#welcome-version')!.textContent = version
  about.querySelector('strong')!.textContent = version + '  /  游戏 ' + clientVersion + '  /  ' + protocol
  about.querySelector('pre')!.textContent = license
  about.querySelector('details')!.ontoggle = async () => {
    if (!about.querySelector('details')!.open) return
    // Development previews lack the bundler's notice. Still show the two
    // font licenses, even if an individual file cannot be read.
    const notices = await Promise.all(
      ['third-party-licenses.md', 'starbay-script-OFL.txt', 'starbay-round-OFL.txt'].map(async (file) => {
        try {
          const response = await fetch('./' + file)
          if (response.ok && !response.headers.get('content-type')?.includes('text/html'))
            return await response.text()
        } catch {
          /* Other notices remain available offline. */
        }
        return ''
      })
    )
    about.querySelector('pre')!.textContent = [license, ...notices].filter(Boolean).join('\n\n')
  }
  root.querySelector<HTMLButtonElement>('#exit-app')!.hidden = info.runtime === 'browser'
  for (const container of [root, about])
    container.querySelectorAll<HTMLElement>('i[data-icon]').forEach((el) => paint(el, el.dataset.icon!))
  document.body.append(root, confirm, about)
  return { root, confirm, about }
}

export function button(text: string, act: () => void, style = '') {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = style
  b.textContent = text
  b.onclick = act
  return b
}

export function listRow(title: string, detail: string, symbol: string, open: () => void) {
  const row = document.createElement('div')
  row.className = 'welcome-row'
  const primary = button('', open, 'welcome-primary')
  primary.innerHTML = '<i aria-hidden="true"></i><span><b></b><small></small></span>'
  paint(primary.querySelector('i')!, symbol)
  primary.querySelector('b')!.textContent = title
  primary.querySelector('small')!.textContent = detail
  primary.title = title + ' ' + detail
  row.append(primary)
  return row
}
