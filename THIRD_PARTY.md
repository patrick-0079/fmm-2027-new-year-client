# 第三方声明

游戏使用 [Three.js](https://github.com/mrdoob/three.js) 0.187.0，采用 MIT 许可。构建依赖、平台可选包和测试依赖的精确版本及许可见 [package-lock.json](package-lock.json)。

游戏中的 Starbay Script 和 Starbay Round 是为游戏裁剪并重新命名的 WOFF2 字体，分别源自[霞鹜文楷](public/starbay-script-OFL.txt)和 [Resource Han Rounded](public/starbay-round-OFL.txt)。两者均遵循 SIL Open Font License 1.1，分发时须一并保留两份字体授权。源版本及生成方法见[字体说明](src/fonts/README.md)。

联机分支还使用 @msgpack/msgpack 3.1.3（ISC）、@serenity-kit/opaque 1.1.0（MIT），测试驱动使用 ws（MIT）。Windows 与 Android 的平台依赖见相应分支。第三方组件不受本项目 MITNC 附加限制约束。

Vite 在发布构建中输出 third-party-licenses.md。离线单文件在 licenses 模板内附带许可。分发时保留自有代码的 LICENSE 及所有适用的上游版权、许可与声明。

## Android

AndroidX WebKit 1.18.0、AndroidX 注解、Core、Lifecycle、Collection 与 VersionedParcelable 由 Android Open Source Project 及其贡献者维护。Kotlin 标准库 2.2.10、JetBrains Annotations 13.0 由 JetBrains 及贡献者维护。JSpecify 1.0.0 由 JSpecify 贡献者维护。以上组件适用 [Apache License 2.0](android/LICENSE-APACHE-2.0.txt)，许可文本随应用打包。

使用 Gradle 的 :app:dependencies --configuration releaseRuntimeClasspath 核查随附组件。[构建脚本](android/app/build.gradle)中的 JUnit 4.13.2 仅供单元测试，采用 EPL-1.0。WebView 由设备系统提供。
