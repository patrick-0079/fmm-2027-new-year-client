# 第三方声明

游戏使用 [Three.js](https://github.com/mrdoob/three.js) 0.187.0，采用 MIT 许可。构建依赖、平台可选包和测试依赖的精确版本及许可见 [package-lock.json](package-lock.json)。

游戏中的 Starbay Script 和 Starbay Round 是为游戏裁剪并重新命名的 WOFF2 字体，分别源自[霞鹜文楷](public/starbay-script-OFL.txt)和 [Resource Han Rounded](public/starbay-round-OFL.txt)。两者均遵循 SIL Open Font License 1.1，分发时须一并保留两份字体授权。源版本及生成方法见[字体说明](src/fonts/README.md)。

联机分支还使用 @msgpack/msgpack 3.1.3（ISC）、@serenity-kit/opaque 1.1.0（MIT），测试驱动使用 ws（MIT）。Windows 与 Android 的平台依赖见相应分支。第三方组件不受本项目 MITNC 附加限制约束。

Vite 在发布构建中输出 third-party-licenses.md。离线单文件在 licenses 模板内附带许可。分发时保留自有代码的 LICENSE 及所有适用的上游版权、许可与声明。

## Windows

[Electron](https://github.com/electron/electron) 45.8.2 使用 MIT 许可。便携目录保留 Electron 的 LICENSE、Chromium 的 LICENSES.chromium.html、游戏许可和浏览器组件声明。打包工具 [Electron Packager](https://github.com/electron/packager) 20.3.1 使用 BSD-2-Clause，[resvg-js](https://github.com/yisibl/resvg-js) 2.6.2 使用 MPL-2.0。两者仅用于本机构建，完整工具依赖见 [desktop/package-lock.json](desktop/package-lock.json)。
