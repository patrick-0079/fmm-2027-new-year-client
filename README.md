# 芙芙的跨年夜 · 联机公共模块

一场可以离线游玩的三维跨年夜游。沿运河走到海湾广场，从游乐园坐缆车上山，穿过玻璃海廊，或在相册书屋捡起一本会展开的立体书。按 G 看地图，按 End 翻游园册，找齐藏品、完成挑战，亲手组装七件会动的玩具。按 B 打开背包，选「游园道具」就能找到藏品、玩具和奇异烟花。场景、角色和烟花由 TypeScript 与 Three.js 在本机渲染。

## 下载客户端

[Android 10 及以上 · APK](https://github.com/patrick-0079/fmm-2027-new-year-client/releases/download/v2.1.2-main/FMM-Garden-2.1.2-android.apk)　·　[Windows x64 · MSI](https://github.com/patrick-0079/fmm-2027-new-year-client/releases/download/v2.1.2-main/FMM-Garden-2.1.2-windows-x64.msi)　·　[2.1.2 发布说明与 SHA-256 校验值](https://github.com/patrick-0079/fmm-2027-new-year-client/releases/tag/v2.1.2-main)

安装后可直接选择「单机游玩」。多人同游时，向管理员获取 HTTPS 服务器地址和个人账号，在联机入口添加服务器。两个客户端都需要支持 WebGL 2。Android 包使用项目正式密钥签名，Windows 安装包未做代码签名，下载后请对照发布页校验文件。

2.1.2 支持在「游戏设置 → 触控布局」中拖动按键，分别调整花园和雪球对战的布局。还修复了配饰佩戴、长椅入座和部分场景的镜头遮挡。

联机前请将客户端和服务器一起升级至 2.1.2。协议仍为 `fmm-v7`，新增的花地座位改变了游戏目录校验值。使用 2.1.1 或更早版本的玩家需要更新客户端。单机游玩不受影响。

Windows 安装向导可选择安装位置、桌面和开始菜单快捷方式。两端启动页均可检查更新，也可开启每天一次的启动检查。点击下载后，客户端会核对安装包，等你确认后才打开系统安装程序。

建议屏幕分辨率达到 1280 × 720。低于 720p 时，游戏会提示一次，关闭后可以继续游玩，部分界面可能显示不全。

## 运行联机开发入口

本分支共享登录、协议、场景、游戏房间和四款小游戏。面向玩家的入口分别在 `multiplayer-web` 和 `multiplayer-app`。在 Node.js 24.12+ 环境执行 `npm ci`，再用 `npm run dev:multiplayer` 启动开发入口。它连接本机回环服务，不保存密码。服务端创建账号和启动方法见[独立服务端](https://github.com/patrick-0079/fmm-2027-new-year-server#readme)。联机调试、协议校验和跨仓库测试见[联机开发手册](client/README.md)。

## 单机游玩

使用支持 WebGL 2 的现代浏览器和 Node.js 24.12 以上版本。在本分支执行以下命令。

```bash
npm ci
npm run dev
```

浏览器打开终端输出的回环地址。在设置中查看或修改按键。用 WASD 移动、空格跳跃、E 互动、Q 使用道具、P 切换相机，按 / 查看指南。触屏可使用虚拟摇杆和操作按钮。玩法详见[游园指南](docs/play.md)。

**离线游玩**　在完成依赖安装后执行 `npm run build:offline`，将 `artifacts/fmm-offline.html` 复制到离线设备，用浏览器打开即可。独立文件使用本地场景生成，不访问联机服务。存档和相册依赖浏览器的存储权限，移动文件、换浏览器或清除站点数据前请先导出照片。

## 选择版本

| 分支 | 负责内容 |
| --- | --- |
| [main](https://github.com/patrick-0079/fmm-2027-new-year-client/tree/main) | 单机正式版与游戏核心 |
| [preview](https://github.com/patrick-0079/fmm-2027-new-year-client/tree/preview) | 单机调试与预览构建 |
| [multiplayer-base](https://github.com/patrick-0079/fmm-2027-new-year-client/tree/multiplayer-base) | 联机协议、会话、小游戏和平台接口 |
| [multiplayer-web](https://github.com/patrick-0079/fmm-2027-new-year-client/tree/multiplayer-web) | 固定服务器的网页版 |
| [multiplayer-app](https://github.com/patrick-0079/fmm-2027-new-year-client/tree/multiplayer-app) | 单机和联机入口、自定义服务器与多账号 |
| [multiplayer-win](https://github.com/patrick-0079/fmm-2027-new-year-client/tree/multiplayer-win) | Windows 桌面客户端 |
| [multiplayer-android](https://github.com/patrick-0079/fmm-2027-new-year-client/tree/multiplayer-android) | Android 客户端 |

联机需要[独立服务器](https://github.com/patrick-0079/fmm-2027-new-year-server)和该服务器签发的账号。服务器负责存档、计分、房间、邀请与观战。`codex/multiplayer` 仅保留旧版过渡记录。

## 构建与验证

| 命令 | 结果 |
| --- | --- |
| `npm test` | 核心规则、输入、场景、资源与发布检查 |
| `npm run build` | 生成 `dist/`，含八个同源资源包、两份字体子集和依赖许可 |
| `npm run test:starbay` | 验证地标方位、书中三章、换档、游园册、合成与跨年观景 |
| `npm run test:touch` | 验证多指移动、背包拖放、取景、贺卡和触控后切回鼠标 |
| `npm run preview` | 在本机查看生产构建 |
| `npm run test:release` | 用浏览器验证正式版交互和调试隔离 |
| `npm run test:offline` | 对已生成的离线文件禁网启动并检查八个区域 |
| `npm run dev:debug` | 开发时启用调试面板 |
| `npm run build:site:preview` | 为预览分支生成带调试面板、限制索引的站点 |

浏览器测试在 Windows 优先使用 Edge，也可安装 Playwright Chromium。联机分支另提供 `npm run build:multiplayer`。单机正式构建不导入联机模块。扩展点见[游戏接口](docs/engine.md)和[事件与存档](docs/server-events.md)。

## 贡献与许可

先阅读 [AGENTS.md](AGENTS.md)。站点只允许[手动发布](docs/publishing.md)。请勿提交部署地址、凭据、真实存档或运行日志。

原创代码采用 [MITNC-1.0](LICENSE)，包含使用方限制。角色形象、概念图和第三方素材的权利归各自权利人。[依赖声明](THIRD_PARTY.md)与构建输出中的许可文件应随分发保留。
