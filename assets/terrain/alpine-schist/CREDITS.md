# 针峰山口地貌、岩材与雪廊

- 地面测绘来自法国 IGN LiDAR HD 的 Galibier 测区，**Licence Ouverte 2.0**。沿用[原有测区、配准与高程基准](../alpine-survey-CREDITS.md)，从原始 2048² 地面高程直接重采样。道路周围的倾斜岩床、雪沟、角砾堆积、冰碛垄和支沟由 Coastline GT 在 Blender 重建，依据实测底形与虚构赛道进行局部调整。浏览器用签名为 `AGS1` 的公尺高程增量更新原地形网格，另带四个线性地表通道。高档 4 游戏米和低档 8 游戏米共用原始几何场。[IGN 数据与许可](https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd)
- 中近景用 Dario Barresi 摄影、Rico Cilliers 处理的 **Rock Face 03**。原始 Diffuse、Normal GL、Roughness 和 AO 来自 2K JPG。项目保留实拍色彩，把法线 XY、粗糙度及遮挡打包为一张线性图像。岩床按三个投影方向和两种比例受当地光照，并与实际形变后的坡面混合。作者和许可见 [Poly Haven 资源页](https://polyhaven.com/a/rock_face_03) 与 [CC0 许可](https://polyhaven.com/license)。细碎碎石沿用既有 Rock Face 与 Rocky Terrain 03，草与原有崖体见[针峰测绘署名](../alpine-survey-CREDITS.md)。
- 参考 GéoParc des Alpes Cottiennes 的现场地质资料区分灰黑钙质片岩、较亮岩床、草甸及冰碛堆积。参照 Michael Blann 的路段摄影观察碎石尺度和坡脚转接，参照 Écrins 国家公园有关风积雪的实景说明。未使用参考照片的像素。[Géoparc Galibier](https://geoparc-alpescottiennes.org/fr/galibier) · [Michael Blann Photography](https://www.michaelblann.com/mountains-col-du-galibier/) · [Parc national des Écrins](https://geologie.ecrins-parcnational.fr/site-PAC0095)
- 雪廊为 Coastline GT 原创钢筋混凝土构筑物。参考瑞士联邦公路局的坡顶覆层、山侧挡墙、谷侧立柱和排水构造，参考 Valais 实例确定过渡角度。模型、养护灯具和模板混凝土效果为独立重建。[OFROU 指南](https://www.astra.admin.ch/dam/astra/fr/dokumente/standards_fuer_nationalstrassen/astra_82004_planungbauundunterhaltvonschutzgaleriengegensteinsch.pdf.download.pdf/astra_82004_planificationconstructionetentretiendesgaleriesdeprotectioncontreleschutesdepierreetavalanches.pdf) · [Valais 案例照片](https://www.cfmr-roches.org/sites/default/files/manifestations/10_Favre-Bulle_Valais.pdf#page=32)

## 重建编辑工程

`GRADE`、`FINE` 与 `BLEND` 是工作区内的中间文件和输出路径。`LIDAR_BIL` 与 `LIDAR_URL` 来自上述测区请求。`POLYHAVEN_2K` 包含分别保存为 `diff.jpg`、`normal.jpg`、`rough.jpg`、`ao.jpg` 的源贴图。

```sh
node tools/alpine-survey/export-grade.mjs "$GRADE"
python3 tools/alpine-survey/sample-ign.py "$LIDAR_BIL" "$GRADE" "$FINE" --request "$LIDAR_URL"
blender --background --factory-startup --python tools/alpine-survey/sculpt-galibier.py -- "$GRADE" "$FINE" "$BLEND" assets/terrain/alpine-schist
python3 tools/alpine-survey/pack-schist.py "$POLYHAVEN_2K" assets/terrain/alpine-schist
```

Blender 工程内隐藏的两个对象分别存放 IGN 测量面和原游戏过渡面。可见对象使用修改后的坐标，点色保存露岩、残雪、松散岩屑及岩性/湿度，材质槽用于查看植被与岩面交界。雪廊由专属模块随道路曲线建模。[alpine-gallery.mjs](../alpine-gallery.mjs)

| 原始 PBR 通道 | 来源 | MD5 |
| --- | --- | --- |
| Diffuse | [2K JPG](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/rock_face_03/rock_face_03_diff_2k.jpg) | `657add9e8a8dffaeed19bdfc58078b59` |
| OpenGL normal | [2K JPG](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/rock_face_03/rock_face_03_nor_gl_2k.jpg) | `279b33e71ae6275cafa24e6597024c98` |
| Roughness | [2K JPG](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/rock_face_03/rock_face_03_rough_2k.jpg) | `8895a8b199487fd6cfeed2fed1fb39b4` |
| Ambient occlusion | [2K JPG](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/rock_face_03/rock_face_03_ao_2k.jpg) | `810c436dedec3e19b9a30e5d1db721f7` |

## 北侧切坡的断裂片岩

Coastline GT 在 Blender 5.3.1 中按倾斜节理切割八种独立岩体，导出带倒角的三角面，沿坡面生成相互咬合的岩床和分级崩积物。[几何脚本](../../../tools/bake-galibier-cleavage.py)以项目根目录为工作目录。造型参考上文 Géoparc 的 Galibier 地层与公路实拍。表面复用 [Greg Zaal 摄影、Dario Barresi 处理的 Rock Face](https://polyhaven.com/a/rock_face) 颜色及法线，采用 [CC0](https://polyhaven.com/license) 授权，纹理尺寸随投影平面和实际构件尺寸变化。
