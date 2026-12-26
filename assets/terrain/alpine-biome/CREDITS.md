# 针峰山口近景林线

| 来源 | 作者和许可 | 修改范围 |
| --- | --- | --- |
| [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) | Rob Tuytel（摄影）、Rico Cilliers（建模），[CC0 1.0](https://polyhaven.com/license) | 从 1K 枝叶色彩、透明度和切线法线取样，重排密疏不同的两种枝片，缩放出远景版。从树干色彩及法线裁出小块树皮。未使用供应商高面数树干或布局。 |
| Coastline GT | 本项目原创几何和栽植数据 | 老龄折顶云杉、较疏的落叶松和下枝贴地幼树，各三种冠缘轮廓。风修云杉有弯杆和偏冠，迎风侧枝层更稀。落叶松保留疏透的下层，低龄树带有偏向的伏枝。树干、外露根和枝杈独立建模。用 Blender 重算导出网格法线、整理材质，生成近远简化网格和可编辑档案。 |

三种树型用于针峰长线的背风坡、林线、裸岩和回程谷地。枝叶纹理是针叶照片重组，落叶松的开冠形态由独立枝干几何、较窄树冠及材质着色表现。这些树是艺术化的山地植被，未作为真实物种鉴定。原有地表和岩石扫描署名见[针峰地表](../alpine-snowmelt-CREDITS.md)。档位与重建见[工具文档](../../../tools/alpine-biome/README.md)。

## 回程阔叶林下层

多干矮桤与花楸风格冠形为 Coastline GT 原创 Blender 几何。枝叶色彩、透明度以及树皮复用 Rico Cilliers 摄制的 Poly Haven [Tree Small 02](https://polyhaven.com/a/tree_small_02)（[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)）既有衍生图。`regions/akina-broadleaf.webp` 的原始哈希及拆枝/重排见[冠幅图集来源](../regions/CANOPY-SOURCES.json)，`port-industrial/street-tree-bark.webp` 的梢、干纹理来源见[原始材质清单](../port-industrial/street-tree.source.json)。针峰仅借已授权的叶片和表面摄影，树干、根、冠形和姿态均为独立制作。按各坡面实际沟槽和高度散布，保留敞雪谷及可视路沿。

## 北垭口冷杉

在背风低谷新增宽冠冷杉三种独立几何姿态。树冠的端枝朝上，较低枝梢下垂；风口过渡至矮株和落叶松。落脚由游戏实际斜坡采样，雪廊屋面、道路及暴露高雪原留出净距。枝叶和树皮摄影继续使用本页记录的 **Fir Tree 01** CC0 衍生图。

## 双布局冠层

Coastline GT 重新制作云杉、冷杉、幼树和落叶松的内侧枝簇、下垂次枝与主枝衔接。沿用上表 Fir Tree 01 的 CC0 枝条、树皮与法线素材。高档近处保留承重枝，远档缩减末级枝片。经典线与长线按各自坡度、道路和空地独立排布，使用相同的两档 Blender 运行网格。[离线重建](../../../tools/alpine-biome/README.md)通过脚本和现有贴图生成可编辑文件、GLB 和游戏所需的几何包。

## 针叶树顶梢和低处桤木带

Coastline GT 继续使用本页所列 Rob Tuytel 与 Rico Cilliers 的 Fir Tree 01 及 Rico Cilliers 的 Tree Small 02（Poly Haven CC0）。两档针叶网格重建活顶芽、下垂侧枝和卷曲叶簇，远档留住外缘端枝。背风碎石坡与东侧谷地的桤木按高度和坡度调节冠幅与净空。没有引入额外摄影纹理。枝干源与导出步骤见[重建说明](../../../tools/alpine-biome/README.md)。

## 背风林与回程谷地

Coastline GT 按分枝负载、风向和树龄重建了云杉、冷杉、落叶松与幼株的枝干、根颈和侧枝，也重做了多干阔叶的分叉及卷叶。高档复用[已有林地光学素材](../woodland-v98/CREDITS.md)中的 `fir-laterals.webp`、`fir-sprays-normal.webp` 和 `alder-boughs.webp`。它们分别衍生自上表 Rob Tuytel、Rico Cilliers 的 Fir Tree 01 与 Rico Cilliers 的 Tree Small 02，均按 Poly Haven CC0 许可使用。低档沿用小型枝叶图集。

林带分布与林缘高度参考 [Valloire 山谷与落叶松林](https://www.decathlon-outdoor.com/fr-fr/explore/france/tour-du-rocher-de-poingt-ravier-sentier-eco-sylve-64e0ae1c88a5c)及 [Plan Lachat 上方的开阔高谷](https://www.valloire-randos.fr/balade/la-roche-olvera)。参考照片未打包。沿线树丛、坡向和幼林位置为本项目原创布置，依据游戏内最终地表三角面确定落脚。可编辑工作文件、标准 GLB 与两档压缩网格由[同一套脚本](../../../tools/alpine-biome/README.md)生成。
