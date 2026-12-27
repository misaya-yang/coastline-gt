# 针峰山口融雪沟与雪防设施

融雪沟、涵口、雪桥、残雪和南麓挡肩为 Coastline GT 原创建模。网格以游戏主线路和现有可见地面为基准。构件尺寸用于游戏场景，照片提供材质、地貌和构件分布参考。

- Lautaret 山口 RD 1091 照片由 Florian Pépellin 拍摄，CC BY-SA 4.0。用于观察道路边沟、坡脚和高山通道的关系。照片像素未编入资产。[来源与许可](https://commons.wikimedia.org/wiki/File:RD_1091_menant_au_col_du_Lautaret_(septembre_2024).JPG)
- 瑞士 WSL 雪崩研究所页面上的 Valais 雪桥照片由 Stefan Margreth 拍摄。参考错列钢雪桥、细跨横梁和斜支撑，另建针峰山口构件。照片与图纸未编入资产。[SLF 结构防护照片与说明](https://www.slf.ch/en/avalanches/avalanche-protection/structural-avalanche-protection/)
- 岩石表面共享已经装入针峰山口的 `bedrock-albedo.webp` 和 `bedrock-normal.webp`。原扫描由 Greg Zaal 拍摄、Dario Barresi 处理，Poly Haven 按 CC0 发布。原有打包脚本把颜色调至灰色岩面，重建法线蓝通道。本模块重用该材质对象和现有贴图。[Rock Face 来源](https://polyhaven.com/a/rock_face) · [区域素材记录](regions/README.md) · [既有打包脚本](../../tools/pack-v9-cliff.py)

## 石灰岩、复理石与返程坡脚

Coastline GT 新建进山口、北发夹弯、上部冰斗、东壁长线和回程的分段岩床、干砌墙及南侧牧场排水口。地层断面区别厚层浅色灰岩和较薄的暗色复理石。坠落块体安放到实际坡脚，崩积物和返程草带复用已有的地面模型与纹理。既有 Mountainside 模型用于较大的出露岩体。高档在近处使用原有高精度网格，低档继续使用简化网格与材质。[扫描作者、许可和压缩记录](alpine-outcrops/sources.json)

地质联系参考意法科蒂安阿尔卑斯地质公园的 Galibier 说明，重点是厚层灰岩崖脚的坡积和较软的中间岩性。参考图片与剖面未打包。测区和远山仍沿用 IGN LiDAR HD（Licence Ouverte 2.0）。[Galibier 地质说明](https://geoparc-alpescottiennes.org/fr/galibier) · [测绘范围及署名](alpine-survey-CREDITS.md)

参考了 Florian Pépellin 的 Galibier 路边照片（CC BY-SA 4.0）、Cols Cyclisme 北坡图库中的谷地照片，以及 Britanicus100 的 Pic Blanc 路线摄影。灰岩陡壁、松散岩屑与草甸的尺度按这些照片检查。游戏使用 Coastline GT 原创挡墙、廊内电缆及木屋细节，照片像素未编入资产。[南坡照片及许可](https://commons.wikimedia.org/wiki/File:Col_du_Galibier_depuis_la_route_c%C3%B4t%C3%A9_Hautes-Alpes_(septembre_2024).JPG) · [北坡谷地](https://photos.cols-cyclisme.com/28193.jpg) · [Pic Blanc 图集](https://www.altituderando.com/spip.php?id_rando=10355&page=album-photo)

大环线的北坡、风口、第二鞍部及冰碛谷地增加了 Coastline GT 原创的破裂石英岩、薄层复理石、冰碛与小型残雪。低处背风林分沿等高线成簇，高处使用贴地的垫状灌丛和稀疏草，湿沟周围调整为更深的莎草色。雪纹与草纹重用现有贴图，较大的孤立崖石重用上列 CC0 扫描。原有道路、护栏和缆车保留原位置。

## 大环线道路坡脚

针峰大环线 5.1–5.3 km 鞍部和 7.9–8.0 km 回程使用 Coastline GT 原创的崩积前缘、碎岩、断续石衬排水肩和坡脚草甸。以渲染地面三角网为落地依据，低档减少剖面密度和草群数量。岩面复用同一份 Poly Haven Rock Face CC0 颜色及法线，植被复用本关已有草叶网格和贴图，来源见 [原草叶素材署名](SOURCES.md)。以地质公园资料分辨山口的灰色软层、草甸覆盖和碎石尺度，以 Florian Pépellin 的路边摄影参考路基和排水空间。照片仍只作参考。[Galibier 地质说明](https://geoparc-alpescottiennes.org/fr/galibier) · [Lautaret 道路摄影](https://commons.wikimedia.org/wiki/File:RD_1091_menant_au_col_du_Lautaret_(septembre_2024).JPG)

鞍部 5.25 km 的悬挑前缘以原 CC0 Mountainside 模型在实测上坡重新落座，近塔谷侧的二级混凝土台基及锚固是 Coastline GT 原创。塔身沿用原独立安装点，索轮保留在原标高。基座按可见地面采样，复用已署名的 Rock Face 颜色纹理。

针峰长线的回程谷地与背风坡近树林使用原创树干、枝杈和群落布局。新增碎岩坡脚、融雪边缘和草甸仍以既有游戏地形落地。重组的针叶和树皮照片见[山口近景林线署名](alpine-biome/CREDITS.md)。

山口长线的冰碛台阶、冲蚀沟、庇护所台地与碎石步道为 Coastline GT 原创。前山褶皱以既有渲染地形及已署名的 Rock Face 扫描衔接。庇护所重用针峰的板岩屋顶、落叶松板墙和干砌石基座，冻融石坡的林带重用已署名的云杉和落叶松几何及两档针叶材质。低档按林带减少实例，台阶使用较疏的采样网格。

## 山口清雪断面

Coastline GT 在 Blender 中制作了五种冰雪断面，包含掏蚀、沉积层和融化缺口。沿上部两处鞍部用道路样条和地形高度重新放样，避开防雪廊和可驾驶路肩。经典线主路海拔较低，不放置连续高雪堆。材质复用已有针峰山口的 `alpine2-albedo.webp` 与 `alpine2-relief.webp`。参考了 [La Grave 的 Galibier 公路实景](https://www.hautesvallees.com/la-grave/decouvrir/le-pays-de-la-meije/cols-du-lautaret-et-du-galibier/) 的通道尺度和积雪分布。没有使用照片像素。

执行 `blender -b --factory-startup --python tools/alpine-cirques/firn-cut.py -- /tmp/firn` 可再生原生 Blender 场景、GLB 和网页使用的厘米精度剖面系数。追加 `--reuse /tmp/firn/firn.blend` 可重烘保持横断面拓扑的编辑稿。

## 经典线旧石坎与融雪便道

两条分支的[线路](../track/choices/alpine.mjs)、[山侧切坡、干砌石墙、融雪涵口和索道基础](choices/alpine.mjs)均由 Coastline GT 原创建模，适用本项目许可。模型使用本地测区的可见三角面定位，复用上文的 Blender 冰雪断面和[破裂石灰岩几何](alpine-schist/CREDITS.md)。上行线按旧路基重新放样挡墙，下行线只在背阴处保留小块积雪，冰斗覆面按两条新路的实际标高局部下切。

灰岩切面重用 Dario Barresi 与 Rico Cilliers 的 [Mountainside 扫描窗口及 PBR](alpine-strata/CREDITS.md)，按新切坡重新投射起伏，保留原始 UV。其余岩面沿用上文 Greg Zaal 与 Dario Barresi 的 Rock Face，均为 Poly Haven CC0。地势沿用 [IGN Galibier 测区](alpine-survey-CREDITS.md)（Licence Ouverte 2.0）。未新增外部下载。
