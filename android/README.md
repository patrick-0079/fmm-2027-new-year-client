# 芙芙的跨年夜 · Android

在设备内启动单机花园，或用自建服务器提供的账号联机。游戏引擎、八个区域的场景包和两套中文字体子集随应用提供。在启动页点「关于游戏」，展开「许可与第三方组件」即可离线阅读两份字体许可。参阅[游园指南](../docs/play.md)、[应用与账号](../app/README.md)和[平台开发规范](AGENTS.md)。

横屏点地图，选择「相册书屋」，开启指引。进书屋捡起立体书，再打开一次就能进入书中。点红丝带书签可以回到翻书时的出发地。游园册中每件纪念品都有线索，完成一页后可合成玩具。小屏上可点「…」展开工具栏。

## 系统与开发环境

- 目标设备为 Android 10 或以上版本，支持 OpenGL ES 3.0、WebGL 2、现代 WebView、WebAssembly 和 Web Message Listener。旧版系统仍需更新 Android 系统 WebView。推荐启用系统自动旋转，横屏游玩。
- 在仓库根目录使用 Node.js 24.12+、完整 JDK 21、Gradle 9.8.2。设置 JAVA_HOME 和 ANDROID_HOME，把 gradle 与 adb 加到 PATH。安装 Android SDK Platform 36、Build Tools 36.0.0 和 37.0.0、Platform Tools。初次 Gradle 构建需要访问 Google Maven 和 Maven Central。
- Android Gradle Plugin 9.4.0 和 AndroidX WebKit 1.18.0 在项目中固定版本。版本名来自 [client/package.json](../client/package.json)。[构建脚本](app/build.gradle) 按主版本 × 10000 加次版本 × 100 加修订号生成递增版本号，后两段分别限两位。

## 构建

```bash
npm ci
npm run build:android
npm run check:android
```

第一步安装游戏工具。第二步编译应用公共层、校验场景包并生成 `android/app/build/outputs/apk/debug/app-debug.apk`。第三步运行 JVM 单元测试和 Android Lint。也可在完成 `npm run build:app` 后，用 Android Studio 打开本目录。修改 TypeScript 或资源后重新构建应用公共层。

调试包使用独立包名 `org.fmm.garden2027.debug`，可被调试工具检查。仅在开发设备上使用临时账号。正式应用包名为 `org.fmm.garden2027`。正式签名与应用商店发布由维护者单独进行。不要共享调试签名或用户数据目录。

## 应用内更新

在启动页点「检查更新」，也可以开启每天首次启动检查。未开启时不会自动发起检查。下载对象为固定仓库的稳定版。下载和安装分开确认。下载中关闭对话框会取消下载并删除未完成的文件。断网仍可单机游玩。

[更新服务](app/src/main/java/org/fmm/garden2027/GardenUpdater.java) 将 APK 下载到应用的私有缓存，校验长度、SHA-256、包名、版本和已有安装的签名。确认安装前再检查一次。系统需要授权时，点「打开设置」只进入本应用的安装来源设置，返回后再确认。系统安装程序只获得该 APK 的临时读取权限。调试包与正式包身份不同，无法互相覆盖。

2.0.0 及以前没有此入口，请从项目发布页手动下载新版覆盖安装。联机登录取决于协议、目录和雪场数据的兼容性，升级前请同时核对自建服务。

## 测试模拟器

准备一台单独的手机模拟器，启用硬件图形加速、触控、屏幕键盘和自动旋转。以下 PowerShell 示例使用本机 ADB，先用 `adb devices` 找到测试设备，把序列号替换成该模拟器编号。

```powershell
$env:ANDROID_SERIAL = 'emulator-5554'
adb -s $env:ANDROID_SERIAL install -r -t android/app/build/outputs/apk/debug/app-debug.apk
npm run test:android
```

首次全屏可能看到 Android 的系统说明，确认后再开始。默认验证竖屏启动、横屏切换、密钥库、相册写入、前后台、双指移动与跳跃、离线启动和退出。还会在 WebView 内核对八区资源摘要、字体加载和许可，打开地图指引和游园册。脚本只接受模拟器，启动时重启调试进程，会保存测试图片、改变模拟器方向并在本机记录测试画面。

联机验证需单独启动协议为 `fmm-v7`、场景目录与本分支一致的回环服务，允许来源 `https://appassets.androidplatform.net`。这是应用内的资源来源。按[账号测试说明](../app/README.md)设置临时凭据变量，用空白调试配置执行以下命令。仅在需要测试的端口上做设备转发，结束后解除。

```powershell
$env:FMM_API_ORIGIN = 'http://127.0.0.1:15790'
adb -s $env:ANDROID_SERIAL reverse tcp:15790 tcp:15790
try { npm run test:android } finally { adb -s $env:ANDROID_SERIAL reverse --remove tcp:15790 }
```

此模式会测试登录、退出、账号选择、隔离、进程重启与清除。测试使用 `FMM_TEST_A` 和 `FMM_PASS_A`，提供 B 组变量还会验证多账号。不要在有个人存档的设备上运行。重测前检查上次测试是否已移除临时服务器。

## 操作与隐私

- 在花园点游戏设置右上方的「触控布局」，拖动摇杆、「蹲」、跳跃、「用」和「互动」。联机时切换到「雪球对战」可单独移动摇杆、潜行、跳跃和投掷。选中控件后可调整大小和透明度。「左右互换」会翻转当前布局。点「保存」应用修改，系统返回键会放弃尚未保存的修改。
- 拖动空白处转向。点设置可返回启动页。系统返回键先关闭当前面板，再提示返回或退出。切到后台会暂停本机画面，联机活动仍按服务端时间推进。
- 应用通过 [LocalSite](app/src/main/java/org/fmm/garden2027/LocalSite.java) 只读加载随包的页面和场景。禁止网页直接读取文件、打开外部窗口和跳转。系统命令只来自指定主文档。业务连接要求 HTTPS 和 WSS，设备本机调试可使用 127.0.0.1 或 localhost。
- Android Keystore 管理不可导出的设备密钥。勾选记住密码后，账号标签与登录记录由 AES-GCM 分别保护。本机数据不参与应用备份。移除账号不会删除服务器角色。
- 按快门后会自动通过 MediaStore 把 PNG 写入系统相册 `Pictures/芙芙的跨年夜`，无需读取整个相册。不同游戏账号共用这个相簿。删除游戏内照片不会删除系统副本。
- 如果自动保存失败，可在游戏内相册选择「导出 PNG」重试。卸载或清除应用数据前请先确认系统相册中已有需要的照片。
