# Coastline GT 维护交接

本仓库以当前可玩源码为起点，不附带旧 Git 历史，也不因提交自动发布。[README 的开发命令](../README.md#开发与验收)适用于新克隆；[目录说明](REPOSITORY-LAYOUT.md)中较早版本的 A/B 记录明确标为历史结果。

## 先开两圈，再改代码

1. 跟 README 构建，先跑**赤岩台地与巴音布鲁克**作配色锚点。再去秋名山、桤木林场对比前后树林；港区雨天注意远近结构是否有体积、路面可读性是否下降。区域地形是原创赛道；秋名山/巴音布鲁克外围有经过缩放、旋转与压缩的实测高程，**不是现实公路等比例复刻**。
2. 追同一弯：干/湿用同车同速度滑行、刹车、补油；抽查后驱/四驱的传动差异时以 `src/catalog/tour-profile.mjs` 中实际车款布局为准，不要把所有车调成同一种漂移。试计时冲线、暂停恢复、竞速让行、练弯重置，再核查存档隔离。
3. 做一次基线 → 改一个问题 → 同条件复测。如果一个改动只提升冻结镜头、破坏移动时画面或首发延迟，不要计作提升。

## 代码地图

| 关注点 | 路径、职责 |
|---|---|
| 入口、驾驶帧循环、启动 | `index.html` / `src/app/main.mjs`；`garage.html` / `src/app/garage.mjs` 独立入口，切换用 `src/app/selection.mjs` |
| 内容与动力 | `src/catalog/game-catalog.mjs` 定义车/图/事件与供应器；`src/driving/physics.mjs` 固定步模拟；`src/catalog/tour-profile.mjs` 驾驶与音色特征；`src/vehicles/car.mjs` 载入真实车模、轮胎/排气等更新 |
| 道路与碰撞 | `src/world/track.mjs`、`assets/track/` 负责曲线采样/投影、可视道路，`src/driving/barrier-contact.mjs`、`src/driving/grid-contact.mjs` 负责碰撞、回场安全 |
| 地貌与光 | `src/world/terrain.mjs`（海岸）、`assets/terrain/regional-landscape.mjs`（其他路线）、对应区域模块；`assets/lighting/`、`src/weather/weather.mjs`、`src/render/height-atmosphere.mjs`、`src/render/night-lighting.mjs` |
| 实景照明 | `src/render/sky-visibility.mjs` 处理日光与八方向天空遮挡，`ridge-visibility.mjs` 处理规则地形的地平线。普通赤岩的独立岩柱与地形共用材质，须保留独立的 `ridgeLight` 属性。秋名山路灯见 `practical-light.mjs`，近光按车型和弯度更新。 |
| 回程地貌 | 普通赤岩的 `desert-survey/fins.mjs` 和 `verge.mjs` 处理岩层与坡积物。巴音上段由 `bayin-scarps.mjs` 按水平网格生成，避免沿急弯法线向外挤出。针峰的 `alpine-survey.mjs`、`alpine-treeline.mjs` 与 `tools/bake-alpine-survey.py` 共用谷底基准。 |
| 赤岩峡谷样板 | `?scene=mesa&circuit=desert&car=f40` 进入 `src/world/mesa/scene.mjs`。全圈使用调查地形，`return-basin.mjs` 负责回程谷地与内侧折返坡积物。高程、正射和扫描包各自带来源说明，保持原赛道编号与成绩键。 |
| 峡谷崖面 | 区别 `field.mjs` 的行车高程、`scarps.mjs` 的陡壁断面和 `talus.mjs` 的崩积岩块。更改路堑或高程后按 [测绘说明](../assets/terrain/mesa-survey/README.md)重新烘焙断面。晴雨用 `tests/browser/mesa-frames.py` 加 `--station --loop` 在起步、500 米及回程段等 15 处复拍。 |
| 六图分区 | 金雀花的按需入口为 `ginestre-outcoast.mjs`。其余按 `regional-landscape.mjs` 和 `region-poi.mjs` 分支挂接。先等待高程，再放林木与基础。坡地材质在 `paintRegion` 后叠加。分区来源见[署名](../ASSET-CREDITS.md#regional-landscapes)。 |
| 档位与反射 | 入口按 `quality` 选择，菜单切换重载。车辆漆面和玻璃用 `src/vehicles/exterior.mjs` 的真实材质名。高档反射探针只在位移后更新，分区场景用第 27 层筛掉小件，0 层仍负责主相机。 |
| 潮湿路面 | `src/weather/` 下的 `storm.mjs`、`canyon-air.mjs`、`water-film.mjs` 与 `wheel-spray.mjs` 共用天气和路面信息。普通图由 `regional-rain.mjs` 绑定各地雨云和空气，`assets/track/asphalt/regional.mjs` 沿用独立路况。湿度查询只控制表现。真实抓地仍由天气配置和驾驶物理决定。 |
| 车声 | [八车的点火和进排气](../assets/audio/ENGINE.md)由真实车况驱动。R8、SVJ 的补充录音和共用声库在启声后下载，离线台架和浏览器实驾的复测步骤见[浏览器测试](../tests/browser/README.md)。 |
| 比赛与反馈 | `src/race/race.mjs`、`src/race/rivals.mjs`、`src/race/practice.mjs`；`src/presentation/audio.mjs`、`assets/audio/`、`src/presentation/ui.mjs`、`style.css`、`src/render/speed-fx.mjs` |
| 打包 | `tools/package-static.py` 以两个 HTML 入口、静态/字面量动态 import 和 importmap 建依赖图，复制需要的模块和本地资产/署名。没有必须运行的 npm、在线构建或托管配置。 |

## 门槛与局限

- `sh scripts/build-static.sh --package-only` = **仅**打包和结构检查。`sh scripts/build-static.sh` = 离线多模块回归 + 打包 + 按当前资产清单核验发布包的散列。`sh scripts/foundation-check.sh` 额外模拟整局、暂停、恢复、追逐与练弯；这些是输入/状态与几何测试，不是 GPU FPS。
- 单项：`node tests/regression/v9/test-v9-seven-routes.mjs`（真实射线检查路面+护栏，7 图），`node tests/driving/test-grip-records.mjs`（天气/车/赛道的成绩隔离），`node tests/integration/test-garage-contract.mjs`（含 WebGL 不可用时切车和导航），`node tests/regression/v95/test-v95-survey.mjs`（DEM 不改路面），`node tools/fetch-assets.mjs --verify --root dist`（离线散列）。源码测试与实机检查缺一不可。
- 浏览器 QA 不要混三个时间：首个菜单、可驾驶（按钮可点、`__coastState().launchReady`）、完整细节。GPU 测试要录浏览器/芯片、分辨率、实际渲染缩放、缓存状态、采样帧数、p50/p95/p99。确认 `__coastState().carModel`、`circuitId` 和车辆速度；不能把换皮的菜单海报当实机。手机触屏、真实手柄、长时间热稳定、所有 168 组合的人手主观手感均须单独验证；“一条晴天短跑”不代表全覆盖。
- 动态拼接的资源名不可能仅靠静态图验证。运行时网络 404、Shader 编译、车灯亮度、打滑和树冠重复要另外检查。`tests/browser/qa-visual-local.py` 需本地 Playwright/Pillow+真实浏览器，且固定步截图不是帧率测试。优先在新标签、干净的浏览器状态重测。
- `docs/archive/` 内 V96/V97 与早期候选记录是历史数据；不是当前 commit 的新验收。`docs/V98-RSI.md` 同样记录了当时的设备和条件。把新测量写入独立报告，注明环境和本轮缺口，不覆盖旧数据。
