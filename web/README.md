# 联机网页版

浏览器玩家进入一个固定的花园。页面不提供地址输入，不从查询参数读取登录凭据。首次打开仅检查服务协议。口令不会自动提交，登录成功后才加载游戏。按 F3 查看网络状态，在设置中退出登录。

## 本地运行

需要 Node.js 24.12+、支持 WebGL 2 的浏览器与单独启动的[游戏服务](https://github.com/patrick-0079/fmm-2027-new-year-server#readme)。将 `http://127.0.0.1:4390` 加入本地服务的 `FMM_CLIENT_ORIGINS`，创建临时玩家。从仓库根目录运行以下命令。

```bash
npm ci
npm run dev:multiplayer
```

打开 `http://127.0.0.1:4390`。开发构建默认连接回环服务的 15790 端口。也可以在进程环境中设置 `FMM_API_ORIGIN`，重新启动后生效。远程服务必须使用完整的 HTTPS 来源，不带路径、账号、查询或片段。接口来源是公开的构建参数，不能放入凭据。

## 记住密码

仅在个人设备勾选。站点用 IndexedDB 保存一条不可导出的 CryptoKey、随机 IV 和 AES-GCM 密文。新记录在密文内关联服务器来源，保留对原来两字段记录的读取。仍有权运行在此来源的脚本可以使用密钥，浏览器密码管理器也有独立设置。退出登录只注销会话。如要删除本站凭据，点击登录页的清除按钮。站点存储禁用时仍可手动登录。

## 验证构建

| 操作 | 检查范围 |
| --- | --- |
| `npm test`、`npm run build` | 单机公共引擎 |
| `npm run test:multiplayer`、`npm run build:multiplayer` | 联机协议、游戏、页面入口、资源包与内容安全策略 |
| `npm run preview:multiplayer` | 在 4390 端口预览编译结果，保留真实 CSP |
| `npm run test:web` | 自动启动自己的 4390 预览，验证页面、失败登录与网络提示 |

完整浏览器回归仅使用本机临时库。关闭已开的预览，以进程环境提供两个测试账号 `FMM_TEST_A`、`FMM_TEST_B` 和相应 `FMM_PASS_A`、`FMM_PASS_B`。运行 `npm run test:web` 验证换装、拍照、重连、超时、退出和凭据清除。加入第三组 C，运行编译预览后将 `FMM_SITE` 设为该预览的回环来源，再执行 `node client/tests/arcade-browser.mjs`、`node client/tests/room-invites-browser.mjs`。牌桌和观战测试另需 `FMM_MJ_USERS`、`FMM_MJ_PASSWORD` 与 `FMM_DDZ_USERS`、`FMM_DDZ_PASSWORD`。用户名列表分别为四个和三个英文逗号分隔的不同临时账号。不要在实际玩家库中执行。

## 手动发布

仅发布 `multiplayer-web`。关闭推送触发器，先执行[发布规范](../AGENTS.md)的测试和远端核验。用工作树外的配置提供 `FMM_WEB_ORIGIN`、`FMM_WEB_WORKER_NAME` 和 `FMM_API_ORIGIN`，使用自己的 Cloudflare 登录环境。站点与 API 使用不同来源，服务端明确允许站点来源。

- `npm run deploy:multiplayer -- --dry-run` 检查 Git、重建并生成本地配置，不上传或访问站点。
- `npm run deploy:multiplayer -- --verify-only` 只读比对已有页面、CSP、清单和五个资源包。
- 只有在明确获准时运行 `npm run deploy:multiplayer`。工具在上传前再次确认分支、提交与干净工作区，随后检查实际文件。一旦失败应停止并保留上个已核验版本。不要用本地开发入口部署。

单机与联机各自构建。联机发布物仅为 `tmp/workers/multiplayer`，不包含另外构建的单机文件。
