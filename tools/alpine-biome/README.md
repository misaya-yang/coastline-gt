# 重建针峰近景冷杉、云杉与落叶松

运行 `pack-textures.py` 需要 Pillow。传 `--fetch` 时只取得已署名的五张 CC0 摄影贴图并校验供应商摘要。有原图缓存时省略 `--fetch`，重建完全离线。建模数据来自 `alpine-valley-stand.mjs`，素材位置和地表高度均由实际路线采样。

```sh
python3 tools/alpine-biome/pack-textures.py /tmp/coast-alpine-cc0 --fetch
node tools/alpine-biome/export-meshes.mjs > /tmp/coast-alpine-meshes.json
blender --background --python-exit-code 1 --python tools/alpine-biome/bake.py -- /tmp/coast-alpine-meshes.json tools/alpine-biome/rebuild
node tests/regression/v98/test-v98-alpine-valley-stand.mjs
```

Blender 文件中的近远树型按组排列，颜色和法线贴图已打包。GLB 可用于其他编辑器。游戏按可见距离切换两套独立的三角网，续航档只下载远网格、远枝叶和共用树皮。北垭口的三种冷杉搀入不同高度的落叶松和矮株，分别沿背风侧沟与坡积下缘分布，按烘焙后的实际地形落脚。GLB 与可选本地 Blender 工作文件写入重建目录，网站从 `assets/terrain/alpine-biome/` 读取压缩的几何与贴图。游戏和资料都使用[同一份来源记录](../../assets/terrain/alpine-biome/CREDITS.md)。

高档的冷杉、云杉及幼株从 `assets/terrain/woodland-v98/` 读取已有的 `fir-laterals.webp` 和 `fir-sprays-normal.webp`。落叶松保留开放的短枝图集。若仅重建树型，可直接从导出网格的第二条命令开始。远谷剪影由同一株的分枝种子生成，按既定枝序省略内部枝层。长线幼林在 `assets/terrain/alpine-regeneration.mjs` 中按实际坡面和建筑净空布置，地面高度变化后无需重新烘焙树木。

另有三种回程阔叶冠形。高、低两档共用同一套主干、中枝和叶片架构，低档减少根枝几何、周向截面与叶片面数，保留主要冠幅。以下重建使用仓内现成 CC0 图集，不需要下载。

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python tools/alpine-biome/bake-broadleaf.py -- tools/alpine-biome/rebuild/alpine-broadleaf.blend
node tests/regression/v98/test-v98-alpine-mixed-stand.mjs
```
