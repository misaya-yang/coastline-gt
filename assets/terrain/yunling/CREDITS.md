# 云岭峡谷穿越

Coastline GT 原创主路、三条汇合支路和一条望雪台尽头支路。路程和坡度由 [XYZ 线位](../../track/yunling/route.mjs)及游戏曲线决定。河名、路线、河床、吊谷湖、道路工程、山口及林带均为虚构设计。工程原创部分沿用仓库的 PolyForm Strict 许可。下列第三方数据保留各自授权。

## 高程、地层和树木

- 2026-12-26 取用 [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 的云南德钦梅里雪山一带 25 张 Terrarium 高程瓦片。鸣谢 NASA、NGA、USGS 的 [SRTM 公有领域高程](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-shuttle-radar-topography-mission-srtm)与 Mapzen 制作的瓦片。使用遵循 [Tilezen 数据源与署名说明](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。原始 URL 与 SHA-256 见[重建清单](../../../tools/yunling/tiles.json)。原始测绘机构未参与游戏设计。游戏将测高格旋转后压缩到约 4.35 游戏米每采样格，并用独立垂直比例表示雪峰。低地根据全部公路的工程标高切填，Blender 叠加倾斜岩层、节理和融雪地表。没有直接使用卫星照片。山体参考[德钦雪峰实景](https://commons.wikimedia.org/wiki/File:Meili_Snow_Mountain,_Deqin_County,_Yunnan_(cropped).jpg)的层次，仅作视觉对照。
- 以下摄影、扫描几何与地表原件来自 Poly Haven，均按 [CC0 1.0](https://polyhaven.com/license) 使用。本图复用项目已有运行时派生物。Rob Tuytel、Rico Cilliers 的 [Coastal Cliff 01](../scanned-outcrops/CREDITS.md) 用于三类露岩。扫描体的侧缘、冠部和岩脚按实际坡面三角形嵌入，保留原始 UV，重算法线并调整岩色。Greg Zaal 和 Jenelle van Heerden 的 [Namaqualand Rocks 01](../mesa-outcrops/CREDITS.md) 用于河滩与坡脚碎石。
- 地面结合 Charlotte Baglioni 的 Withered Grass、Greg Zaal 和 Dario Barresi 的 Rock Face、Rob Tuytel 的 Aerial Rocks 02。按地貌应用三平面投影、草场和裸岩混合、积雪保留、树冠遮蔽与雨湿粗糙度。[原始表面](../regions/SOURCES.json)及[大尺度坡面](../regions/AERIAL-SOURCES.json)保留来源和散列。
- 林带使用 [Rob Tuytel 与 Rico Cilliers 的 Fir Tree 01、Rico Cilliers 的 Tree Small 02](../alpine-biome/CREDITS.md) 枝叶与树皮。树干、枝杈与树冠为项目既有 Blender 模型，新增云岭坡向、林龄及河岸栽植规则和远景树冠简化。路边草丛沿用[本项目原创 Blender 草本](../bayin/vegetation/CREDITS.md)，根据落点坡度、海拔与湿度重新分布。
- 晴空复用 Greg Zaal、Jarod Guest 的 Kloofendal 48d Partly Cloudy，雨云使用 Sergej Majboroda、Jarod Guest 的 Overcast Soil，见[天空光照原件](../../lighting/sky/CREDITS.md)。地形、可见天空与车身反射在浏览器中实时渲染。
- 云岭新增支路路面、路肩和防护栏为 Coastline GT 运行时原创网格。复用已署名的 [Asphalt 01、Gravel Floor 02 和护栏原件](../../road/CREDITS.md)所制的 basalt-albedo、basalt-normal、shoulder-gravel 及 [Rocky Gravel](../regions/SOURCES.json) 所制的 bayin2 扫描层。Rocky Gravel 由 Dimitrios Savva 拍摄、Dario Barresi 处理。未新增第三方路面原件。

## 重建

在仓库根目录按顺序执行。需要 Node.js、Python 3、NumPy、SciPy、Pillow 和 Blender。首次取瓦片可用下列命令，已有瓦片可去掉 `--fetch`，校验仍会执行。脚本读取完整游戏线位，主路或任一支路改线后需重建两档。

```sh
python3 tools/yunling/survey.py /tmp/yunling-source --fetch
blender --background --factory-startup -P tools/yunling/sculpt.py -- /tmp/yunling-source
node tests/regression/v98/test-v98-yunling-landform.mjs
```

Blender 5.3.1 生成的可编辑 `yunling.blend` 留在指定工作目录。工程采用米制、Z 向上，保存测量基础形态、可编辑岩层形态键和四个地表属性。网页只读取所选档位的 Y 向上网格。每档几何按区块共享顶点、以三角形索引划分可见区域。原始瓦片及 Blender 源不随页面发送。

| 运行时文件 | SHA-256 |
| --- | --- |
| basin.bin.gz | b104d74ee9ea7cc908768b12091d7486e3b0761f5b8f621666fbfdfddf70ce29 |
| basin-low.bin.gz | a1c7ec987e3e2e1194ae667888cde0399542e168f2869ef38353d2ce5b9ddb64 |
