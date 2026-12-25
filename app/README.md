# 应用平台接口

应用由一个受信任的本地页面和平台能力组成。共享层通过 [platform.ts](platform.ts) 描述窗口、全屏、触屏、存档、照片导出、凭据保护与系统事件。平台不能在加载远程页面时保持此消息通道。Windows 与 Android 分别维护自己的原生代码。

`Device` 为游戏引擎提供独立的存档上下文。`ServerList` 以来源为标识，`Accounts` 为每个来源和玩家选择凭据存储。`NativePort` 接收有限的命令集，并提供可撤销的事件订阅。应用本体使用[公共启动接口](../client/src/platform/launch.ts)，原生层不接管联网或玩法裁决。
