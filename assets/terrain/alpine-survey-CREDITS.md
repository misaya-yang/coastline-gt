# 针峰山口高程、地被与岩坡

[局部岩床、冰碛地形和雪廊重建](alpine-schist/CREDITS.md)记录了可编辑 Blender 工程、细部岩材与生成方法。

- 地形数据来自 **法国 IGN LiDAR HD**。2026 年 12 月 22 日从 Géoplateforme 下载 Galibier 周边地面高程。原始请求以 Lambert-93 投影获取 22×22 公里范围内 2048×2048 的采样格，约 10.74 米每格。网格用公路周围原来的峰谷作配准，经过局部比例、海拔基准与公路过渡处理，输出为间隔 8 米的游戏格。游戏几何及其采样间距均由场景定义。许可为 **Licence Ouverte 2.0**。[IGN 数据与许可](https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd) · [高程请求](https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&STYLES=&CRS=EPSG%3A2154&BBOX=956350%2C6433945%2C978350%2C6455945&WIDTH=2048&HEIGHT=2048&FORMAT=image%2Fx-bil%3Bbits%3D32)
- **BD ORTHO® V2 / BD ORTHOHR® — IGN-F**。同日由 Géoplateforme 获取正射 RGB，由 IGN 开放授权。提取草地、残雪、岩屑及减去局部曝光后的纹理，按高程重采样为线性数据图集。删除大范围拍摄曝光变化，并弱化窄路和孤立异常色像素。颜色由游戏灯光重算。许可为 **Licence Ouverte 2.0**。[IGN 产品与许可](https://geoservices.ign.fr/bdortho) · [正射请求](https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG%3A3857&BBOX=695190.2200039935%2C5612867.013697605%2C729142.6646959418%2C5646745.480134832&WIDTH=2048&HEIGHT=2048&FORMAT=image%2Fjpeg)
- 岩层材质沿用 Greg Zaal 摄影、Dario Barresi 处理的 [Rock Face](https://polyhaven.com/a/rock_face)。残雪使用 Rob Tuytel 的 [Snow 02](https://polyhaven.com/a/snow_02) 漫反射、法线和粗糙度。草丛共用 Rico Cilliers 和 Rob Tuytel 的 [Grass Medium 01](https://polyhaven.com/a/grass_medium_01) 剪裁网格和照片贴图。均按 [CC0](https://polyhaven.com/license) 发布。[现有资产记录](regions/README.md) · [草和针叶署名](SOURCES.md)
- 近处崩塌坡的实扫岩面来自 Dario Barresi 摄影、Rico Cilliers 制作的 [Mountainside](https://polyhaven.com/a/mountainside)，CC0。保持采集的三轴比例与纹理坐标进行减面，将色彩与石灰岩坡过渡，通过坡面实高放置。高、低两档材质和几何按各自需求加载。[原始文件、尺寸和哈希](alpine-outcrops/sources.json) · [打包工具](../../tools/mesa-outcrops/pack.mjs)
- 碎石、草甸和林线是原创建模与分布。用 Wikimedia Commons 上 [Olaf Brandt（CC BY 4.0）](https://commons.wikimedia.org/wiki/File:Blick_auf_den_Col_du_Galibier.jpg) 的山口照片和 [官方雪害防护资料](https://www.slf.ch/en/avalanches/avalanche-protection/structural-avalanche-protection/) 研究坡度、露岩、碎石坡脚和错列雪桥。参考照片的像素未打包。

### 重建

车道以外的谷底按连续函数压缩原始测高值，保留低于游戏基准面的山脚起伏。高档的 `alpine-headwall.webp` 由上述 IGN LiDAR HD 原始高程生成，按 3 游戏米间隔取样，保存两个方向的坡度差、沟脊曲率与坡度。高程与坡度使用相同的山口配准和谷底函数。低档直接用本地 8 游戏米高程网格计算简化坡度，跳过这张材质。

高处碎石在三个投影方向共享 Amal Kumar 的 [Rocky Terrain 03](https://polyhaven.com/a/rocky_terrain_03)，由 Poly Haven 按 CC0 提供。[采样宽度与哈希](regions/AERIAL-SOURCES.json)与原有纹理一致。背风林带由 Coastline GT 依照坡度、海拔、道路和地标退距编排，使用[现有针叶素材](SOURCES.md)。

保存两个请求地址为 `lidar.url` 和 `ortho.url`，将响应保存为 `lidar.bil` 和 `ortho.jpg`。安装 NumPy、SciPy、Pillow、Rasterio 和 PyProj 后运行。

```sh
python3 tools/bake-alpine-survey.py lidar.bil ortho.jpg ortho.url --survey-request-url lidar.url
```

| 文件 | SHA-256 |
|---|---|
| IGN 高程响应 | `595b892d1a67ee1edba17e5b711b2ea2b60692438fd75de4e655b424d7db9844` |
| IGN 正射响应 | `11951b1f3b9fb36dbf563463dbd568a70187f5a1e83e5a71757f438528a205c3` |
| alpine-galibier.elev.gz | `649de1184e13e2deabe1b4ea7090ebe3892504e3023148519829bbc559394c04` |
| alpine-cover.webp | `00177973a51b19ad06f15ff1552256798a7ba356bcfc7a0b528fefc84ea65ce5` |
| alpine-cover-low.webp | `b802ebc7dcd043bc479f01c49a206c3489876d1299ef74203a3f7cad759807a6` |

### 外侧分水岭

2026 年 12 月 25 日获取法国 IGN 的 [LiDAR HD 地面高程](https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd)，许可为 Licence Ouverte 2.0。[Géoplateforme 原始请求](https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&STYLES=&CRS=EPSG%3A2154&BBOX=937350%2C6414950%2C997350%2C6474950&WIDTH=1024&HEIGHT=1024&FORMAT=image%2Fx-bil%3Bbits%3D32) 覆盖 Lambert-93 投影下 60×60 公里，1024×1024 个采样点，间距约 58.6 米。Float32 BIL 响应的 SHA-256 为 `2ec3f4e393a9ad41a4597e0607965712299fc633150dc3ffea177ee358ade16f`。

Coastline GT 将缺测处按最近有效值填补，沿用内层测区的中心和方向，压缩远处山谷距离及高差，重建高处褶皱。仅存储内层之外的分水岭过渡区与背景山脊。每格 16 游戏米，高差以 2 游戏米量化。两个测区共享同一张地形网格。峰谷为游戏场景改编，不能按一比一实测使用。

将响应保存为 `relief.bil`，在仓库根目录通过 NumPy 和 SciPy 生成 `assets/terrain/alpine-range-data.mjs`。

```sh
python3 tools/alpine-survey/outer-range.py relief.bil
```
