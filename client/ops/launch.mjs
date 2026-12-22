import { execFile } from 'node:child_process'
import { start } from '../../server/src/index.mjs'
import { localSite } from './local.mjs'

const port = Number(process.env.PORT ?? 4787)
const frontPort = Number(process.env.FRONTEND_PORT ?? 4173)
const site = 'http://127.0.0.1:' + frontPort
const server = await start({ port, clientOrigins: [site] })
try {
  const closeSite = await localSite('http://127.0.0.1:' + server.port, frontPort)
  for (const s of ['SIGINT', 'SIGTERM'])
    process.once(s, () => void Promise.all([server.close(), closeSite()]))
  console.log('单机和联机前端', site, '\n本地 API 端口', server.port)
  console.log('首次使用请在 server 目录执行 npm run account -- add player01 雪团。按 Ctrl+C 退出。')
  if (process.platform === 'win32' && !process.argv.includes('--no-browser')) {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', site], { windowsHide: true }, (err) => {
      if (err) console.log('请在浏览器打开上面的网址。')
    })
  }
} catch (e) {
  await server.close()
  throw e
}
