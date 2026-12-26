# 星湾字体

游戏附带两个重新命名的 WOFF2 字符子集，均以 SIL Open Font License 1.1 单独许可，游戏源码的许可证不改变字体的许可。发布物须保留两份授权文件。离线单文件会把它们一起嵌入页面。

| 用途 | 源文件及版本 | 授权文件 |
| --- | --- | --- |
| 手写路牌、书页和信笺 | [LXGW WenKai Medium 1.530](https://github.com/lxgw/LxgwWenKai/releases/tag/v1.530) | [OFL](../../public/starbay-script-OFL.txt) |
| 正文和控件 | [Resource Han Rounded CN Medium 0.990](https://github.com/CyanoHao/Resource-Han-Rounded/releases/tag/v0.990) | [OFL](../../public/starbay-round-OFL.txt) |

仓库只保存裁剪结果。正常启动和构建不需要 Python，也不会从外部站点加载字体。若增加一批新的简体中文文案，使用 fonttools 的 woff 扩展和下列原版 TTF，从仓库根目录重建。没有收录的生僻字、姓名会使用系统回退字体。

```sh
python scripts/subset-fonts.py path/to/LXGWWenKai-Medium.ttf path/to/ResourceHanRoundedCN-Medium.ttf
```

原始文件的 SHA-256 按上述顺序为

```
f4b8a34d1f838fe411540cb7c97b1c384ac9738a876c4104500bc42508b2312a
b2ec1727fbc04b70255db6cb71be0eca3b7a7167ef11655059c5576cc920143f
```
