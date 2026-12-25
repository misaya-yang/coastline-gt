# 巴音、赤岩与桤木林场的雨天接地效果

实机对照使用 Apple M4 Max、Chrome ANGLE Metal 和 WebGL 2。旧版来自本机 18312 端口的冻结目录 `/tmp/cgt-grand/race-v1`，候选只替换各场景涉及的效果模块。游戏以原有手柄输入和车辆求解器驶到取样位置，保持路线、车辆、天气与镜位一致。高档原图为 960×540，林场低档绘制缓冲为 645×363。测量采用固定回放时钟，帧时间、冷启动和 MacBook Air 另需实测。 [原图、分支诊断、遥测与视频](/tmp/cgt-grand/out/wet-contact/README.md)

## 巴音布鲁克 5,612 米

R8 以 43.97 km/h 经过 5,612.729 米的压实砂砾弯。隐藏旧版接地粒子，黄色大团干粉消失。独立水花层关闭后，干粉仍在。原分支在雨天仅减少干矿尘的发射量，仍使用同一种暖色矿尘与松散颗粒。

在 [接地效果](../../src/render/speed-fx.mjs) 中为巴音雨天高砂砾占比路段增加贴地湿雾和暗色泥砾。雾随接地轨迹展宽并在低处散去，较重的湿砾飞得较短，落地即隐去。干式矿尘和原有独立水花按各自条件继续绘制。两种画质共享这条粒子逻辑，本轮雨天 A/B 验证高档。晴天高档在三个位置的近车轮迹区逐像素一致。砂砾表面整体湿色、路基和植被未纳入这次局部返工。 [雨天旧](/tmp/cgt-grand/out/wet-contact/diagnostic-bayin-5612.png) · [隐藏旧接地粒子](/tmp/cgt-grand/out/wet-contact/diagnostic-bayin-5612-no-dust.png) · [雨天新](/tmp/cgt-grand/out/wet-contact/after-bayin-5612.png) · [晴天对照](/tmp/cgt-grand/out/wet-contact/clear)

## 赤岩台地 5,152 米

F40 以 97.14 km/h 经过 5,154.023 米，引擎盖镜位。逐次隐藏雨幕、轮胎喷雾、阴影和车身平面镜像，原来的黑点仍在。禁用屏幕空间湿路反射后黑点消失。给非有限浮点结果标洋红时，标记正好覆盖中心帧原有的 60 个纯黑像素。分别隔离远环境采样与近处交点采样时，两者均可触发异常。上游具体是哪一个材质或多采样写入产生非有限 HDR 值，尚未逐项定位。 [标色原图](/tmp/cgt-grand/out/wet-contact/nan-check/before-desert-5152.png) · [屏幕空间反射隔离](/tmp/cgt-grand/out/wet-contact/no-ssr/before-desert-5152.png) · [车身镜像隔离](/tmp/cgt-grand/out/wet-contact/no-mirror/before-desert-5152.png)

[光学合成](../../src/render/optics.mjs) 仅对雨天屏幕空间反射读数检查有限性。远环境反射无效时用未改动的路面辐亮度，近处交点反射无效时走原有的回波和基底混合。有效反射照常进入合成。普通赤岩长线高档已实拍，晴天和低档不启用这段着色器。这段光学代码由多地图共用，本轮未重复其他地图的反射矩阵，也未专项复拍独立峡谷。左侧坡面的大形体和岩堆衔接仍有原视觉报告所述问题。

| 取样位置 | 原图对照 | 固定取样区纯黑像素 |
| --- | --- | --- |
| 5,144 m | [旧](/tmp/cgt-grand/out/wet-contact/diagnostic-desert-5144.png) · [新](/tmp/cgt-grand/out/wet-contact/after-desert-5144.png) | 22 → 0 |
| 5,152 m | [旧](/tmp/cgt-grand/out/wet-contact/diagnostic-desert-5152.png) · [新](/tmp/cgt-grand/out/wet-contact/after-desert-5152.png) | 60 → 0 |
| 5,161 m | [旧](/tmp/cgt-grand/out/wet-contact/diagnostic-desert-5161.png) · [新](/tmp/cgt-grand/out/wet-contact/after-desert-5161.png) | 101 → 0 |

取样区为原图左上索引 x=[60,896)、y=[254,445)，纯黑指 RGB 三通道皆为零。

## 桤木林场 5,092 米和 4,232 米

GT3 在 5,092.817 米以 57.39 km/h 穿过现有水膜高值区，后轴两侧归一化湿度约 0.30 和 1.00。高档 [轮胎水花](../../src/weather/wheel-spray.mjs) 以单轮水膜调节侧向水冠和液滴弹道，薄水膜一侧继续留下贴地细雾。高值区一侧的短水冠、离散粗滴及驶离后雾化可以从连续画面分辨。4,233.068 米钢桥前的两侧湿度约 0.31 和 0.25，差异主要集中在更低的雾层。高档保留 336 个实例容量与原绘制层数。低档保留 94 个实例容量，三个同机位样本逐像素相同。林地近处阴暗、道路宽灰湿痕和边线收口仍可见。 [积水旧](/tmp/cgt-grand/out/wet-contact/forest/pool/before-forest-5092.png) · [积水新](/tmp/cgt-grand/out/wet-contact/forest/pool/after-forest-5092.png) · [实车 58 帧左旧右新](/tmp/cgt-grand/out/wet-contact/forest/pool-motion-ab.mp4) · [钢桥前旧](/tmp/cgt-grand/out/wet-contact/forest/before-forest-4232.png) · [钢桥前新](/tmp/cgt-grand/out/wet-contact/forest/after-forest-4232.png) · [实测水膜](/tmp/cgt-grand/out/wet-contact/forest/pool/after-forest.json)

林场的改动沿用项目自有水膜和喷雾实现。NVIDIA Rally 的本地 README 仅用于观察画面目标。未运行或引入参考仓库的程序、曲线、媒体、资产或派生物。 [来源约定](rally-provenance.md)

## 外部复拍

从项目根目录运行。下面的脚本和原图在本机 /tmp，未作为运行时资产纳入项目。脚本用 Playwright 路由给冻结版内存中的入口追加起点与镜位探针，再调用游戏现有驾驶回放。候选参数只在浏览器替换指定模块，磁盘上的游戏入口保持原样。当前 Python 包装器已领取一个本机 GPU 槽，外层无需再加锁。旧版基准目录须通过冻结时相同的静态服务器可读。

```sh
wet_python=/tmp/cgt-grand/env/bin/python
wet_probe=/tmp/cgt-grand/wet-contact-probe.py
wet_output=/tmp/cgt-grand/out/wet-contact-recheck

"$wet_python" "$wet_probe" --output "$wet_output" --variant diagnostic --cases bayin desert
"$wet_python" "$wet_probe" --output "$wet_output" --variant after --cases bayin desert \
  --with-module src/render/speed-fx.mjs src/render/optics.mjs
"$wet_python" "$wet_probe" --output "$wet_output/forest" --cases forest \
  --goal 5092 --steps -6 -3 0 3 6 10
"$wet_python" "$wet_probe" --output "$wet_output/forest" --cases forest \
  --goal 5092 --steps -6 -3 0 3 6 10 --variant after \
  --with-module src/weather/wheel-spray.mjs
```

森林视频使用相同的两次录制命令，改用 `--steps -14 --burst 58`，输出的原图连续序列以 30 fps 左右并排封装。诊断模块可以通过 `--with-module src/render/optics.mjs=外部模块的绝对路径` 替换，无需改动项目文件。

[湿接地回归](../../tests/regression/v98/test-v98-wet-contact.mjs) 使用实际粒子缓冲验证湿砾、左右水膜差和粒子预算，另校验反射回退仍包含在高档湿路着色器中。冻结旧版在湿砾断言处按预期失败。新测试、Canyon Rain、Vehicle Return 和 Alder Rain Air 通过。实机记录无脚本异常、GL 错误和浏览器警告。
