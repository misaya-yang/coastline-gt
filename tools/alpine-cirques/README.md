# 重建针峰长线的连续地貌

`landscape.json` 控制沿路各片区的岸距、长度、地貌类型与坡面高度，`headwalls` 控制实测远山上额外的冰斗和排雪沟，`deposits` 用沿地表采样的坡积中心线连接出露岩床、冲沟和沉积前缘。`arêtes` 保存北垭口的抬升岩脊、阶面和沿实际坡向的雪沟，连接为连续坡体并有独立基岩点通道。北侧与回程主下切沟 `alpineWatershedCuts` 位于已配准的地面模块，作为 Blender 覆面起算高程。每个片区同相邻地貌共用入土边界和实测底形。北坡上、下道路之间的土坡先由 `alpine-survey.mjs` 接成连续剖面，之后 Blender 才按这个路基高度雕刻和出包。山口设计使用游戏坐标，沿线路程用米。改动地貌之前需保留道路和山谷开口。

在仓库根目录运行。需要 Node 24 和 Blender 5.3，输入资产已在仓内。

`woodline` 记录下坡切口到林线谷沿的连续高程断面，定义斜层、汇水和不同粒径的侧碛过渡。道路旁旧草坡保持原高程，向外埋接新坡体。

`firn_traverse` 使用同一高程底形，连起高雪盆、遮风处的融雪沟、冲出的碎石扇及低处云杉林。高峰和雪槽已有可见边界设有限高与净距，按原路的里程保护背风残雪、山屋和已校过的回程坡脚。

`focal_valley` 记录 3.82–4.43 km 俯视的深谷。横切实测坡面的片岩山嘴接入低处冰水阶地，四条汇水路径控制砾滩、浅沟与背阴融雪。在游戏坐标的高程底面上制作两档网格，林沿按同一地表坡度布置，避开活跃砾滩。峭壁较陡的位置降低新覆面的高度，让原岩基保留在视野里。

0.65–1.43 km 山麓的两侧冰碛和早段岩面记录在 `deposits`、`arêtes` 和 `ascent_panels`。按真实高程连接山脊、层状岩壁与坡积脚，落叶松和云杉优先栽在缓而较湿的土坡。两个高程交叠的弯道按同一真实道路包络退界。

```sh
node tools/alpine-cirques/export-survey.mjs /tmp/alpine-grand-survey.bin
blender --background --factory-startup --python-exit-code 1 \
  --python tools/alpine-cirques/bake.py -- /tmp/alpine-grand-survey.bin \
  tools/alpine-cirques/rebuild/alpine-cirques.blend
node tools/alpine-cirques/export-survey.mjs /tmp/alpine-classic-survey.bin classic
blender --background --factory-startup --python-exit-code 1 \
  --python tools/alpine-cirques/bake.py -- /tmp/alpine-classic-survey.bin \
  tools/alpine-cirques/rebuild/classic.blend
node tests/regression/v98/test-v98-alpine-cirques.mjs
node tests/regression/v98/test-v98-alpine-continuity.mjs
```

导出器按布局分别写入 ACS1 长线与 ACC1 经典线测区。Blender 读入测区标记后自动选择对应配置，分别写出 `cirques-{high,low}.geo.gz` 和 `classic-{high,low}.geo.gz`。脚本使用仓内 `assets/terrain/alpine-strata/limestone-high.bin.gz` 的六个扫描窗口和 `alpine-schist/schist-color.webp`，重建时不需要上一次的工作文件。`.blend` 是本地可编辑结果，不参与网页加载和测试。

工程保存两套独立可编辑的地形集合，分别按 4 m、8 m 间距构建。点属性保存裸岩、残雪、碎岩和潮湿通道。导出的 `ACR6` 保存相对实测地面高程、地质通道、冰水沉积混合权重和八向天空可见度。运行时把压缩网格按当前档位的实际绘制地面重新定位，也使用同一高度场栽植针叶树。游戏根据视距更新成片地貌的可见性，低档使用 8 m 网格、远景冠型和两套扫描贴图中的颜色通道。浏览器资源读取失败时加载原有冰碛和冲刷坡面。

来源、许可和修改范围见[资产说明](../../assets/terrain/alpine-cirques/CREDITS.md)。

回程 7.33–7.83 km 使用 `assets/terrain/alpine-return-cut.mjs` 中的纵向高程和六条斜向沟道雕刻同一实测基底，岩壁在谷底一侧形成碎石脚。导出时使用同一基底生成 4 m 和 8 m 座底与表层网格。ACR6 的最后一个沉积通道按空间区分正 Z 的远处冲积谷和负 Z 的回程露岩。近处新岩壁沿用三平面 CC0 扫描颜色与法线，原有扫描岩面窗口沿其断层接地。

`last_valley` 定义 8.11–8.44 km 终段外侧的上升河阶、冲刷缝、裸岩陡壁与不同粒径坡积，渲染时按原地形表面就位。从同一实测底形构建 4 m 与 8 m 两档。末段用 ACR6 的沉积通道记录裸岩或带草破碎台地，同图原有正 Z 冰水谷和负 Z 回程陡坎各使用自身范围。


`benches` 控制堆积扇宽度、起伏和冲沟。以实际公路高程为基准，填接山侧旧沟槽并保留谷侧空间。`classic.reserved` 的 X、Z 与半径（米）保护索道、山屋和气象站。移动这些建筑时同步更新坐标。表面沿局部坡向投影 Mountainside 扫描剖面，按同一高程从八个方向测量 4–45 米范围的坡面遮挡。ACR6 每个点为 17 字节，前 13 字节保留已有数据，偏移 13 为归一化天空可见度，最后 3 字节是有符号法线。高低档从同一雕刻面取样。

### 折坡局部加密

`escarpments` 中标为 `ridge` 的两道断面在东侧盆地交汇。迎风坡和背风坡分别控制坡顶、断崖和堆积角。`split_beds` 使实际岩层跨越瓦片边界，薄层过渡区保留原厚度。`drift_lips` 在稳定坡脚上根据离路距离和坡度堆积融雪舌，进入雪舌的地格保留镶边三角面。改变高程函数后必须重新导出两条路线的测区，再按上方命令构建两档模型。

长线的 `escarpments` 使用世界坐标的岩层走向和朝谷地的宽度，`chutes` 依次是沿剖面的比例位置、沟宽和偏转斜率。上坡折返、雪廊外岩坡和回程侧碛使用同一套 4/8 米底格。`glacial_erosion` 对六块实扫岩面的坐标做最小二乘平面拟合，在局部坡向上投射高差。仅在几何有支撑的单元细分成高档 1 米、低档 2 米三角面，边界连接到相邻原始格点。该间距是游戏网格精度，IGN 的原始采样尺度见[测区说明](../../assets/terrain/alpine-survey-CREDITS.md)。

`ACR6` 的顶点格式沿用原版。每块仍为 128 米见方，单侧最多 129 个顶点。每个加密单元的三角形连续输出，运行时按其索引区间定位植被、石块和扫描面。复建命令不变。`test-v98-alpine-continuity.mjs` 检查加密区与原网格的朝向、三角面内接地、原有山谷净空和穿过两处拉伸岩片的视线。

### 槽谷剖面

`troughs` 以米为单位保存主脊、背坡和谷底。每个 `rim` 点依次给出沿走向的坐标、垂直走向的坐标、脊顶高度及相对于谷底的落差。朝南北的剖面使用 X、Z，朝东西的剖面使用 Z、X。每条 `chutes` 指定支沟起点、半宽、横向偏移率和切深。`rockfall` 的里程和侧别使用导出器的路基符号，`scan_traces` 沿坡面接入已有 CC0 扫描。

先运行上方两条测区导出命令，再分别用 Blender 重建长线和经典线。沿八个邻接方向迭代松散沉积物，限制扫描在残雪下的高差，最后生成带共同边界的两档三角网格。运行 `node tests/regression/v98/test-v98-alpine-troughs.mjs` 检查东侧连续分水岭、雪沟以及两种布局的碎块底面与路边净空。署名见[冰川槽谷与崩积坡](../../../assets/terrain/alpine-cirques/CREDITS.md#冰川槽谷与崩积坡)。

`avalanche_tracks` 根据八邻域落差计算上盘剥蚀与沟底积雪。两条路线的雕刻底面沿用内层 22 公里测区，导出器排除[外侧分水岭](../../assets/terrain/alpine-survey-CREDITS.md#外侧分水岭)的二次叠加。运行时先在地形网格中拼接外山，再把 ACR6 的相对高差施加到实际三角面上。用 `node tests/regression/v98/test-v98-alpine-skyline.mjs` 检查两档雪廊上方及远侧山谷的视线和地形边界。
