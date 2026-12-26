# 联机开发手册

共享代码位于本目录，单机引擎位于 `src/`。所有 npm 命令从仓库根目录执行。Node.js 24.12 或更新版本直接运行带可擦除类型的协议测试。服务端独立构建，浏览器不需要从服务端下载脚本。

## 本机开发

1. 依照[服务端快速启动](https://github.com/patrick-0079/fmm-2027-new-year-server#readme)创建临时玩家、设置允许来源 `http://127.0.0.1:4390` 并监听回环。不要使用实际玩家账号测试。
2. `npm ci` 安装根项目和客户端工作区的依赖。`npm run dev:multiplayer` 启动本地入口。默认开发服务是 `http://127.0.0.1:15790`。需要更改时，在启动前设置 `FMM_API_ORIGIN`。自建远程服务须用 HTTPS，只允许指定来源。
3. `npm test` 和 `npm run build` 验证单机核心。`npm run test:multiplayer` 检查消息、样本、游戏逻辑和场景目录。`npm run build:multiplayer` 生成 `tmp/workers/multiplayer`。联机开发入口不提供持久凭据，正式网页由网页分支提供。
4. 在回环服务已就绪、4390 端口空闲时用 `npm run test:client` 验证版本拒绝和登录前探测。通过进程环境提供 `FMM_TEST_A`、`FMM_PASS_A` 可增加实际入场、F3 和退出检查。浏览器测试需要 Edge 或 Playwright Chromium。

## 模块边界

| 路径 | 负责内容 |
| --- | --- |
| [启动和平台](src/platform/) | 模式、服务器来源、凭据、存档与退出接口 |
| [网络](src/network/) | 地址规范化、匿名兼容性检查、会话和一次性入场票 |
| [认证](src/auth/) | OPAQUE 登录证明，用户主动保存，收到欢迎帧后写入 |
| [协议](src/protocol/) | CRC、二进制、压缩帧、图案编码和道具索引 |
| [会话](src/session/) | 场景同步、重连预算、离线座位和房间资源释放 |
| [联机入口](src/multiplayer.ts) | 延迟启动游戏、暂停、重连和注销 |
| [活动大厅](src/arcade/) 与 [公共游戏](src/games/) | 邀请、观战、暂停和通用交互 |
| [麻将](src/mahjong/) · [斗地主](src/doudizhu/) · [星愿大富翁](src/property/) · [雪球](src/snow/) | 本地输入和画面，结算与隐藏信息由服务端裁决 |

登录前仅发送无凭据的 HEAD 探测。协议号必须一致。服务端提供数据摘要时，摘要也必须一致。星湾需要 v6 服务端，遇到旧版会在登录前提示更新。令牌与恢复凭证只在内存中使用，退出时关闭房间并撤销会话。

在花园中点在线人数打开玩家列表，点「网络状态」查看连接和帧率，再点面板收起。使用键盘时，默认按住 Tab 查看玩家，按 F3 切换网络状态。联机版不提供单机调试面板。小游戏的首次教学和手册会按当前输入方式展示触屏手势或已绑定的按键。

## 跨仓库联调

服务端维护 [protocol](../protocol/README.md)。客户端核验版本、编号顺序、控制帧和场景摘要。游戏数据变化后先用 `node client/tools/catalog.mjs` 在本地生成候选目录，与服务端核对并修改规范与样本，再同步整个目录。不要只改一边的摘要。

在 Linux 上先在服务端运行 `cargo build --release --locked`。再在客户端运行以下命令，将第二个路径替换为可信的服务端源码目录。

```bash
npm run test:server -- /path/to/server --compare-only
npm run test:server -- /path/to/server
```

前者只比较协议目录和数据，适用于所有平台。后者还会运行该目录的程序，创建一次性数据库和两个合成账号，验证真实登录、双人互见、私有字段隔离、离开与注销。使用自定义 Cargo 产物目录时可追加可执行文件路径。测试不连接已有游戏实例。
