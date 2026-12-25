# 客户端开发指南

先检查分支、工作树、暂存区和 [README](README.md)。每个分支只维护本层职责。不要把个人部署配置、实验笔记、原始截图、日志、构建物、账号、密钥或服务器地址加入 Git。保留许可与第三方声明。使用 GitHub noreply 邮箱，提交前审阅暂存差异、历史和未跟踪文件。

## 分支与接口

- `main` 负责地图、人物、互动、烟花、相机、触控和通用渲染。`preview` 合入主干后验证调试构建。两个分支均可完全离线运行。不要引用联机或原生模块。
- 将主干合入 `multiplayer-base`，通过 `src/hooks.ts` 接入场景。协议、房间、登录、限流提示及四款小游戏先在共享分支实现，随版本同步到 `multiplayer-web` 和 `multiplayer-app`。不要将服务端权威判定改为客户端判定。
- 网页固定地址和网页账号存储属于 `multiplayer-web`。自定义服务器、多账号、模式切换先在 `multiplayer-app` 实现，再合入 `multiplayer-win` 与 `multiplayer-android`。平台专属能力仅由各自平台实现。
- 协议以[服务端仓库](https://github.com/patrick-0079/fmm-2027-new-year-server)为准。修改时同时验证协议样本、道具编号、目录摘要和跨仓库联机。禁止把另一仓库或兄弟工作树写成编译依赖。

## 验证和发布

1. 使用锁文件执行 `npm ci`。运行 `npm test` 和 `npm run build`。修改单机入口时增加 `npm run build:offline`、`npm run test:offline`、`npm run test:release`。检查键盘、鼠标、触控、存档和跨年表现。
2. 涉及联机时再运行 `npm run test:multiplayer`、`npm run build:multiplayer` 和对应分支的集成测试。只使用本地临时账号与独立数据库。涉及原生层时验证真实运行时、离线进入、切后台、恢复与退出。
3. 严格手动发布。单机正式站用 `main`，预览站用 `preview`，联机站用 `multiplayer-web`，Windows 和 Android 分别用 `multiplayer-win` 和 `multiplayer-android`。禁止从旧联机分支或通用分支部署。
4. 只在取得明确发布指令后发布。测试通过、提交、推送，在目标分支执行 `git ls-remote origin refs/heads/<分支名>`，与 `git rev-parse HEAD` 逐字比较，确认 `git status --porcelain` 为空。只用已核验提交重新构建，上传前再核对。任一步失败即停止。核对发布后版本并保留回退产物。推送源码不触发部署。

## 联机公共层

修改前先读 [client/README.md](client/README.md)。网页固定目标与网页存储、应用列表与系统桥接分别留在下游。仅在共享层定义能力接口。通过相同的认证、二进制编解码和重连逻辑接入服务端。不要记录口令、登录响应、票据和恢复凭证。检查旧版可选响应头、拒绝不兼容版本的提示和退出时的资源释放。

跨仓库合并时，逐文件比较 protocol/，执行 test:server 并用同一服务端重新运行双人浏览器回归。需要更新测试样本时从独立服务端同步，避免编译阶段访问兄弟仓库。上游合并后同时验证独立单机和联机产物。

应用层另读 [app/AGENTS.md](app/AGENTS.md)。仅从 multiplayer-app 向原生分支合入共享界面与存储变更。原生代码与平台测试分别位于 desktop/ 和 android/。

## Android

先读 [android/AGENTS.md](android/AGENTS.md)。除通用测试外，按 [Android 说明](android/README.md)运行 npm run build:android、npm run check:android 和 npm run test:android。验证系统密钥库、冷启动、离线资源、触控、软键盘、旋转和系统返回。联网测试只使用本机临时服务器和模拟器，调试 APK 与设备日志留在工作树外。严禁在发布构建中启用调试工具或信任调试证书。
