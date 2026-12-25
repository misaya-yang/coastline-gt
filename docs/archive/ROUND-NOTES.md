# Coastline GT · 试驾候选

- 此候选来自上一版私测底座，不覆盖公开版，也不修改公开地址和共享范围。
- 试驾建议：单弯练习选「峭壁发卡左弯」。入弯前先收油，轻带 Shift 开始漂移，松开后判断是否需要反打。正式竞速按 R 是附近赛道恢复，练习模式按 R 重跑本弯。
- 弯前提示只建议操作，不干预车或方向。可在暂停界面设置。
- 自动化路线用模型和实测按键检查可重复的状态，不代表 Mac 硬件帧率、主观方向盘手感或商业游戏对标。
- 发动机样本来源、摄影和车辆资产归属见 ASSET-CREDITS.md 及相关素材目录；V12 样本为实车空载录音，不是带负载台架录音。

验证入口：`./scripts/foundation-check.sh`。

练习候选与旧版微调对比可使用 `?handling=polished-v1`；对比档暂不写个人最佳。暗色 HUD 的 H 切换为个人偏好，不改变物理。

本轮测试（同一份脚本、同一输入，非真人主观试玩）：
- 224 个护栏撞击场景：单步额外位置修正超过 19 cm 的帧从 43 降到 0，最坏修正约 42.5 → 10.8 cm。另对 7 个复现做车身形状相交复核，未再出现超过 1 cm 的车身穿入。
- 126 个停在发车区的场景：原版 117 个有对手 16 秒内未能绕开，新版全部绕开、无车身重叠。另测 30 个玩家延迟起步场景。
- 必需的 930 压缩几何数据从 2,054,465 B 降为 1,151,298 B，解码后逐字节一致。测试以真实文件字节模拟窄带连续传输，修复旧超时；不把子项测量当网页实际载入时长。
- 同一按键回放，95 km/h 山脊右弯由出界变为留在路内；峰值侧滑 31.1° → 24.9°。另 31 个有效起点的压力回放，旧版无事通过的 17 个没有新增失败。
- V12 起音继续使用 Murciélago 实录；氮气起步短焰，维持不再常亮；擦栏和重撞分层，后轮胎印只在贴地漂移时出现。DSP 重放的等条件起音比维持段强约 9.6 dB；无真人盲听结论。独立 PCM 回归需要外部测试依赖 web-audio-engine，游戏本身不依赖它。

## 2026-12-22 Touring fleet
Eight independently tuned playable vehicles; five distinct circuit layouts, three event modes per circuit; 40 independent car/course record keys. The default 930 and Ginestre course retain existing record keys. See FLEET-CREDITS and Audio credits for which models/recordings are imported and which are original approximations.

The deterministic physical verification covered every car/course pairing, 200 checkpoints, complete laps and isolated records; no collisions or teleports occurred on the nominal driving replay. Impact/steering tests are separate and deliberately exercise rails. Tests are not measurements of subjective play experience or Mac GPU performance.

The selected model is loaded on demand, and a non-930 start no longer preloads the 930. SVJ compressed geometry is losslessly repacked (5,814,680 byte legacy JS → 1,372,679 byte binary). The coast startup path reduces road and world construction CPU time; physical road and barrier collision geometry remain unchanged. Decorative detail can finish asynchronously after first paint.

The release preserves the existing Coastline GT public URL and audience. It does not delete the private comparison site.
