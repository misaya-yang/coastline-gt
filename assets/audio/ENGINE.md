# 车辆声学参考与实时混音

| 车型 | 发动机与排气参考 | 游戏怠速–限转 | 声音设计目标 |
| --- | --- | --- | --- |
| 930 | 1975 年 3.0 升后置风冷水平对置六缸，单涡轮，峰值功率在 5,500 rpm。原车为四速手动。 [Porsche Newsroom](https://newsroom.porsche.com/en_US/products/porsche-klassik-magazine-guus-reinerink-taycan-turbo-23319.html) | 850–6,650 rpm | 带机械风冷质感的粗排气声，增压在中段渐起。升挡留出老式手动切油的间隔。 |
| SVJ | 6.5 升自然吸气 V12，峰值功率在 8,500 rpm，排气出口高置。 [Lamborghini 技术资料](https://www.lamborghini.com/en-en/models/aventador/aventador-svj%2C) | 950–8,600 rpm | 高转的密集脉冲和持续上扬的共鸣。收油保留高频过渡。 |
| F40 | 2.9 升 F120 系列 90° 平面曲轴 V8，双涡轮，峰值功率在 7,000 rpm。 [同期道路试验](https://s3.amazonaws.com/amv-prod-cad-assets/files/ferrari-f40-archived-test-review-car-and-driverferrari-f40-full-story.pdf) · [MoMA 展览图录与引擎剖面](https://www.moma.org/documents/moma_catalogue_411_300063104.pdf#page=26) | 990–7,750 rpm | 清晰而尖锐的排气脉冲、开油时增压渐强、卸载时独立泄压。 |
| GT3 | 991.1 的 3.8 升自然吸气水平对置六缸，9,000 rpm 限转与七速 PDK。 [Porsche 911 GT3 原厂历史资料](https://newsroom.porsche.com/dam/jcr%3A9a36abc2-b236-42cf-8d0d-7676c7856876/61%20-%20Press%20release%2020%20years%20of%20911%20GT3.pdf#page=5) | 900–9,000 rpm | 保留中转六缸的排气节奏，强调高转进气，换挡短而干净。 |
| Chiron | 8.0 升 W16。四涡轮分级增压，第二对涡轮约从 3,800 rpm 介入。基础 Chiron 在 6,700 rpm 输出峰值功率。 [Bugatti W16 原厂资料](https://newsroom.bugatti.com/en/press-releases/bugatti-w16-engine-the-last-of-its-kind) · [技术规格](https://newsroom.bugatti.com/api/en/press-releases/pdf/bugatti-eb110-vs-chiron-super-sports-and-hyper-sports-cars-compared#page=4) | 780–6,700 rpm | 密集点火与厚重的低频机械声，涡轮声压随负载上升。 |
| R8 | 5.2 升自然吸气 V10，最高 8,700 rpm，点火间隔为 54° 和 90°，排气阀随负荷与转速开启。 [Audi MediaCenter](https://www.audi-mediacenter.com/en/the-audi-r8-until-2024-updated-dynamics-for-the-high-performance-sports-car-11734/download#page=11) | 890–8,700 rpm | 高频共鸣与交错的脉冲强调 V10 特征，负荷变化能听出排气阀效果。 |
| AMG GT | 前中置 4.0 升 M178 交叉曲轴 V8，V 形夹角内布置两只涡轮，GT S 配可变排气阀。 [Mercedes-AMG 动力与排气资料](https://media.mbusa.com/download-media/47595#page=6) · [原厂曲轴结构说明](https://media.mbusa.com/news/the-new-mercedes-amg-gt-black-series) | 760–7,100 rpm | 保留交叉曲轴缸列不等距脉冲的低频节奏。车头镜位提高近发动机声音的比重。 |
| GT-R | 3.8 升 VR38DETT 双涡轮 V6，对称的独立进排气歧管，双支路四出口钛排气。峰值功率在 6,800 rpm，最高 7,100 rpm。 [Nissan 2017 GT-R 原厂资料](https://usa.nissannews.com/en-US/releases/2017-nissan-gt-r-broadens-its-appeal-to-customers-seeking-both-gt-grand-touring-and-gt-racing-experiences) · [技术规格](https://usa.nissannews.com/en-US/releases/2021-nissan-gt-r-press-kit) | 810–7,100 rpm | 短促的双离合切火，较低的 V6 排气声，以及开油和收油两端的涡轮变化。 |

表中游戏转速取自 [车辆控制器](../../src/driving/physics.mjs)。参考资料用于区分车辆声学特征，原厂功率转速和游戏限转值各有含义。

## Native Sound 采样

每车绑定一个独立的[Sound 素材包](sound/CREDITS.md)。怠速、低中高转、负荷较低的滑行和收油声独立切段，并在检测到实际升挡、降挡、油门卸载时发出对应瞬态。若车型有涡轮，支持独立泄压片段和按模拟增压压力混合的循环层。相邻转速段按转速比例交叠，并保留各段的音色差异。滑行采样随车速和发动机制动混入，降挡补油短暂改变混音负荷。循环从解码后的采样中截取，首尾在约 40 毫秒内寻找相关性较高的位置并交叠。三种常规镜位和侧后跟拍通过频段、距离电平和声像表达不同听音位置。

选定车辆的素材在启声后按需解码。已有的发动机图保留作素材缺失、解码失败或不支持解码时的回退。原来单独的档杆声和泄压库只用于回退。历史录音授权见 [瞬态音效署名](captures/CREDITS.md) 和 [Murciélago 循环录音署名](CREDITS.md)。

## 竞速声场

[对手与护栏混音](../../src/presentation/race-sound.mjs)由 Coastline GT 实时合成。每名近处对手用自己的发动机点火顺序、转速、油门和换挡状态驱动双排气声部。与玩家使用同一种发动机时，还会复用已解码的中转片段。对手不会请求其他车型的音频。距离和左右方向取自车辆世界坐标，接近与远离时的音高取决于两车沿连线的速度分量。驾驶舱和后方来车对高频有不同衰减。

真实接触钢护栏并沿栏移动时，轮拱碎石和气流噪声经金属共振滤波产生持续刮擦。碰撞的低频冲击独立触发。暂停、复位、换车和退出竞速时释放对应声部。以上处理沿用本项目程序合成器与现有授权片段，未增加音频文件。

[本地实驾录音](../../tests/browser/fleet-audio.py) 在硬件加速浏览器使用游戏的手柄接口沿赛道开放节气门、升挡、收油和降挡，并从最终压缩器采集有独立时钟的双声道 WAV。同步 JSON 包含 RPM、档位、速度、油门、是否在路与捕获缺口。独立的 [Web Audio 离线回归](../../tests/audio/test-fleet-audio.py) 用于兼容回退声路，涵盖点火阶次、切火、碰撞和瞬态缺失。
