# 重建针峰避难所至缆车上盘

用 `assets/terrain/alpine-outcrops/sources.json` 中 `source` 清单的前两项，把 `mountainside_1k.gltf` 与 `mountainside.bin` 放入本地 `SCAN_CACHE`。Blender 校验摘要后读取原始顶点、拓扑和 UV。仓内已包括贴图，无需重新下载。

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python tools/alpine-strata/bake.py -- "$SCAN_CACHE" tools/alpine-strata/rebuild/refuge-strata.blend
node tests/regression/v98/test-v98-alpine-strata.mjs
```

两套可编辑几何按围岩接触、裂缝、薄层和风化面分别成组。颜色、法线与粗糙度均来自实拍。`bake.py` 将六个窗口生成网站专用高低网格。运行时按同一 [Blender 地貌](../alpine-cirques/README.md) 的可视高度沿切坡下埋裁边。`assets/terrain/alpine-strata/loader.mjs` 保存各岩面的位置、倾角和露出厚度。坡脚融雪、角砾和群落使用同一个高程面，既有道路、维护建筑及缆车基础沿用原数据。

[署名与修改说明](../../assets/terrain/alpine-strata/CREDITS.md)
