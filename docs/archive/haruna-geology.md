# 秋名山高程、岩坡与地表复测

[高程署名、材质与再生成方法](../../assets/terrain/haruna-geology/CREDITS.md)

本轮沿用环形赛道、排水边线、地面碰撞和存档键。新坡面以榛名山的 Copernicus GLO‑30 数据为地理依据，结合游戏公路高程修整切坡和近坡坡积。东岭更远处保持实测鞍部，两侧林木与岩舌按渲染三角面落地。

| 位置 | 实机发现 | 实施与复拍 |
| --- | --- | --- |
| 发车直道约 37 m | 右侧浅黄泥面重复同一倾斜纹，坡脚露出几处多面体 | 按安山岩、火山灰与潮湿腐殖土混合材质，替换低模散石，切坡与支坡按原路距放坡 |
| 发卡弯约 1,093 m | 外坡半透明岩皮在 MSAA 下出现交错条纹，坡顶形成一大块圆墙 | 删除已加载新地形上的旧岩皮，压低外坡足部并保留截面。同车、同天气、追车机位、81.8 km/h、1600×900 原始 PNG 比较，移除的岩皮条纹消失 |
| 东岭回山约 3,287 m | 近处条纹岩壁遮蔽后方山肩，旧解析高程与实测高程过渡处留下人工隆起 | 把切坡后的宽幅坡面接入实测轮廓，分离坡脚与上方山肩。同车、引擎盖机位、45.4 km/h 射线复测，画面横向 72%、纵向 21% 的地面交点由 89.7 m 推远至 124.3 m。坡脚同列 50% 的交点约 39.6 m，保持原位置。随后继续打开远侧低鞍 |

参考须藤英一的实拍时，先看公路、车体与山坡高度的比例，以及连片冠层在鞍部如何透出远景。近坡依然比参考稀疏，外露岩面和树形可继续打磨。实拍取自当地公共道路，驾驶截图取自游戏的原创闭合线路，比较采用接近的视角和路型。[群马县道 33 号实景](https://jafmate.jp/drive/driveroute_20231120.html)

硬件为 Apple M4 Max，通过 Chrome ANGLE Metal 的 WebGL 2 进行受控时钟驾驶。晴昼、雨昼、晴夜均在东岭连续驶过两处机位，保存 1920×1080 原始 PNG。每种条件检查到所选车辆、天气和时间正确，行驶无离道或护栏碰撞，浏览器未记录 HTTP、JavaScript 或 GL 着色错误。受控时钟截图用于视觉对比，持续帧时间和温度需用真实运行时钟和对应机器另测。

现有的高低档共用高程，按需加载。高档地貌新增 273,865 字节压缩资产，低档新增 189,245 字节，材质沿用现有本地贴图。高档只在近处切入 Blender 高细节网格，基础雕塑、UV 和材质在低档保留。新测试沿全圈每 5 m 复测 5 个横向采样点，核对可行驶地面和原几何完全一致。现有的 Haruna headwall、corridor 与 growth 回归也已通过。

```sh
node tests/regression/v98/test-v98-haruna-geology.mjs
python tests/browser/regional-frames.py --circuit akina --time day --weather both --native --section hairpin --views low hood --lossless --output /tmp/akina-day
python tests/browser/regional-frames.py --circuit akina --time night --weather clear --native --section hairpin --views low hood --lossless --output /tmp/akina-night
```
