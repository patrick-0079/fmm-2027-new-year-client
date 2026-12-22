// Interactive Windows launcher. npm start remains terminal-only.
import { execFile } from 'node:child_process'
import { start } from './index.mjs'
const port = Number(process.env.PORT ?? 4787)
const url = 'http://127.0.0.1:' + port + '/login'
try {
  const server = await start({ port })
  console.log('本机联机已启动。保持此窗口开启，按 Ctrl+C 停服。')
  for (const s of ['SIGINT', 'SIGTERM'])
    process.once(s, () => {
      void server.close()
    })
} catch (e) {
  if (e.code !== 'EADDRINUSE') throw e
  const page = await fetch(url, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(3000) })
  if (!page.ok || page.headers.get('X-Fmm-Login') !== '1') throw e
  console.log('本机联机已在运行。')
}
console.log('打开后默认单机。点击「进入联机模式」或按 N 登录。')
console.log('若还没有本地账号，在联机目录另开终端运行 npm run account -- add player01 雪团。')
console.log(url)
if (process.platform === 'win32' && !process.argv.includes('--no-browser')) {
  execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true }, (err) => {
    if (err) console.log('请在浏览器打开上面的网址。')
  })
}
