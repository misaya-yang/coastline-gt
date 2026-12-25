# NVIDIA Rally 视觉参考与来源记录

核对日期 2026-12-25。Coastline GT 只将该演示作为雨中森林、座舱视角和天气层次的视觉参考。下列来源清单记录外部示例自身的构成。项目已有的游戏资产按本项目各自的署名文件登记。 [Coastline GT 资产署名](../../ASSET-CREDITS.md)

## 官方来源与完整性

| 对象 | 已核对记录 |
| --- | --- |
| 演示网页 | 官方 README 链接到 **A rally in the rain · nano-code2video**。演示网页 HTML 反向链接 NVIDIA 仓库和 `code2video-rally`，并指向 OpenAI Voyager 的原始演示。核对只读取 HTML 与公开说明。 [交互演示](https://nanolize.github.io/nanolize-rally/) · [固定提交的 README](https://github.com/NVlabs/nanolize/blob/ca020d34cd4eb42bf7c956b8b2e1a465afeca25d/README.md) · [OpenAI Voyager](https://openai.com/index/voyager/#animation-and-game-development) |
| Rally 分支 | 官方远端是 `https://github.com/NVlabs/nanolize.git`。本地单分支浅克隆的 HEAD 和远端 `refs/heads/code2video-rally` 均为 `ca020d34cd4eb42bf7c956b8b2e1a465afeca25d`。该提交树 121 个文件。未见独立的 `LICENSE`、`COPYING` 或 `NOTICE` 文件，抽查并搜索整棵提交的文本未见覆盖演示代码的 SPDX 标识或许可声明。供应商清单另有资产和字体许可证。 [固定提交目录](https://github.com/NVlabs/nanolize/tree/ca020d34cd4eb42bf7c956b8b2e1a465afeca25d) |
| NVlabs 主分支 | 同日远端 `main` 为 `b922c40d157a5a8aa7e4f6f7a6244cc983e04ba3`，其根 `LICENSE` 标明 NVIDIA 版权与 Apache License 2.0。Rally 提交单独按其文件与声明核对，主分支的许可证不作为引入 Rally 脚本或媒体的依据。 [NVlabs 主分支固定许可证](https://github.com/NVlabs/nanolize/blob/b922c40d157a5a8aa7e4f6f7a6244cc983e04ba3/LICENSE) |
| Coastline GT | 已跟踪的仓库根目录未见统一 `LICENSE`、`COPYING` 或 `NOTICE`。项目各项素材、第三方库和字体按各自署名及许可记录核对。此记录不给 Coastline GT 指派统一许可证。 [资产署名](../../ASSET-CREDITS.md) · [Three.js 许可](../../vendor/three/LICENSE) · [字体署名](../../assets/type/CREDITS.md) |

本地针对该浅克隆运行系统 `shasum -a 256 -c SHA256SUMS`。清单中 120 项全部匹配，覆盖 121 个跟踪文件中除清单自身外的全部文件。`SHA256SUMS` 文件摘要为 `72255df23966c65692eaaf2526a35cf63924e1efd093f29e0fa98dad06151498`，`scene/sources.json` 摘要为 `c65b77edb0d70d8adec7724658e496139fb9e6f439e5707dac9ae58dc8058f64`。这些校验覆盖提交里的本地文件，外链素材包仅核查清单字段，未下载或重算其文件摘要。 [固定提交 SHA256SUMS](https://github.com/NVlabs/nanolize/blob/ca020d34cd4eb42bf7c956b8b2e1a465afeca25d/SHA256SUMS) · [固定提交输入清单](https://github.com/NVlabs/nanolize/blob/ca020d34cd4eb42bf7c956b8b2e1a465afeca25d/scene/sources.json)

## 第三方输入清单

| 类别 | 供应商、许可与来源 |
| --- | --- |
| 七套模型 | Rally 清单将枯枝、岩石、灌木和树桩列为 Poly Haven CC0 1.0。包含 7 个模型 ID 及 30 条该供应商的模型输入文件记录。 [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01) · [Rock 07](https://polyhaven.com/a/rock_07) · [Rock 09](https://polyhaven.com/a/rock_09) · [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) · [Shrub 02](https://polyhaven.com/a/shrub_02) · [Tree Stump 01](https://polyhaven.com/a/tree_stump_01) · [Tree Stump 02](https://polyhaven.com/a/tree_stump_02) · [Poly Haven 资产许可](https://polyhaven.com/license) |
| 地面、路面和树皮 | Rally 清单 32 条贴图读取记录中 30 条来自 11 个 Poly Haven 资产，2 条取自 ambientCG Ground037 的颜色及位移图。供应商均标明 CC0 1.0。 [Asphalt 01](https://polyhaven.com/a/asphalt_01) · [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) · [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) · [Pine Bark](https://polyhaven.com/a/pine_bark) · [Brown Mud 02](https://polyhaven.com/a/brown_mud_02) · [Brown Mud Dry](https://polyhaven.com/a/brown_mud_dry) · [Dirt Floor](https://polyhaven.com/a/dirt_floor) · [Forrest Ground 01](https://polyhaven.com/a/forrest_ground_01) · [Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02) · [Sandy Gravel](https://polyhaven.com/a/sandy_gravel) · [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry) · [Ground037](https://ambientcg.com/a/Ground037) · [ambientCG 许可](https://docs.ambientcg.com/license/) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 字体 | Rally 输入清单固定 Inter 4.1 与 JetBrains Mono 2.304 的上游发布 ZIP 及各成员摘要，共 7 个 TTF 和 3 个许可或作者文件。Rally 场景说明记载两款字体使用 SIL Open Font License 1.1。随程序捆绑字体需保留版权声明及许可证。字体文件本身不可单独出售。若修改带保留字体名称的字体，衍生版使用保留名称须取得权利方书面许可。分发的字体及衍生字体继续使用 OFL。Coastline GT 的本地 Archivo 和 Barlow Condensed 另有来源和许可。 [Inter 4.1](https://github.com/rsms/inter/releases/tag/v4.1) · [JetBrains Mono 2.304](https://github.com/JetBrains/JetBrainsMono/releases/tag/v2.304) · [SIL OFL 1.1](https://openfontlicense.org/open-font-license-official-text/) · [Coastline GT 字体署名](../../assets/type/CREDITS.md) |

上述模型、贴图和字体是 **Rally 演示的输入清单**。通过该演示得知供应商资产名称时，Coastline GT 的导入记录仍以供应商原始单项资产页、原文件版本与校验值为准，并记录作者、许可与实际改动。本轮静态核对未将任何 Rally 外链输入包下载至项目。如后续复用供应商资产，以项目自己的消费文件和资产署名登记。 [Coastline GT 地区 PBR 清单](../../assets/terrain/regions/SOURCES.json) · [Coastline GT 音频署名](../../assets/audio/CREDITS.md)

## 参考与排除范围

- 保留外部作品标题和网页链接作视觉对照。页面及 README 提供的具体车辆、司机、镜头动画、场景、雨滴、水花和声音是原演示内容，未作为项目输入。范围包括 `rally.py`、`clay/`、`scene/`、`render/`、`water/`、`post/` 的脚本和数据，以及 Slurm、缓存、预生成 Blender 资源、演示 PNG/JPG、4K 视频、混音和事件表。两个 OpenAI 参考帧也仅由 Rally 原说明链接识别。审计未运行 NVIDIA 脚本或调度任务，未下载 Blender 场景、发布 ZIP 或演示片。 [Rally README](https://raw.githubusercontent.com/NVlabs/nanolize/ca020d34cd4eb42bf7c956b8b2e1a465afeca25d/README.md) · [Rally 场景与资产说明](https://github.com/NVlabs/nanolize/blob/ca020d34cd4eb42bf7c956b8b2e1a465afeca25d/scene/README.md)
- 对审计时 Coastline GT 的 `git ls-files --cached --others --exclude-standard` 结果（包含尚未跟踪的工作文件，排除构建输出和忽略项）用体积及 SHA-256 比对 Rally 清单中的 120 个文件，未发现整文件字节匹配。该核对范围限于快照、提交所含文件和整文件内容。公开网页链接已经单独登记。
- 项目 `assets/rally/` 的 Basalto、Ágata 和 Chapada 是此前已有的巴音对手车，来自独立的 Kayque Rotondo 模型项目。项目保留原车型、轮圈和涂装，做了批处理、纹理重排和轮组挂载，许可证与本次 NVlabs 参考分开。 [现有巴音对手车署名](../../assets/rally/CREDITS.md) · [Kayque Rotondo 来源提交](https://github.com/kayquer/rally-cars-low-poly-3d-models/tree/70d382085dd75faba353426650068d952a760d0a)

## Coastline GT 功能实装明细

| 模块 | 游戏内实现与边界 |
| --- | --- |
| 轮胎和悬挂 | [车轮接地](../../src/driving/wheel-dynamics.mjs)与[整车求解](../../src/driving/physics.mjs)接收实际控制输入、每轮路面高度、轮速和载荷，以联合滑移处理牵引和制动。整车固定为 120 Hz。程序接口允许轮胎单步内计算 1、2 或 4 次，公用游戏入口使用 1 次。对应 NVIDIA 的[参考脚本](https://github.com/NVlabs/nanolize/blob/ca020d34cd4eb42bf7c956b8b2e1a465afeca25d/scene/simulate.py)每秒记录 480 次，每次再做 14 次内部步进，行程和演出按时间组织。两者计算量及输入方式不同。 |
| 乘员与器材 | [八车座舱挂点](../../src/vehicles/cabin-fit.mjs)、[方向盘握持](../../src/vehicles/driver-hands.mjs)、[驾驶镜头](../../src/render/cockpit.mjs)、[后视镜](../../src/render/driver-mirror.mjs)与[八车轮舱](../../assets/cars/axles/CREDITS.md)由游戏车模实测布置。手的位置随转向变化，采用有限转角的双手持盘。 |
| 湿路与玻璃 | [路面水膜](../../src/weather/water-film.mjs)、[车轮水雾](../../src/weather/wheel-spray.mjs)和[风挡雨刷](../../src/render/windscreen.mjs)使用可驾驶路面、车速、接地点、玻璃坐标和实时相机。没有播放预先算好的雨景。 |
| 森林资产 | 灌木和断枝直接取自 Poly Haven 的 [Shrub 02](https://polyhaven.com/a/shrub_02)、[Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01)。复用项目中已有的苔岩与森林落叶。相应的[模型哈希、作者和简化](../../assets/terrain/woodland-v98/UNDERSTORY-SOURCES.md)与[地面来源](../../assets/terrain/woodland-v98/CREDITS.md)保留原授权。 |
| 声音 | 八套车声使用已有的 [OpenAI Sound 素材](../../assets/audio/sound/CREDITS.md)，改装后的供体、转速、负荷及换挡驱动混音。车内阻尼及湿轮声随视角及实际水膜变化。未使用参考演示声音，也没有将未成功取回的补录音效加入游戏。 |
| 产物 | 浏览器使用原有 WebGL 2 引擎。另可[离线导出标准模型](../../tools/interchange/README.md)供 Blender 继续编辑。浏览器画面、受控输入回放和离线模型检查各自保留来源。 |
