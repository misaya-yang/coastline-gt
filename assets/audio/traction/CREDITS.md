# 轮胎接地与氮气声

本组音效由 Coastline GT 使用 OpenAI Sound 原生生成，按本项目的使用权限随游戏分发。四条原音均为原创效果设计，没有采用影视、音乐、商业游戏音轨或厂商实车录音。项目原有八种动力系统声音仍由各自的[发动机音色库](../sound/CREDITS.md)提供。

| 48 kHz 双声道原音 | 原始时长 | 用途 |
| --- | ---: | --- |
| dry.wav | 8.6 秒 | 干胎接近抓地极限的摩擦、横向滑动、失抓高频与恢复瞬态 |
| wet.wav | 5.4 秒 | 湿胎排水、轮拱内飞沫 |
| grit.wav | 5.7 秒 | 碎石滚动与冲击 |
| nitro.wav | 6.2 秒 | 电磁阀启闭、压力气流和收束 |

[输入 WAV 的 SHA-256](sources.json) 可用于核验原音。原始录音与私有延续文件单独保存，不随网页发布。使用 Python 3、NumPy、SciPy、SoundFile 和含 libmp3lame 的 FFmpeg，在仓库根目录执行以下命令。

```sh
python3 tools/edit-traction.py /path/to/original-wavs
```

编辑脚本进行单声道合成、滤波、分段动态平衡、变速和等功率交叠。氮气持续层使用同一条压力原音两个速率的声部，停止层重新剪辑气流尾部与较轻的阀门触发音。每段循环保留首尾相邻采样作压缩保护。输出 `tread.mp3` 为单声道 32 kHz、96 kbps，区间定义在 `slices.mjs`。游戏首次获得音频手势并进入驾驶后按需读取，所有车型共用一份。

`road-foley.mjs` 从真实车轮或车轴状态计算前轴摩擦、后轴侧滑、纵向滑移、地表与载荷。实际残水和轮胎拾水控制飞沫，降雨强度只作补充。氮气取自有效推力状态，单独控制阀门瞬态和压力循环。换装动力系统时保留原底盘的轮胎音色。低档省去次级尖啸和声像调制。

以本地服务器运行后执行以下命令。采集器使用实际游戏手柄接口和实时 Chrome AudioWorklet，保存限制器的双声道输出、独立采样时钟、物理遥测与已触发的声音片段。砂石测例在指定路段静止发车。增加 `--akina-grand` 可在具备秋名长线的构建中复测。

```sh
node tests/regression/v98/test-v98-road-foley.mjs
python3 tests/browser/traction-audio.py --url http://127.0.0.1:8090 --output /tmp/traction-audit
python3 tests/browser/traction-audio.py --url http://127.0.0.1:8090 --quality high --cases slide gorge --output /tmp/traction-high
```
