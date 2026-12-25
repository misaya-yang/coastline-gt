# 赛车渲染资产：哪些进仓，哪些留在外面

**这个仓库自带可玩的渲染资产。** 克隆后不需要 Git LFS、Blender、模型站账号或 R2 凭证。首次导入约有 126.6 MiB 的 `assets/` 和 2.0 MiB 的 `vendor/`（按文件字节计，不是首次进赛道的下载量）。最大单文件是约 9.62 MiB 的高档片岩材质 `assets/terrain/alpine-schist/schist-relief.webp`，无需为了它引入 LFS。

| 放在哪里 | 放什么 | 发布规则 |
| --- | --- | --- |
| `assets/cars`、`rivals`、`rally` | 车辆压缩网格、车库卡片、轮胎与车牌、AI 对手 | 位置是运行时接口。保留按车区分的来源、作者、许可和修改记录。部分模型目录中的 `rebuild/` 只用于开发，不进网站。 |
| `assets/terrain`、`track`、`road`、`lighting`、`fx` | 分级地形、路面、植被和工业物件、光照探针、天空和粒子 | 直接提交游戏会读的本地衍生物。不要按后缀删除“渲染产物”：`.geo`、`.bin.gz`、`.webp` 中有大量必需资产。地形约 95.3 MiB，是最大部分。 |
| `assets/audio`、`assets/type`、`vendor/three` | 八车引擎 MP3、已注明来源的 WAV、字体和 Three.js | 保留原始许可文件、音源署名和必要的加载器。不附加音乐或从商业游戏提取的录音。 |
| `tools/` 及各资产的 `SOURCES.*`、`CREDITS.md` | 下载清单、上游来源及摘要、Blender/Python/JS 烘焙工具和权利记录 | 和可玩资产一起进源仓。获准的上游数据按需取用；哈希验证内容，不等于有权再分发。 |
| 工作机或受控的美术归档 | Blender 母工程、原始 Sound WAV、原尺寸 GLB/HDR/GeoTIFF、比较用截图/录像、下载缓存 | 不随公开首提交上传。原始录音只有输入哈希随仓；确切母带及旧版中间模型并未全部开放。需要多年保留的**自有**母工程应另作有版本的私有备份，而非只放可清理的缓存。 |
| 本地 `dist/`、`.asset-cache/` | 网站副本及按需下载的原件 | 不进 Git。`dist/` 由构建脚本生成；不要反过来用它替换源目录。R2 如以后采用，只作为另经许可的制品分发，不是缺少授权的替代办法。 |

## 权限按来源，而非按目录

项目自有内容的授权见[根 LICENSE](../LICENSE)。对下列已有权利，根许可**不追加禁改或禁商用限制**。公开的是可玩的游戏，不是厂家授权的车辆/标识素材包。

| 实际打包的素材 | 分发时随行的权利与证据 |
| --- | --- |
| 8 台主车、对应近景对手、车库渲染图 | [逐车清单](../assets/cars/FLEET-CREDITS.md)、[对手说明](../assets/rivals/CREDITS.md)：八个原作者条目的精确 Sketchfab ID 均列为 **CC BY 4.0**。保留作者、来源、许可链接和修改说明；来自 Objaverse 或镜像不等于由镜像统一授权。Chiron 还保留中间制作者署名和创作者关于不要单卖模型的说明。车厂名称、造型及标识不是项目授出的商标权。930 单独的旧徽标/经销商贴纸图集由[原创中性贴图](../assets/cars/930/CREDITS.md#public-release-hood-art)替代。 |
| 3 台虚构拉力对手、港区 Tevy 模型、Poly Haven 扫描/天空等 | [拉力资产 CC0 全文](../assets/rally/CC0-LICENSE.txt)、[Tevy 模型清单](../assets/terrain/architecture95/SOURCES.json)、[Poly Haven 官方许可](https://polyhaven.com/license)。保留各变体及作者记录。森林的 [EZ-Tree](../assets/terrain/tree-v95/CREDITS.md) 是离线生成工具，MIT 文本随仓；不意味着所有树的摄影和几何采用同一许可。 |
| 赛道高程、卫星及地表 | [金雀花](../assets/terrain/ginestre-outcoast-CREDITS.md)：Mapzen/Tilezen 上游分来源、ESA WorldCover 2021 CC BY 4.0；[针峰](../assets/terrain/alpine-survey-CREDITS.md)：法国 IGN LiDAR HD、BD ORTHO 为 Licence Ouverte 2.0；[秋名山](../assets/terrain/haruna-geology/CREDITS.md)和[巴音布鲁克](../assets/terrain/bayin/README.md)：公共 GLO-30，另有 SRTM 和经修改的 2023 年 Sentinel 影像。分发 GLO-30 衍生数据时保留[根署名页的归属及免责条款](../ASSET-CREDITS.md#which-rights-travel-with-the-game)。不要把整片地形标为 CC0。 |
| 赤岩 / Fruita 地形、航空影像与岩壁照片 | [USGS/UGRC 3DEP](../assets/terrain/mesa-survey/README.md)、[美国本土 USDA NAIP](../assets/terrain/mesa-orthophoto/SOURCES.md)、[逐件归属 NPS / E. Van Ness 或 NPS 的摄影](../assets/terrain/mesa-beds/README.md)。记录为美国公有领域作品；并非任何 .gov 页面或第三方提供给公园的照片都能打包。参考图没有因此获得授权。 |
| 声音 | [五项 Freesound 录音](../assets/audio/CREDITS.md)：Jonas Jocys 的 Audi R8 引擎为 CC BY 4.0，另外四项为 CC0；默认八套 [OpenAI Sound 生成的引擎效果](../assets/audio/sound/CREDITS.md) 与这些后备实录分开。没有把未核实的旧 Aventador、Huracán、GT3 RS 循环包放回来。 |
| 第三方运行库与字体 | [Three.js r180](../vendor/three/LICENSE) 五个随仓文件（含许可）核对为上游原件；两款 [Barlow Condensed](../assets/type/CREDITS.md) WOFF2 与记录下载源字节一致，保留 [OFL 1.1](../assets/type/OFL.txt)。 |
| 自有场景、代码生成的零件与特效 | 按本项目许可，仅以自己拥有的权利为限。Bayin 的 `fx/mineral-powder.png` 是为粒子效果烘焙的体积数据，不是烟雾照片；底层复用的扫描、字体、地理数据或模型仍按各自许可处理。 |

## 加资产与检查

1. 在最接近资产的目录记录作者、作品标题、精确源地址、适用许可、版本或哈希、如何处理及输出路径。照片是“只看参考”还是“实际采样”要写清楚。上游软件仓库的 LICENSE 不自动覆盖里面所有模型、贴图、品牌或录音。
2. 先生成小体积、分级可加载的运行时包。在源仓运行 `node tools/fetch-assets.mjs --verify` 离线核对清单；它核对 92 个已锁定输出，并非逐件授权审核。新前盖贴图的可编辑 SVG 放在 `assets/cars/930/rebuild/`。
3. 用 `sh scripts/build-static.sh --package-only` 生成新的 `dist/`；再跑 `node tools/fetch-assets.mjs --verify --root ./dist`。从新构建目录验证，不向网站部署即可先发现缺失资源。若复制单项第三方资产，务必一并复制对应许可/署名，并遵守其条款。
4. 未核实来源（包括商业游戏提取件、购买但不能单独转发的素材、带无关厂家图稿的图集）先留在私有制作区。外部存储地址不能代替权限。若是核心运行时资产，先取得许可或替换成自制素材，验证包及画面，再公开；不要留 404 或要求玩家使用自己的凭证。
5. 日后若频繁修订几十至几百 MiB 的自有二进制母档，可单独评估带锁定的 LFS 美术仓或带版本号/哈希的对象存储。不把当前小型纹理一律迁出普通 Git。[GitHub 的单文件限制](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)和[Git LFS 的指针机制](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage)解释了两者的取舍。
