# 远景纹理的 GPU 压缩

- `alpine-headwall.ktx2` 沿用法国 IGN LiDAR HD 生成的山坡坡度和沟脊曲率数据，许可 **Licence Ouverte 2.0**。转换保留四个线性数据通道与原像素尺寸，沿用北向行序。[针峰山口高程与署名](../alpine-survey-CREDITS.md)
- `ginestre-upland-crowns.ktx2.gz` 沿用 Coastline GT 自制远山阔叶冠模型的各向图集，素材来自 Rico Cilliers 的 **Tree Small 02** 和 Rico Cilliers、Rob Tuytel 的 **Pine Tree 01**，许可 **CC0**。转换保留 sRGB 与透明度，行序转换后与 WebP 在 WebGL 的坐标一致。[金雀花图集与署名](../ginestre-outcoast-CREDITS.md)

两张纹理用 [Khronos KTX Software v4.4.2](https://github.com/KhronosGroup/KTX-Software/releases/tag/v4.4.2) 编译为 ASTC 6×6 LDR KTX2，离线生成全部 mip。树冠文件外层使用 gzip，解压后的纹理仍按原生 ASTC 块上传。运行时按当前 WebGL 2 上下文确认支持，只有引用纹理的赛道选择对应压缩文件。无法加载压缩数据时读取原始 WebP。

```sh
python3 tools/terrain/bake-far-ktx.py --ktx /path/to/ktx
```

| 文件 | 像素尺寸 | 传输正文字节 | 原生 GPU mip 块字节 | RGBA8 mip 字节 |
|---|---:|---:|---:|---:|
| 针峰坡面 | 1216 × 1216 | 882,624 | 882,096 | 7,886,092 |
| 金雀花树冠 | 1024 × 512 | 119,995 | 314,992 | 2,796,204 |

KTX2 文件字段与 mip 层按照 [Khronos KTX 2.0 规范](https://github.khronos.org/KTX-Specification/ktxspec.v2.html)。
