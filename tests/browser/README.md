# 实机驾驶复测

在开发机使用安装好的 Chrome、Python Playwright、ffmpeg、ffprobe。可用 `CHROME_BIN` 指定浏览器。带仪表录像另需与 Playwright 版本匹配的编码器，可用 `python3 -m playwright install ffmpeg` 装入测试环境。构建和运行游戏本身没有这些测试依赖。

先用 `sh scripts/build-static.sh --package-only` 打包，再启动 `python3 tools/serve-local.py --port 8090 --directory dist`。在另一终端执行下列命令。每种录制用独立目录，以免同名车辆文件覆盖。

```sh
capture=tests/browser/drive-replay.py
out=$(mktemp -d)
python3 "$capture" --output "$out/start"
python3 "$capture" --output "$out/corners" --bends --only 5 2 4 3
python3 "$capture" --output "$out/sector" --section hairpin --only 0 1 2 3 4 5 6
python3 "$capture" --output "$out/braking" --load --only 1 0
python3 "$capture" --output "$out/quarter" --quarter --only 4 0 6 1
python3 "$capture" --output "$out/timing" --live solo --only 5
python3 "$capture" --output "$out/grid" --live rivals --only 4
```

| 编号 | 赛道 | 车 | 天气 |
| --- | --- | --- | --- |
| 0 | 赤岩台地 | F40 | 晴 |
| 1 | 巴音布鲁克 | R8 | 晴 |
| 2 | 秋名山 | GT-R | 晴夜 |
| 3 | 桤木林场 | GT3 | 晴 |
| 4 | 子午港区 | AMG GT | 雨 |
| 5 | 金雀花海岸 | 930 | 晴 |
| 6 | 针峰山口 | Chiron | 晴 |
| 7 | 桤木林场 | SVJ | 雾 |

起步序列按 W、N、S 和两次 C 输入，直行到接近护栏，用于检查高速纹理、擦栏和视角切换。受控序列从实际 WebGL 2 画布读取，固定随机种子，按 60 Hz 时间戳执行游戏循环，每两个渲染帧取一帧，以 30 fps 编码。画布片不含界面或声音。前后版本比较应逐帧检查 JSON 中的时间、位置、航向、速度、里程、碰撞、在道状态和机位；只比较具有相同机位和输入的版本。

`--live` 保留浏览器时钟和页面合成，包括菜单、仪表和倒计时。WebM 的编码帧率不能用于测性能。`--bends`、`--section`、`--quarter`、`--load`、`--live` 与 `--lap` 由 `line-driver.js` 读取弯道前方曲率和实时车况，向原输入接口提供虚拟摇杆和踏板值。游戏掌握车辆位置、碰撞、天气、计时和检查点。

## 同输入复测与原地换车

```sh
python3 tests/browser/keyboard-bends.py --output "$out/keys"
python3 tests/browser/keyboard-bends.py --line attack --output "$out/keys"
python3 tests/browser/keyboard-bends.py --line early --output "$out/keys"
python3 tests/browser/keyboard-bends.py --line lap --output "$out/keys"
python3 tests/browser/car-change.py --output "$out/change"
python3 tests/browser/device-fallback.py --output "$out/software"
```

前四条通过 Chrome 发送真实键盘事件，固定动画回调间隔。脚本从发车位或练弯入口启动，不修改车辆位姿。以每秒 60 拍记录输入，例如 `156w,48as` 表示 W 持续 2.6 秒，接着 A 和 S 同按 0.8 秒。用 `--baseline` 在旧版本记录相同的按键，中途失误也会保留下来。对比输入时间时要同时看里程，碰撞后两台车的位置会分开。金雀花的进攻跑法在长弯提早卸油再回正，`early` 则演示抢先打方向仍会出界。帧率另用 `endurance.py` 量实际时间。

加上 `--line lap` 后，F40 沿经典线跑完五道门，出最后一个弯按下氮气。脚本核对接触与离道、结算、回车重开和刷新后保留的最佳成绩。

原地换车脚本依次验证装配失败后仍可驾驶、八台车的图形上下文与成绩槽、车库返回及原地改装。测试会刻意让首个 GT-R 请求失败一次。软件绘制脚本在单独的 Chrome 进程中模拟缺少 WebGL 2 和仅有 SwiftShader 的情况。硬件性能需要另外实测。

## 冷启动、帧间隔与整圈

### 选图、选车与天气时间

运行 `python3 tests/browser/paddock-check.py --output /tmp/coast-paddock`。桌面、仿真手机横屏和竖屏分别从现有发车设置切换到秋名山、F40、雨天和白昼，再用键盘或触摸踏板实际发车。核对八图八车选项、赛道轮廓、取消与焦点、实时状态、界面溢出和 WebGL 2 硬件渲染。输出原始 PNG 与 JSON。竖屏设定完成后旋转至横屏驾驶。

### 动态天气

运行 `python3 tests/browser/dynamic-weather.py --output /tmp/coast-shower`，用真实浏览器时钟与游戏手柄接口跑金雀花海岸 1 号天气。加 `--stationary` 并另选输出目录可在发车线获取固定机位对照。四个时点分别记录干地、降雨、停雨后仍有积水、路面重新干燥的画面和物理读数。使用 `node tests/regression/v98/test-v98-dynamic-weather.mjs` 单独校验不同种子、AI 同步、八车制动和存档分组。

### 手机横屏与安全暂停

对本机测试服务运行 `node tests/browser/phone-grid.mjs http://127.0.0.1:8090 /tmp/coast-phone-grid`。需要本机 JS Playwright（若不在当前项目，设置 `PLAYWRIGHT_ROOT` 为已安装它的项目目录）与 Chrome，可用 `CHROME_BIN` 指定。检查两组触屏尺寸下的竖屏选车、赛道和天气选项、练习撤回、发车等待、横屏 WebGL 与可触及按钮、比赛中旋转冻结计时/位置以及手动续跑。PNG 和 JSON 写在输出目录，不打包到网站。这是浏览器设备仿真，不是真机 Safari 帧率。

同一环境还可运行 `node tests/browser/touch-controls.mjs http://127.0.0.1:8090 /tmp/coast-phone-input`。它从正常菜单触摸发车，以 Chrome 多点触摸协议持续按油门、滑动转向并移动右拇指切换制动、手刹和氮气；检查引擎的转向量、速度与航向、第三指制动优先级、取消和恢复归零。PNG 和原始 JSON 给出视口、绘图区和桌面 GPU 名称；手指舒适度仍需真机判断。

单独执行，在稳态测试期间避免同时编码或跑其他 GPU 作业。基线可另起只读本地服务并传 `--url http://127.0.0.1:8091`。原版与候选使用相同视口和设备像素比。

```sh
python3 "$capture" --output "$out/perf" --perf 240
python3 "$capture" --output "$out/fullhd" --width 1920 --height 1080 --perf 360 --only 4 3
python3 "$capture" --output "$out/uhd" --width 3840 --height 2160 --perf 360 --only 4 3
python3 "$capture" --output "$out/laps" --lap
```

- 每个样本创建新的浏览器上下文。浏览器进程、操作系统及 GPU 着色器缓存可能已预热。记录芯片、浏览器、视口、实际绘图区、缩放、阴影与深度合成是否启用。
- `menu` 是页面导航后观察到菜单就绪的时间，`ready` 是车辆可发车且开始按钮解锁的时间，单位毫秒。`loading.art`、`loading.assets`、`loading.firstFrame` 和 `loading.warm` 从主模块起算，分别表示区域美术、启动资源、提交首帧与预热结束。它们与前两项起点不同。
- `--perf`、`--lap` 不安装录制时钟、不拷贝像素。记录原生 requestAnimationFrame 间隔、p50/p95/p99。`--lap` 从计时启动一直跟踪到冲线，断言所有点位和进度、零离道和无显著碰撞。轨迹每 60 帧保存一次时间、沿程米数、速度、检查点、渲染倍率、绘制调用和三角形数。用于分析的后两项不能替代画质或速度判断。
- 另可用 `node tests/driving/compare-packages.mjs /path/to/original /path/to/candidate` 对两个已解包的本地版本分别创建赛道、车辆和天气，按相同输入比较 168 组模拟。此命令不打开浏览器，不包含车身表现、胎噪与镜头的主观评定。

## 显示分辨率压力对照

```sh
python3 tests/browser/measure-resolution.py --output "$out/budget" --frames 240
```

只连本机。两组均使用 3840×2160 视口、DPR 1 和相同油门输入。默认组保留项目设置。压力组在隔离上下文收到光学模块时，仅放开像素预算和多重采样目标上限，验证真实渲染 3840×2160 场景的代价。保留原自适应质量逻辑，记录倒计时、行驶过程中每次绘图区、阴影和倍率的变化。游戏源码和构建包不被改写，压力组单独标注为实验。检查结果时还要看实际分辨率和阴影降级时间。帧间隔反映浏览器调度和整条绘制路径，不能当作单独的 GPU 执行时间。

## 赤岩峡谷与八车声音

使用安装版 Chrome，服务指向本地构建。下列脚本跑在浏览器里。对照旧版时，把旧静态目录在本机另起端口，保留原始 WAV、遥测和同次采样的 JSON。

```sh
out=$(mktemp -d)
python3 tests/browser/mesa-frames.py --output "$out/high" --quality high
python3 tests/browser/mesa-frames.py --output "$out/low" --quality low
for weather in clear rain; do
  for quality in high low; do
    python3 tests/browser/mesa-drive.py --url http://127.0.0.1:8090 --output "$out/max" --quality "$quality" --weather "$weather" --seconds 22
  done
  python3 tests/browser/mesa-film.py "$out" "$weather"
done
```

`mesa-frames.py` 以固定时间戳驱动游戏，输出同车同输入的七个画面及相机位置。雨天按游戏的湿地抓地计算，比较不同构建时应在同一天气内配对。录像使用原生时钟和生产混音的独立输出。性能脚本默认关闭录制和音效，加 `--audio` 可启用生产混音，进程采样要求 macOS。Chrome 的 RSS 和 JavaScript 堆都不等同于显存。浏览器配置目录每次新建，系统与驱动缓存可能复用。

八车实驾录音、台架与回放页还需要 NumPy。台架把真实混音器送入 OfflineAudioContext，模拟相同转速和车速下的不同负载。驾驶使用游戏内自动换挡。实车来源和各车建模范围见 [引擎说明](../../assets/audio/ENGINE.md)。

实驾录音默认在静音 Chrome 进程中以内部分支采集。因设备调度出现采集问题时，可用 `--silent-sink` 让该次测试的 Web Audio 在无设备输出的情况下运行。两种模式使用相同的 PCM 完整性判定。 [Chrome 无设备输出说明](https://developer.chrome.com/blog/audiocontext-setsinkid)

```sh
for version in before after; do
  url=http://127.0.0.1:8091
  telemetry=pad
  driver_flags=""
  dyno_flags=""
  if test "$version" = after; then
    url=http://127.0.0.1:8090
    telemetry=state
    driver_flags="--expect-native --strict-pcm --retry-pcm 2"
    dyno_flags="--expect-native"
  fi
  python3 tests/browser/fleet-audio.py --url "$url" --telemetry "$telemetry" --hold 3.2 $driver_flags --output "$out/audio/$version"
  python3 tests/audio/engine-dyno.py --url "$url" $dyno_flags --out "$out/dyno/$version"
done
python3 tests/audio/engine-listening.py --root "$out" --out "$out/listen"
python3 tests/audio/engine-cpu.py --baseline http://127.0.0.1:8091 --url http://127.0.0.1:8090 --out "$out/cpu.json"
```

按距离额外采集 500 米位置时给 `mesa-frames.py` 加 `--station`。整圈可用 `python3 tests/browser/drive-replay.py --lap --mesa high --mesa-weather clear --width 1440 --height 810 --output "$out/whole"`。将画质、天气改为 `low` 和 `rain` 可检查雨天低档。

## 普通赛道的六图对照

把冻结的原版与候选放在不同本机端口。下面按相同车型采集金雀花、针峰、巴音、秋名、桤木和港区。秋名山默认夜景，`--time day` 切换白天。`--legacy-high` 用于缺少 `scene` 或 `quality` 遥测的旧普通赛道高档。

```sh
base=http://127.0.0.1:8091
candidate=http://127.0.0.1:8090
out=$(mktemp -d)

python3 tests/browser/regional-frames.py --url "$base" --legacy-high --quality high --output "$out/frames-before"
python3 tests/browser/regional-frames.py --url "$candidate" --quality high --output "$out/frames-after"

python3 tests/browser/mesa-drive.py --url "$base" --legacy-high --batch regional --quality high --weather both --seconds 8 --output "$out/perf-before"
python3 tests/browser/mesa-drive.py --url "$candidate" --batch regional --quality high --weather both --seconds 8 --output "$out/perf-after-high"
python3 tests/browser/mesa-drive.py --url "$candidate" --batch regional --quality low --weather both --seconds 8 --output "$out/perf-after-low"
```

- `regional-frames.py` 默认每图晴雨各一组。每组用虚拟手柄跑起步段，再进选定的原生练习路段。四张图分别取起步远景追车、侧后近景、低机位进弯和练习路段半程的引擎盖机位。`capture.json` 记录车姿、镜位、FOV 和绘图区。前后只配对相同天气、沿程、镜位和车姿。固定时间戳图像用于美术对照，帧间隔另采。
- 两个脚本都可用 `--circuit alpine --car chiron` 只跑一图，也可用 `--circuit desert --car f40` 跑普通赤岩台地。`mesa-drive.py` 省略 `--circuit` 和 `--batch` 时仍使用赤岩峡谷样板。实拍加 `--section ridge --views low hood` 可只取后段练习机位，为不同练习段指定各自输出目录。
- `mesa-drive.py` 每项重新启动 Chrome 和临时配置目录，采集四种镜位的原生 rAF、启动时间、实际绘图区和 RSS。八秒档用于起步短测。延长时长可比较更远的路段，最终沿程和离道状态保存在原始数据中。性能批次与截图分时执行，保持相同设备、视口、DPR、采样时长和本机负载。

## 赤岩原始像素

新版本的桌面高档接受 `resolution=native`，保留 HDR、深度、四倍采样和场景效果。当前内屏在系统中为 1512×982 点、DPR 2，面板 3024×1964。换设备时应把真实逻辑分辨率和 DPR 交给脚本。固定模式的像素数上限为 3840×2160。

```sh
out=$(mktemp -d)
python3 tests/browser/retina-capture.py --output "$out/photos" --width 1512 --height 982 --dpr 2
for mode in dynamic native; do
  python3 tests/browser/mesa-drive.py --quality high --weather both --retina "$mode" --seconds 10 --output "$out/retina"
done
```

- `retina-capture.py` 使用 Chrome 硬件 WebGL 2，在相同输入和 60 Hz 时间戳下驾驶到 500 米，引擎盖机位。它分别记录真实 MSAA 渲染缓冲分配与 WebGL 绘图区尺寸，并校验相机、视场角、速度和车姿。只对不支持原生开关的历史包传 `--legacy`，该模式只为测量在临时页面解除旧版像素上限。
- 同一次绘制输出 Canvas 无损 PNG 与质量 0.95 的浏览器 JPEG。FFmpeg 只对解码出的 RGBA 行取子矩形并写入 PNG。逐字节检查每个裁切与对应源图，裁切坐标在 `capture.json`。不同尺寸的图按投影高度定位同一对象中心，384×216 像素覆盖的实际范围不同。
- 冻结比较中的动态系数常为 1。实际帧耗与缩放须另看 `mesa-drive.py` 的原生时钟、`frames` 和 `drawingDistribution`。上面第二个命令的屏幕参数为此处记录的内屏尺寸。
- 赤岩后半圈的定点图片使用 `mesa-frames.py --station --loop`。带游戏混音的取证用 `python3 tests/browser/mesa-film.py "$out/bayin" clear --circuit bayin --loop`。省略 `--loop` 只录短段，省略 `--circuit` 使用峡谷 F40。完整计时驾驶保存所有检查点、离道帧数、冲击与转速轨迹。
- 在 `regional-frames.py` 的命令末尾加 `--lossless` 可直接保存原始 WebGL 绘图区的 PNG。实车引擎盖位置更新后，先分别检查 `cameraPosition` 和 `cameraFov`。只要镜位变化就不要把这一对归入严格同机位样本。
- 用 `python3 tests/browser/mesa-film.py "$out/pass-rain" rain --circuit alpine --car svj --loop` 可另录针峰雨圈。冲线后 `s` 已进入下一圈，距离应按 `trackLength` 读取。确认 `end.mode` 为 `finished`，检查点全部经过，再核查 `drive.impact` 与 `drive.offroad`。录像编码与帧间隔采样分开运行。
- `mesa-film.py --native` 使用游戏的固定原生档，在默认的 1440 × 810 视口下逐帧记录 `drive.buffers`。动态档录制过程中画布可能改变尺寸，压制后只看 MP4 的标称宽高无法确认原始帧分辨率。用 `ffprobe -v error -select_streams v:0 -show_entries frame=width,height -of csv=p=0 drive.webm | sort | uniq -c` 复核实际保存的 WebM，输入文件名按天气替换。

如需对比发车和后段急弯，可在两个构建各自的服务端口上运行以下命令，分别指定输出目录。晴雨用四个镜头，雾天另取追车和引擎盖镜头检查灯光与高程材质是否同时生效。遇到 WebGL 程序链接错误或缺图应单独复测该赛道。

```sh
python3 tests/browser/regional-frames.py --url "$base" --weather both --lossless --output "$out/routes"
python3 tests/browser/regional-frames.py --url "$base" --weather fog --lossless --views chase hood --output "$out/routes"
python3 tests/browser/mesa-film.py "$out/haruna" rain --url "$base" --native --circuit akina --section hairpin
```

`--section` 支持 `coastal`、`ridge`、`hairpin`，通过练习菜单进入，使用游戏手柄输入驶至该段终点。跑完整圈请改用 `--loop`。录像保留游戏的 Web Audio 混音。对照时在同一天气内核对相机坐标、视场角、车位和车速，勿把晴雨两次驾驶视作同一个物理状态。

### 完整页面、仪表和路线图

下列命令在 Chrome WebGL 2 中使用实际方向和油门输入。第一组和第二组用受控时钟复现同一辆车的相同动作。第三组按真实时间录制，性能测量另用 `mesa-drive.py`。

```sh
python3 tests/browser/driving-hud.py --output "$out/hud/current"
python3 tests/browser/driving-hud.py --output "$out/hud/current" --weather rain --layout desktop window
python3 tests/browser/mesa-film.py "$out/hud/driving" clear --native --hud --loop
```

- 页面截图包含 WebGL、HTML 与 SVG。每个布局的 JSON 记录窗口、像素比、PNG 像素尺寸、绘图区、速度、车位、相机和仪表边界。`--reference --url http://127.0.0.1:8093` 可配合另一个端口上的旧包及单独的输出目录拍摄基线。选赛镜头随排版变化，驾驶镜头按相同时间和输入核对。
- 按下手刹后核对提示与转速刻度的间距。点按小地图进入暂停，拖动和键盘操作必须只改变查阅位置。返回赛道时同一个 SVG 回到原位。触控尺寸属于桌面浏览器模拟。
- `--hud` 从 Chrome 合成器取带时间戳的屏幕帧，同时录制当次驾驶的双声道音频。需要 FFmpeg。MP4 以 30 帧每秒封装，重复帧不能计作游戏渲染帧。此模式的 WebM 是混音音轨，未开启时沿用原来的画布录制。`--loop` 会额外保存完赛页 PNG。

### 冷热启动、GPU 与触屏边缘

普通七图用下面的矩阵复测。每场各启动一个新的 Chrome 配置，退出后才开始下一场。不要同时录屏、跑离线渲染或启动另一场。这里包含原赤岩台地，独立的 Fruita 样板仍按原命令测试。

```sh
python3 tests/browser/mesa-drive.py --url "$candidate" --batch tour --weather all --quality both --seconds 8 --output "$out/routes-final"
python3 tests/browser/gpu-passes.py --url "$candidate" --circuit akina --weather rain --screen desktop --ticks 377 --output "$out/akina-passes"
```

首进取本次本地页面导航起点至可发车的 `launchMs`，不含浏览器进程启动。浏览器配置为空，操作系统文件缓存和 GPU 驱动的着色器缓存可能保留。帧间隔取倒计时后的原生 rAF，`frameTiming` 记录均值、P95、P99、最大间隔和样本数。四段视角按追车、侧后、低机位、引擎盖顺序切换，同一地图各档使用相同的路线控制器。用 `drawingDistribution` 查看全程实际绘图区，用 `gl.atLaunch`、`gl.atFinish`、`warnings` 和 `errors` 查 WebGL 状态。程序会拒绝软件渲染、着色器报错、丢失上下文及不干净的驾驶。

建议把相同构建再交错重测，尤其要检查单帧尖峰。60 Hz 下的短测无法区分低于一帧预算的成本。单独运行分项脚本，读回像素并对比固定镜位下某一步骤打开和关闭的耗时，不能把各项相加。低档依然是同一台机器，不能用来判断其他硬件达标。

关闭其他测量窗口和录屏。每条命令单独运行，等浏览器退出再测下一条。

```sh
python3 tests/browser/paired-frames.py --output "$out/visits" --screen dynamic native standard phone
python3 tests/browser/gpu-passes.py --output "$out/passes" --screen dynamic native
python3 tests/browser/touch-edges.py --output "$out/edges" --matrix
python3 tests/browser/touch-edges.py --output "$out/high" --quality high
```

- 同一场景、天气和绘图区设置共用一个新 Chrome 进程。首次访问后导航到空白页，再回到相同 URL，保留浏览器缓存。冷启动指新浏览器配置，系统文件缓存和着色器缓存可能保留。查阅 `transfers` 可核实资源命中率。加载按页面导航到允许发车计时。沿用 `mesa-drive.py` 的原生帧时钟、手柄输入和四段镜头，记录逐帧尺寸、动态比例和分位数。测量时静音。
- GPU 定位使用冻结驾驶帧，记录完整绘制、场景加单次复制、保留上次地面倒影视图等分组。每次绘制后用 `readPixels` 等待完成，防止重复清屏合并。包括主线程提交与回读成本，各组不能相加，也不能换算游戏帧率。仅在分析页注入测量代码，游戏包内不含该探针。
- 触屏矩阵固定 393 × 852 CSS 像素和 DPR 2，用同一个车速与机位测试 1.12 和 1.60 两个像素比，各自开关默认帧缓冲抗锯齿。记录 WebGL 实际采样数。前缀 `game` 使用原始游戏配置，数字前缀是诊断控制组。`-canvas.png` 为场景绘图区，普通 PNG 为浏览器合成页。两者都直接导出。模拟触控仍运行在 Mac 的 GPU 上。

## 八车车库

本地静态服务器启动后，可以复测桌面与触屏横屏车库。

```sh
python3 tests/browser/garage-showroom.py --base-url http://127.0.0.1:8090/ --output /tmp/coast-garage --drive
```

脚本在 Chrome WebGL 2 中切换全车系，检查视角、触屏拖动、赛道形状及选项传递，并附上实机原图和加载时间。启用 `--portraits` 会保存各车型正面与后侧 720 × 428 原图。项目中的 `garage-front.webp` 和 `garage-rear.webp` 使用这组原图编码为 WebP，质量参数 88，车型署名见 [FLEET-CREDITS.md](../../assets/cars/FLEET-CREDITS.md)。

## 秋名山昼夜、驾驶和旧纪录

先把上一版导出到独立目录作为 `$old`。使用与当前构建相同的 Node 主版本。`route-saves.py` 仅访问回环地址，在隔离的浏览器上下文中写入测试用的旧纪录并核对所有 168 个计时槽。实机发车覆盖八个代表组合。脚本不读取个人浏览器档案。

```sh
base=http://127.0.0.1:8090
out=$(mktemp -d)
old=$(mktemp -d)
git archive fe822e3 | tar -x -C "$old"
python3 tests/browser/route-saves.py --url "$base" --baseline "$old" --output "$out/routes"
for clock in day night; do
  python3 tests/browser/regional-frames.py --url "$base" --output "$out/$clock" --circuit akina --time "$clock" --weather both --native --lossless
done
python3 tests/browser/akina-handling.py --url "$base" --type drift --view quarter --time day --quality high --width 1920 --height 1080 --video --output "$out/drift"
python3 tests/browser/akina-handling.py --url "$base" --type grip --weather rain --time day --quality high --width 1440 --height 810 --video --output "$out/grip"
python3 tests/browser/mesa-film.py "$out/film" rain --url "$base" --circuit akina --car gtr --native --time day --section hairpin
python3 tests/browser/mesa-drive.py --url "$base" --output "$out/perf" --circuit akina --quality both --weather rain --time night --seconds 20 --reload --audio
python3 tests/browser/mesa-drive.py --url "$base" --output "$out/perf" --circuit akina --quality low --weather rain --time day --seconds 150 --reload --audio
```

实机取帧和反打回放使用固定步进，不能把视频帧率换算成硬件表现。记录性能时关闭其他测试浏览器与渲染任务，再单独执行最后两条命令。手机视口和桌面低档不能替代真实设备。

## 改装工坊

```sh
base=http://127.0.0.1:8090
out=$(mktemp -d)
python3 tests/browser/workshop-panel.py --url "$base" --output "$out/panel"
python3 tests/browser/workshop-recovery.py --url "$base" --output "$out/recovery"
```

`workshop-panel.py` 在 Chrome WebGL 2 中用 F40 核对桌面键盘和模拟横屏触控，覆盖喷漆、贴花、动力和齿比、性能对比、估算任务取消、存档与应用。横屏会检查打开分区与漆面后，色相滑杆全部可见且能直接点按，并检查「更多调色」的滚动与焦点。加 `--drive` 还能实际驾车进入桤木林场长线，核对改装随车生效。输出包含原始 PNG 和 JSON。

`workshop-recovery.py` 在隔离浏览器中模拟 F40 改件下载失败并取消，另测 930 从 GT3 供体切回原机之后的齿比、计时和原厂成绩。输出里的截图用于确认装车或发车状态，旧纪录由脚本在测试上下文中准备。触控结果来自桌面浏览器的设备模拟。

## 山路分岔和座舱

下列输入策略沿实测曲率控制虚拟手柄。云岭支持三条贯通捷径和望雪台折返，双岭有两条支路。默认按受控时钟采集路线、计时、检查点、重载和幽灵，`--live` 改用浏览器时钟。保持同车、同路线、同天气编号对照。

```sh
base=http://127.0.0.1:8090
out=/tmp/coast-branches
python3 tests/browser/junction-drive.py --url "$base" --output "$out/gorge" --runs main shortcuts recovery return guard
python3 tests/browser/junction-drive.py --url "$base" --output "$out/shower" --runs shortcuts --driver --weather dynamic --forecast 1 --hz 24 --width 1280
python3 tests/browser/junction-drive.py --url "$base" --circuit akina --layout grand --time day --output "$out/ridges" --runs main shortcuts --hz 15 --width 1120
```

<a id="solid-contact"></a>
## 路外实物与可折标杆

以下脚本使用 Chrome WebGL 2。第一条读取旧包，其余读取本地候选版。两份静态包各用独立端口，输出放在仓外。

```sh
out=/tmp/coast-contacts
python3 tests/browser/solid-drive.py --url http://127.0.0.1:8089 --baseline --output "$out/before"
python3 tests/browser/solid-drive.py --url http://127.0.0.1:8090 --output "$out/after"
python3 tests/browser/solid-drive.py --url http://127.0.0.1:8090 --quality eco --output "$out/eco"
python3 tests/browser/roadside-posts.py --url http://127.0.0.1:8090 --output "$out/posts"
```

`solid-drive.py` 在道路中心静止起步，初始里程由脚本设置一次。键盘按住 W 和 N，穿过护栏开口，撞停后按 S 倒出。林场长线使用 Chiron，云岭主路和浅滩使用 F40。可用 `--case fir`、`cedar`、`boulder` 或 `shingle` 单跑。每组保存原图、逐帧轨迹、实景三角面射线样点与车体的间距。碰前应核对时间、位置和车速。节能档有两处没有对应实例，必须允许车辆通过。`roadside-posts.py` 从发车位用手柄输入比较轻碰、正撞、斜擦、避让与继续撞栏。

两项均使用受控时钟。帧率单独用 `endurance.py` 采集。全路网的几何检查位于 `tests/regression/v98/test-v98-solid-corridors.mjs`，加载实际网格，分别检查高低档的起步队列、整幅道路、支路和路外接触。该检查不测驾驶帧率。

## 长线回归、实际分辨率和持续驾驶

先在仓库根目录构建发布目录。用 `python3 tools/serve-local.py --port 8090` 在本机提供静态包。性能脚本使用硬件加速 Chrome，缺少硬件 WebGL 2 时应排查环境。使用单独的浏览器配置。将以下变量替换为自己的本地地址和仓外空目录。

```sh
base=http://127.0.0.1:8090
out=/tmp/coast-real-drive
python3 tests/browser/grand-drive.py --url "$base" --classic --varied --speed 122 --hz 15 --width 960 --output "$out/classic"
python3 tests/browser/grand-drive.py --url "$base" --varied --speed 122 --hz 15 --width 960 --weather rain --output "$out/grand"
python3 tests/browser/mesa-film.py "$out/bridge" clear --url "$base" --grand --full-hd --section ridge --circuit ginestre
python3 tests/browser/advanced-settings.py --url "$base" --output "$out/controls"
python3 tests/browser/roadside-posts.py --url "$base" --output "$out/contacts"
python3 tests/browser/workshop-recovery.py --url "$base" --output "$out/recovery"
```

整圈脚本经生产 Gamepad 入口控制，读取计时、检查点、幽灵和实际道路状态。为了在相同站位摄制所有布局，浏览器时钟按固定间隔推进。这里的游戏内用时只适合驾驶回归。原图和 MP4/WebM 不代表本机刷新率。下面各项必须分开运行，等待前一浏览器进程退出。

`tour-film.py` 用于从发车到冲线看场景如何衔接。默认使用六条长线和秋名山，通过同一 Gamepad 入口连续驾驶。默认输出每图一段 1080p MP4、四张无损原图以及对应的时间、里程和镜位。影片按固定间隔取帧，以 3.6 倍速播放。前后对照使用相同参数、相同浏览器和独立输出目录。需要本地 FFmpeg。

```sh
python3 tests/browser/tour-film.py --url "$base" --output "$out/whole-map"
```

实机帧时间用下面的脚本单独测量。

```sh
python3 tests/browser/display-targets.py --url "$base" --output "$out/canvas"
python3 tests/browser/display-targets.py --url "$base" --output "$out/ultra" --ultra --modes 1080p 1440p 2160p
python3 tests/browser/mesa-drive.py --url "$base" --output "$out/raster" --circuit alpine --fixed 2160p --quality high --weather both --audio --reload --seconds 16
python3 tests/browser/mesa-drive.py --url "$base" --output "$out/raster" --circuit alpine --fixed 2160p --quality high --weather both --audio --reload --ultra --seconds 16
python3 tests/browser/endurance.py --url "$base" --circuit city --weather clear --quality eco --laps 2 --output "$out/endurance.json"
python3 tests/browser/endurance.py --url "$base" --circuit city --weather rain --quality eco --seconds 45 --output "$out/wet.json"
python3 tests/browser/endurance.py --url "$base" --circuit akina --layout grand --car r8 --weather dynamic --forecast 1 --speed 77 --feedback yaw --quality high --width 1920 --native --sound --views bcfcbf --seconds 18 --output "$out/driver.json"
python3 tests/browser/endurance.py --url "$base" --circuit yunling --car svj --weather rain --speed 92 --feedback yaw --quality low --mobile --sound --views bcf --seconds 10 --output "$out/touch.json"
python3 tests/browser/scene-lifetime.py --url "$base" --output "$out" --label lifetime
```

这里的 `--mobile` 是 844 × 390、DPR 2 的触控模拟，渲染仍用主机 GPU。B 进入已选座舱，C 回到外景，F 切换到竞速驾驶员。记录中保留实际绘制尺寸、音频状态、切镜时间和动态降雨时的含水量，便于定位首进卡顿。

`display-targets.py` 通过 WebGL 读回原生像素，核对 PNG 与绘制尺寸，用异步计时查询独立测量 GPU。性能记录应优先读 `mesa-drive.py` 或 `endurance.py` 的真实显示间隔。续航档以实际出帧数计算，跳过的刷新回调不会记成画面。后者为连续测量而在过线时重启同一场计分，保留车辆、镜头和地图，使用固定的赛道输入策略。单变量实验可用未改的旧站点配合 `--isolate-clock path/to/targets.mjs`，核对原始入口 SHA，保留正常基线。场景切换脚本独立发起 GC 观察回收后内存，强制回收的轮次与自然长测分开解释。

### 无风扇设备实机

确认设备可用及用户允许持续负载后再进行。记录芯片、内存、系统、浏览器版本、刷新率、电池供电模式、屏幕亮度、室温和背景工作。先试普通短局，随后在同一浏览器进行 30 分钟。脚本如运行于另一台电脑，仍应记录真正执行渲染的机器。Chrome 触屏仿真只覆盖输入路径。

```sh
python3 tests/browser/endurance.py --url "$base" --circuit city --weather rain --quality eco --seconds 1800 --deadline 1950 --output "$out/fanless-city.json"
```

分开汇总 0–5、10–15、25–30 分钟的逐帧 P50、P95、P99、最慢 1%、超过 40 和 50 毫秒的次数、实际像素档、GPU 计时、长任务与进程树 RSS。对照首尾相同赛段的温度或系统热压力记录，注意亮度改变、后台自动更新及系统限速。JS 堆突然下降只能作为 GC 线索。不要把 Chrome GPU 进程 RSS 写成显存占用。若连续明显降速、系统提示过热或用户需要设备，应提前终止并保留已测区间。纯浏览器标定不能取代对真机温升的观察。

### 车内、装配与长线驾驶

使用本地静态服务器和具备 WebGL 2 硬件加速的 Chrome。下列命令从项目根目录运行，输出只放项目之外。将 `base` 设为准备验证的静态包地址。

```sh
base=http://127.0.0.1:8090
out=/tmp/coastline-drive
for car in 930 f40 gt3 gtr svj chiron amggt r8
do
  python3 tests/browser/rally-drive.py --url "$base" --car "$car" --weather rain --output "$out/cabins/$car"
done
python3 tests/browser/rally-drive.py --url "$base" --car f40 --quality eco --phone --output "$out/touch"
python3 tests/browser/workshop-fit.py "$base" "$out/axles" --axles
python3 tests/browser/workshop-recovery.py --url "$base" --output "$out/saves"
python3 tests/browser/grand-drive.py --url "$base" --circuits forest --car f40 --weather rain --grip wheel --feedback yaw --speed 103 --width 1920 --hz 15 --cockpit --reload-ghost --output "$out/lap"
python3 tests/browser/mesa-film.py "$out/film" rain --url "$base" --circuit forest --car f40 --grand --full-hd --cockpit
python3 tests/browser/mesa-drive.py --url "$base" --output "$out/high.json" --car f40 --weather rain --circuit forest --grand --audio --reload --cockpit --quality high --fixed 1080p --seconds 22
```

第一组使用原生浏览器时钟和 Gamepad 脚本输入。移动测试使用 Chrome 横屏触控仿真。轮舱固定镜位用于查验造型、间隙和转向，不能测驾驶性能。完整圈以受控时钟行驶，转向使用偏航反馈，不与固定输入雨弯混合统计。最后两项分别做原生驾驶录制和帧计时。性能测试单独运行，保留启动、渲染目标、退出驾驶及 GL 状态。相同地图上的续航试验可改用 `--quality eco` 并去掉 `--fixed`。原生 4K 试验使用 `--quality high --fixed 2160p --ultra`。

从指定路线位置检查近景视差时，在本地测试页的倒计时内设置一次静止起点。随后由游戏手柄输入和真实浏览器时钟完成录制。例子从巴音长线 5510 米处发车，录制游戏的立体声混音、画幅和实际里程。此夹具只验片段，不产生完整圈证据。

```sh
python3 tests/browser/mesa-film.py "$out/gravel" clear --url "$base" --circuit bayin --car r8 --grand --full-hd --station 5510 --span 208 --speed 98
```

For a paired sunny full-route inspection, run the **same** command against each locally served snapshot, with different output roots. The chase camera remains unchanged. Terrain is loaded by the game. Capture time advances in controlled steps, so inspect real-time recording and frame intervals separately.

```sh
python3 tests/browser/grand-drive.py --url http://127.0.0.1:8090 --output /tmp/gt-reach --hz 15 --width 1920 --speed 111 --station-spacing 330 --circuits city bayin desert ginestre alpine
python3 tests/browser/grand-drive.py --url http://127.0.0.1:8090 --output /tmp/gt-reach --hz 15 --width 1920 --speed 111 --station-spacing 330 --circuits forest --car f40
python3 tests/browser/grand-drive.py --url http://127.0.0.1:8090 --output /tmp/gt-reach --hz 15 --width 1920 --speed 111 --station-spacing 330 --circuits akina --classic --time day
```

## Regional forks

用同一辆 R8、同天气、同一套模拟手柄控制分别跑主路和支路。下列命令都从真实发车位开跑。检查五道门、路面净空、分段、不同存档键及幽灵重载。固定回调只用于可重复的驾驶回放。

```sh
python3 tests/browser/junction-drive.py --url "$base" --car r8 --circuit alpine --early-turn --runs main shortcuts --reload-ghost --output "$out/pass"
python3 tests/browser/junction-drive.py --url "$base" --car r8 --circuit desert --layout grand --width 1280 --hz 15 --early-turn --runs main shortcuts --reload-ghost --output "$out/mesa-fork"
python3 tests/browser/junction-drive.py --url "$base" --car r8 --circuit city --layout grand --width 1280 --hz 15 --early-turn --runs main shortcuts --reload-ghost --output "$out/scale"
python3 tests/browser/junction-drive.py --url "$base" --car 930 --circuit city --layout grand --weather rain --quality standard --width 1280 --early-turn --runs race --output "$out/traffic"
python3 tests/browser/junction-drive.py --url "$base" --car r8 --circuit alpine --weather dynamic --forecast 2 --driver --quality standard --early-turn --live --runs shortcuts --output "$out/pass-live"
```

`--runs race` 在压缩轨迹内保存三辆对手的实际分路和过门状态。`--early-turn` 只改变测试手柄的前瞻和目标速度。最后一条使用真实 rAF，不拍摄截图。以下短测在隔离页面内修改一次发车站位，从岔口前静止起步，不产生有效圈速。键盘测试采用固定秒数的按下和释放，计时窗口由浏览器实时驱动。

```sh
python3 tests/browser/fork-keys.py --url "$base" --output "$out/keys"
python3 tests/browser/endurance.py --url "$base" --car r8 --circuit alpine --grid-m 645 --seconds 42 --feedback yaw --speed 103 --width 1440 --quality standard --sound --output "$out/pass.json"
python3 tests/browser/endurance.py --url "$base" --car r8 --circuit desert --layout grand --grid-m 5470 --seconds 32 --feedback yaw --speed 103 --width 1440 --quality high --sound --output "$out/rim.json"
python3 tests/browser/endurance.py --url "$base" --car r8 --circuit city --layout grand --weather rain --grid-m 1840 --seconds 31 --feedback yaw --speed 103 --width 1440 --quality low --sound --output "$out/quay.json"
```
