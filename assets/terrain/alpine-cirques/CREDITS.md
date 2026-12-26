# 针峰长线的高山谷地、冰碛垄和雪线

| 成分 | 来源与许可 | 本项目修改 |
| --- | --- | --- |
| 高程底面 | 法国 IGN LiDAR HD Galibier 测区，Licence Ouverte 2.0。 [既有测绘与配准记录](../alpine-survey-CREDITS.md) | 沿用已配准的真实采样面。重建流程单独导出针峰长线的地面高度、沿程和护栏净距，直接作为 Blender 岩脉、冲积扇和积雪沟的定位及落脚依据。 |
| 山体、坡脚与雪线 | Coastline GT 原创地貌几何 | 以河谷阶地、近山裸岩、山口迎背风、冰斗风积雪和回程林线为片区，调整冲蚀剖面、节理、雪舌边界和矿物沉积。图层与地面贴合，在跨采样块的道路肩外埋入实测坡面。 |
| 运行时扫描岩材 | Poly Haven [Rock Face](https://polyhaven.com/a/rock_face)，Greg Zaal（摄影）、Dario Barresi（处理），[CC0](https://polyhaven.com/license) | 复用仓内 `regions/bedrock-albedo.webp`、`regions/bedrock-normal.webp` 成品。针峰局部材质按世界坐标三平面投影，并与 Blender 的裸岩、残雪、碎岩和湿度通道合成。 |
| Blender 对照材料 | Poly Haven [Rock Face 03](https://polyhaven.com/a/rock_face_03)，Dario Barresi（摄影）、Rico Cilliers（处理），CC0 | 工程内参考原项目已打包的片岩色图。原有导出和原始 PBR 署名见[测绘网格说明](../alpine-schist/CREDITS.md)。 |
| 高山树线 | [针峰树木几何和针叶摄影署名](../alpine-biome/CREDITS.md) | 三类各新增风修冠型。地面实测/重建雪坡上独立计算落点，林带向谷底和回程坡脚延续。 |

地形设计沿用现有 Galibier 地质和高山风积雪[实景资料](../alpine-schist/CREDITS.md)。坡地视觉参考使用其地貌结构和比例。Blender 工程与独立重建流程在 [`tools/alpine-cirques`](../../../tools/alpine-cirques/README.md)。

## 东侧分水岭与风积雪

Coastline GT 在法国 IGN LiDAR HD 的既有配准网格上塑造斜交节理、东侧盆地上方的主分水岭和侧脊，并按地面曲率、坡向及路基净距重建融雪前缘。两档地貌复用上表 Rock Face、Rock Face 03，以及 Dario Barresi 和 Rico Cilliers 的 [Mountainside 扫描件](../alpine-strata/CREDITS.md)（Poly Haven CC0）。各层共用世界坐标下的倾角和覆雪判据。新增岩脊与积雪厚度属于原创游戏造型，不代表实测地形。

沿路雪槽、裸岩脊和草甸的空间尺度参考 [My Cycling Challenge](https://www.cycling-challenge.com/col-du-galibier-a-complete-look/)、[Gerald Friederici](https://www.gerald-friederici.de/col-du-galibier.html) 和 [Alpenrouten](https://alpenrouten.de/Galibier-Col-du-Route-des-Grandes-Alpes_point174.html) 的 Galibier 山口公路照片。参考照片均未打包或用于制作纹理。

## 北坡冰碛与回程坡积

北坡及回程的新冲沟剖面、坡积扇和雪槽依据同一实测地形重新雕刻。原生岩面颜色及法线使用上表 **Rock Face** CC0 摄影，沟道在实际坡面下切，覆盖网格按经修整的高度就位。两档 Blender 工程均保留空间定位、三角几何及沉积物点通道。未增加可视或驾驶道路的横向占用。

## 北部雪廊通行段

从进雪廊前的垭口至出廊后的石坡，按现有 IGN 底形绘制阶升的片岩、异向侧碛、沟槽和残雪。每条岩脊在 Blender 场景中都有同实测地面相交的两档网格，可见雪槽有独立于色彩的实测底面相对厚度。点属性保存斜岩、碎石、残雪、湿度和新片岩的过渡系数，让与既有地貌接合的色调按高度和节理延续。岩材沿用上面记录的 CC0 **Rock Face**。变更限定在长线景物，北坡以前的覆面和雪廊构造继续使用原资产。

## 避难所上盘断面

4.47–5.60 km 围岩、埋置露头、裂沟残雪和灌丛共用同一实际坡面。两级地貌工程新增片岩接触点通道。[原始测绘、CC0 几何和摄影署名](../alpine-strata/CREDITS.md)

## 高雪盆到回程云杉林

5.65–6.79 km 复用既有 IGN 底面、CC0 岩石摄影和 Mountainside 露头。从同一高程面生成雪沟的沉积体积、交错岩台、碎石坡脚和次生云杉群。近路围栏、高处可识别山脊，以及 6.80 km 以后已校过的林谷仍沿用既有位置。[扫描与林木来源](../alpine-strata/CREDITS.md)

## 下坡弯道外侧冰水冲积谷

3.82–4.43 km 路段外的冰水沉积、坡脚浅沟和岩台由 Coastline GT 在既有 Galibier 高程底面上重建。砾滩、排水线和碎岩在 4 m 与 8 m Blender 网格中有独立厚度和湿度属性。沿用上表 Rock Face 岩材与针峰原有树木模型和摄影素材。远部岩雪保持实测山脊，树群间留出河滩与露岩。

## 山麓冰碛与阶升片岩

0.65–1.43 km 的新山体剖面由 Coastline GT 在同一 IGN 高程上制作，两处岩壁的裸岩、残雪和松散碎屑可独立调整。沿用上表 Rock Face 和本图六个已有 Mountainside [CC0 扫描窗口及针叶摄影素材](../alpine-strata/CREDITS.md)，调整收边、展幅、朝向和岩脚埋入。树群使用已经署名的[针叶摄影和本项目针叶树几何](../alpine-biome/CREDITS.md)。

## 回程下部冰蚀坡

7.33–7.83 km 的沟道、阶状母岩、坡积脚和林谷由 Coastline GT 在原有 IGN Galibier 高程上重建。实地琢磨通过新的地形基底贯穿两档网格。岩壁沿用上表 Rock Face CC0 材质、原有 Alpine [Mountainside CC0 扫描窗口](../alpine-strata/CREDITS.md) 和[已署名的针叶树摄影及原创树型](../alpine-biome/CREDITS.md)，修改岩面朝向、外缘根植、冲沟等高线和林群分布。

## 终点弯外参差河阶

8.11–8.44 km 使用已经配准的 IGN Galibier 实测高程。陡坎、半塌台地、沟槽和碎石谷底为 Coastline GT 在 Blender 中构建的两档空间几何。露头沿用已有 [Mountainside CC0 窗口](../alpine-strata/CREDITS.md) 与上表 Rock Face 材质。林地沿用[署名针叶摄影和原创枝干、叶簇](../alpine-biome/CREDITS.md)，按坡度与碎石适生高度疏植。经典布局和赛事道路沿用当前几何。


## 经典线与长线的共用岩层和坡脚

Coastline GT 依据同一 IGN 高程底面独立制作经典线坡脊、谷地与保留地块，并在两条路线按公路高度构造山侧阶地、冲沟和砾石扇。Blender 将 [Mountainside 的六块实测剖面](../alpine-strata/CREDITS.md) 沿真实坡向嵌入岩面，重算顶点法线与天空可见度。露头根据坡折、线路净距和建筑位置选择落点。高程网格、坡积层及露头共用上表 Rock Face 03 色图和 [已打包的法线、粗糙度及遮挡数据](../alpine-schist/CREDITS.md)，细骨料沿用 Rock Face。两套 CC0 材料及扫描件均来自仓内既有授权资产，无新增外部下载依赖。高低档表面覆盖、接地、测区与可编辑源重建见[离线步骤](../../../tools/alpine-cirques/README.md)。

经典线的索道桩脚、气象站分脚底座、支承架和检修平台为 Coastline GT 原创结构设计。两档在运行时使用本地三角面标高。针叶树使用[已署名的树体网格和摄影衍生图](../alpine-biome/CREDITS.md)。

## 迎风岩坡、支沟和融雪扇

Coastline GT 在 Blender 中重绘长线西侧折返弯、雪廊上缘、回程冰碛和谷侧草阶。使用原有法国 IGN LiDAR HD Galibier 高程及地被衍生图（Licence Ouverte 2.0）。在坡面走向上重新采样六个 [Mountainside 扫描窗口](../alpine-strata/CREDITS.md)，采用去除窗口倾斜基准后的三维高差。作者为 Dario Barresi 和 Rico Cilliers，Poly Haven CC0。裂隙、坡脚、剩雪与霜线使用表内 Rock Face、Rock Face 03 和已有 [IGN 地被、草甸及碎石材质](../alpine-survey-CREDITS.md) 重新分区，共用原纹理及法线、粗糙度和遮挡通道。云杉、冷杉及落叶松复用[针峰林木](../alpine-biome/CREDITS.md)，沿支沟处的可见地面接地。摄影参考沿用[Galibier 地形与岩性资料](../alpine-schist/CREDITS.md)。未引入外部图像或新许可。可编辑源与重建工具见[折坡局部加密](../../../tools/alpine-cirques/README.md#折坡局部加密)。

## 冰川槽谷与崩积坡

Coastline GT 在原有 [IGN LiDAR HD Galibier 底面](../alpine-survey-CREDITS.md)（法国 IGN，Licence Ouverte 2.0）上重绘冰斗坎、支沟与双侧岩坡。长线十四条剖面和坡脚按游戏路线设计。两种布局均以地形坡度和碎石、积雪通道调整坡积，保留原路基。新剖面和融雪边界属于游戏造型。沿用上表的 Rock Face、Rock Face 03 与 Dario Barresi、Rico Cilliers 的 [Mountainside](../alpine-strata/CREDITS.md)（Poly Haven，CC0），修正扫描高差在悬挑处的投影。破裂岩层和坡脚碎块使用 [Coastline GT 原创石灰岩网格](../alpine-schist/CREDITS.md#北侧切坡的断裂片岩)，依据三角面重新定位底部。重建及接地检查见[槽谷剖面](../../../tools/alpine-cirques/README.md#槽谷剖面)。

东侧分水岭顶部的非对称断面与雪面接触遮蔽由 Coastline GT 原创。高低档根据 `landscape.json` 中的 `cleavage` 沿走向插值脊顶坐标和垂直错距（米）。雪坡根据两类岩块的实装位置、旋转和尺寸估算局部天空遮蔽。数据和许可沿用上表。

雪廊内外的悬谷、索道上方冰斗和东侧雪盆增加六条 Mountainside 扫描走向，沿相邻坡面按八个方向重新分配积雪和裸岩。首个发夹弯的石灰岩沿两条路臂之间的山脊重新放样，修正旧版沿公路弯心挤出的翻面。测区、岩面材质和许可沿用上表，远处峰谷的来源见[外侧分水岭](../alpine-survey-CREDITS.md#外侧分水岭)。
