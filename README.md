# Coastline GT · 金雀花海岸

用键盘、手柄或触屏驾驶的本地 WebGL 2 赛车。7 条封闭赛道、8 辆车、晴/雨/雾三种天气；可跑计时、三对手同场竞速，或单独练弯。默认是金雀花海岸和 1975 Porsche 930。无需账号、后端、CDN、npm 安装或私有凭据。

## 本地启动

只试玩需要 **Python 3.9+** 和支持 **WebGL 2** 的浏览器。克隆后，在仓库根目录运行以下两行；不必先安装 npm 依赖，也不需要 Blender：

```sh
python3 -B tools/package-static.py
python3 -B tools/serve-local.py --port 8090 --directory dist
```

打开 [进入赛道](http://127.0.0.1:8090/) 或 [3D 车库](http://127.0.0.1:8090/garage.html)。`file://` 双击 HTML 不支持模块/资产的正常加载。把浏览器硬件加速打开。WebGL 2 不可用时车库可显示离线车图，不是可玩 3D。按 `Ctrl+C` 关闭服务器。

| 快速直达 | 看什么 |
|---|---|
| [赤岩峡谷样板 × F40](http://127.0.0.1:8090/?scene=mesa&circuit=desert&car=f40) · [雨天](http://127.0.0.1:8090/?scene=mesa&circuit=desert&car=f40&weather=rain) | 沿 2.43 公里线路查看扫描崖面、碎石坡、回程谷地和沥青 |
| [金雀花海岸 × 930](http://127.0.0.1:8090/?circuit=ginestre&car=930) | 石岸浅滩、坡地聚落与伞松 |
| [针峰山口 × Chiron](http://127.0.0.1:8090/?circuit=alpine&car=chiron) | 融雪沟、错列雪桥和碎石扇。回程约 1,600 米处可看谷底林线、岩脊和背阴雪槽 |
| [桤木林场 × GT3](http://127.0.0.1:8090/?circuit=forest&car=gt3) | 林缘、溪流、分层针叶树与倒木 |
| 秋名山 × GT-R · [晴昼](http://127.0.0.1:8090/?circuit=akina&car=gtr&weather=clear&time=day) · [日雨](http://127.0.0.1:8090/?circuit=akina&car=gtr&weather=rain&time=day) · [夜峠](http://127.0.0.1:8090/?circuit=akina&car=gtr&time=night) | 榛名山实测地貌与原创 4.13 公里公路。沿途有茶屋、配水塔、东岭的排水渠与回程观景台 |
| [巴音布鲁克 × R8](http://127.0.0.1:8090/?circuit=bayin&car=r8) | 草原到峡谷的地貌过渡、砂石抓地、坡顶离地 |
| [赤岩台地 × F40](http://127.0.0.1:8090/?circuit=desert&car=f40) | 水塔旁的砂岩残柱、碎石带与回程干沟。独立于 Fruita 峡谷的地形 |
| [子午港区 × AMG · 雨](http://127.0.0.1:8090/?circuit=city&car=amggt&weather=rain) | 湿路、工业结构、雨雾与刹车距离 |

**操作：** W/S（或上下）油门/制动倒车，A/D（或左右）转向，Shift/Space 手刹，N 氮气，R 返回可行驶路段，C 切视角，按住 V 侧后跟拍，H 切仪表，M 静音，Esc 暂停。单圈成绩与幽灵车保存在当前浏览器及同一源；更换域名/端口不共享这些记录。

## 选赛与过弯

点击「切换赛道与座驾」可直接比较七条路线的走向、地形与难度，再选车、天气和秋名山时段。键盘支持方向键、Home、End 和 Esc。进入「3D 车库」可以围绕实车模型转动视角，比较动力和驱动方式，带着当前赛道和天气返回发车。

练习漂移可以从秋名山的东岭回山开始。进弯前直线减速，给方向后短促拉手刹，车尾滑开就放手刹、反打和补油。后驱 F40 的后轮同时承受驱动力与侧向力，出弯回正时逐渐加油。换 GT-R 可感受前轴分担动力后的不同响应。[前后轴计算和实机校准](docs/archive/haruna-handling.md)列出了侧滑峰值和回正轨迹。

## 驾驶仪表与赛道图

手机可以竖屏选车、选地图和天气，请横屏驾驶。发车前若手机仍竖着，游戏会等待，不会在提示后面偷偷倒计时；横过来后点「发车」。行驶中转回竖屏自动暂停，横过来再点「继续驾驶」。如果 iPhone 没跟着转，先在控制中心关闭竖排方向锁定；支持的浏览器另有可选的全屏横屏按钮。

完整仪表的左下角显示路线、车头方向、检查点和对手。单弯练习会放大所选弯道及其前后路段。点击小地图会暂停驾驶并展开路线。拖动高程图或用方向键移动光标，查看相应位置的里程与坡度。高差按赛道路面计算，练习时只计算选中的路段。按 Esc 恢复驾驶。

转速表刻度以千转为单位，红区取自当前车型的限转值。按 H 隐藏或恢复仪表，在暂停页可选精简模式。手刹与漂移提示位于表盘外侧。字体及许可见 [Barlow Condensed](assets/type/CREDITS.md)。

## 赤岩峡谷驾驶样板

主菜单右上角的「赤岩峡谷 · F40」进入样板。按住 **V** 跟拍车侧，按两次 **C** 观察 F40 的真实模型前舱盖。在发车设置内选同一赛道可切换车和天气。点「返回巡游」回到常规入口。

样板沿用赤岩台地原来的完整线路、碰撞、计时和存档键。全幅地形采用 Fruita 谷地测绘资料，公路沿用游戏设计。全圈按地形布置冲沟、碎石和耐旱植被。回程段压低了高原基准面，给原路和几个折返弯留出谷底。常规赛道不请求峡谷高程和点云。地形、材质、地平线遮光和车身反射分别位于 [src/world/mesa](src/world/mesa/)，[署名页](ASSET-CREDITS.md#fruita-gorge)列出摄影和测量资料来源。

用菜单画质开关，或直接打开[高档晴天](http://127.0.0.1:8090/?scene=mesa&circuit=desert&car=f40&weather=clear&quality=high)、[高档降雨](http://127.0.0.1:8090/?scene=mesa&circuit=desert&car=f40&weather=rain&quality=high)、[低档降雨](http://127.0.0.1:8090/?scene=mesa&circuit=desert&car=f40&weather=rain&quality=low)。低档使用相同的地形数据源和行车路线，按需请求低分辨率崖面、路外扫描和地表贴图，绘图区最多 1280×720 像素。它保留随车阴影，省去车漆实时立方体、湿路屏幕空间反射和镜头水滴。具体帧时间与显存需求取决于设备和窗口。

### 用 Blender 编辑峡谷与 F40

高画质 F40 的前后壳沿原车漆网格的曲率重建。车门缝、轮轴和制动装置仍在原位。漆面凹槽的遮挡强度与开口方向在 Blender 里采样，随车身方向参与镜面反射。低档直接使用原车体，省去这两组网格和独立的展示牌。[车壳生成脚本](tools/fruita-car/coachwork.py)可以输出可编辑的 `.blend` 文件，保留切换原始折线的形态键；游戏读取已导出的 `coachwork.bin.gz`，不需要打开 `.blend`。见[车身重建步骤](assets/cars/f40/CREDITS.md#fruita-high-detail-coachwork)和[展示车牌](assets/cars/f40/FRUITA-PLATE.md)。

内谷露头和回程岩层用独立网格表现岩檐、裂隙和岩层下缘，沿实际道路切坡嵌入地面。修改地形时先更新[测区和南段岩层](assets/terrain/mesa-survey/README.md#southern-rock-contacts-and-reflected-light)，再检查[内谷接缝](assets/terrain/mesa-upper/CREDITS.md)和晴天反弹光。Blender 只用于离线建模，游戏直接读取本地资源。

### 七图的画质与天气

所有路线支持 `quality=low` 和 `quality=high`。PC 高档在移动中分帧采样地形、建筑和林冠，金属漆和车窗同时保留本地环境光。低档使用现有预滤波环境，按地貌降低几何和贴图成本，动态降低绘制分辨率。移动触控设备默认低档。在手机尺寸下，直接渲染路径请求硬件抗锯齿，像素比上限随窗口面积调整，最高 1.6。实际采样数取决于浏览器和 GPU。秋名山的晴、雨、雾都可以选择白天或夜间。旧链接默认夜间。`time=day` 和 `time=night` 只控制秋名山光照，时段不参与纪录键。同一车型同一天气可继续使用旧幽灵。

桌面高档在连续慢帧下保留动态阴影，动态分辨率下限为初始绘图区长宽的 85%。高分屏还受初始像素预算限制。若要检查车漆与远景边缘，可使用[固定原生绘图区](http://127.0.0.1:8090/?circuit=ginestre&car=930&weather=clear&quality=high&resolution=native)。原生档会增加像素开销。按[实拍步骤](tests/browser/README.md)核对实际绘图区、屏幕倍率、相机和帧间隔。

晴天高档在海岸、针峰、巴音、港区和林场按[赛道可见天空](src/render/sky-visibility.mjs)与[受光表面](src/render/ground-bounce.mjs)估算一次漫反射回光。切换赛道时重新计算。针峰与巴音的高程网格用顶点记录云影和回光，避免与岩面纹理争用采样器。雾天这两张图和赤岩台地在地形上直接计算近光分布。雨天的[天空取材与处理](assets/lighting/sky/CREDITS.md#regional-storm-exposures)和[各地雨幕](src/weather/rain-banks.mjs)分别控制光源、风向与地面附近的能见度。

降雨时沿实际坡度和横断面计算排水，轮迹、肩沟和局部凹洼会影响表面水量和轮胎水花。巴音砂石与秋名排水渠保留本来的路面。视觉湿度不另改抓地力。高低档浏览器对照和每图实测条件见[驾驶记录](docs/V98-RSI.md)。

## 引擎声音

发车后按 **M** 切换静音。游戏在启用声音时只加载所选车的 [Sound 原创音库](assets/audio/sound/CREDITS.md)。每车按实际转速和负荷交叠怠速、低中高转与滑行片段。换挡、收油和涡轮泄压按事件触发。镜头位置和秋名山两侧山壁影响声场。加载或解码失败时才启用旧引擎回退。游戏转速与实车声学依据见[声音设计记录](assets/audio/ENGINE.md)。[实机录制和台架步骤](tests/browser/README.md#赤岩峡谷与八车声音)可重建八车试听对照。

## 画面与驾驶对照

桌面设备支持四重采样的半浮点目标时，场景在高动态范围下计算接触遮蔽、湿路反射和车轮曝光，再输出到浏览器。默认动态档按窗口长宽比换算像素预算。普通桌面上限为 1920×1080 个像素，DPR 至少 1.75 的桌面上限为 310 万个像素。仪表和菜单保持页面分辨率。以触控为主的设备和不支持该目标的设备沿用直接渲染。

桌面高档可用 [固定原生 · F40 晴](http://127.0.0.1:8090/?scene=mesa&circuit=desert&car=f40&quality=high&resolution=native) 或 [固定原生 · F40 雨](http://127.0.0.1:8090/?scene=mesa&circuit=desert&car=f40&weather=rain&quality=high&resolution=native) 检查细节。`resolution=native` 关闭动态缩放，按窗口尺寸乘设备像素比绘制，最高 829 万像素。它可能增加长帧。日常驾驶建议用默认动态档。打开[原图采集说明](tests/browser/README.md#赤岩原始像素)可按相同机位复现。

按住 **V** 检查轮辐和轮胎接地，松开回到原镜头。用 **C** 切换追车、低机位和引擎盖角度。真实驾驶复测方法见[浏览器复测说明](tests/browser/README.md)。

## 工程结构

```text
index.html / garage.html             赛道与车库入口
style.css / garage.css               两个入口的样式
src/                                 游戏运行逻辑
  app/                               入口与帧循环
  catalog/                           车型、路线与选项
  driving/                           物理、接触与驾驶反馈
  race/                              比赛、AI、训练和记录
  world/                             道路与地形
  vehicles/                          车辆与幽灵车
  weather/                           天气
  render/                            图形效果
  presentation/                      HUD 与音频
assets/                              按域的静态资源与配套解码器
tests/                               按领域和版本的回归、夹具
scripts/                             构建与验收入口
package.json                         可选的本地命令别名（无包依赖）
tools/                               离线资产工具与诊断
docs/                                交接、设计、实测记录
vendor/                              第三方固定版本库
dist/                                可重建的发布目录（不提交）
```

浏览器直接加载原生 ES modules 和仓库内固定版本的 Three.js。源码和发布包使用同一相对路径布局：两个 HTML 入口不改名，车模、贴图和音频按原 URL 读取。只有 `dist/` 用于发布；不要手改或提交它。此仓库从当前源码快照开始，不包含旧提交。历史文档中的提交号和机器实测仅作背景，不是这个仓库可检出的基线或当前验收结果。

| 要找什么 | 从这里开始 |
|---|---|
| 赛道、座驾、模式和存档键 | [内容目录](src/catalog/game-catalog.mjs) · [存档约定](docs/GAME-CATALOG.md) |
| 驾驶循环、操控和手机横屏 | [主入口](src/app/main.mjs) · [物理](src/driving/physics.mjs) · [触屏输入](src/presentation/touch-driving.mjs) |
| 车库、车型加载、地图和画面 | [车库入口](src/app/garage.mjs) · [车型](src/vehicles/car.mjs) · [道路](src/world/track.mjs) · [渲染模块](src/render/) |
| 离线打包与素材 | [发布包生成器](tools/package-static.py) · [素材来源与校验方法](tools/ASSETS.md) · [逐项署名](ASSET-CREDITS.md) |

## 开发与验收

维护工具使用 Python 3.9+、POSIX shell，完整回归推荐 Node.js 24 LTS。若本机有 npm，下面的快捷命令可直接运行，**不用 `npm install`**。没有 npm 时，原命令照常可用。

| 任务 | npm 快捷命令 | 原命令 |
|---|---|---|
| 开发预览：直接读取源码，修改后刷新 | `npm run dev` | `python3 -B tools/serve-local.py --directory .` |
| 只打包：生成 `dist/` 并检查两个页面的依赖 | `npm run package` | `sh scripts/build-static.sh --package-only` |
| 预览发布包：先打包，再在本机启动 | `npm start` | 使用上方「本地启动」两行命令 |
| 完整构建：源码回归、打包、资产锁校验 | `npm run build` | `sh scripts/build-static.sh` |
| 交付验收：完整构建，再跑打包后驾驶状态回归 | `npm test` | `sh scripts/foundation-check.sh` |

默认监听 `127.0.0.1:8090`；如端口被占用，使用 `npm start -- --port 8091` 或修改 Python 命令的 `--port`。自动化状态回归不等于浏览器实机画面或帧率测试，复现方式见[测试索引](tests/README.md)和[浏览器复测说明](tests/browser/README.md)。

- [秋名山与八车升级实测](docs/archive/haruna-release.md) · [工程结构与清理记录](docs/REPOSITORY-LAYOUT.md) · [维护交接与代码地图](docs/HANDOFF-6.3.md) · [V98 RSI 验收](docs/V98-RSI.md) · [内容注册和存档](docs/GAME-CATALOG.md) · [素材授权与出处](ASSET-CREDITS.md) · [渲染资产管理](docs/asset-layout.md)。运行时从本地按需读取；资产锁的范围及原始下载选项见 [tools/ASSETS.md](tools/ASSETS.md)。

静态服务器只需 `dist/`。这些命令不会部署或推送，驾驶和规则型 AI 对手都在浏览器运行。

## 使用许可

项目自有代码、文档和自有资产（仅限项目有权许可的部分）采用 [PolyForm Strict License 1.0.0](LICENSE)。Copyright © 2026 misaya-yang / Coastline GT. 允许许可规定的非商业使用，但不授予修改、制作衍生作品或再分发的权利；此项目为 source-available，而非 OSI 定义的开源软件。GitHub 服务条款允许的站内浏览与 fork，以及法定权利，不受本声明额外限制。

第三方车模、地理数据、材质、字体、声音和 Three.js 等各自保留[原许可证与署名](ASSET-CREDITS.md)，不受本项目许可的新增限制；车名与商标用于车型识别，不表示厂商认可。
