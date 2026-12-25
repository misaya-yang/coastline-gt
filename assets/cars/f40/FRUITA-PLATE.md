# Fruita F40 车牌

Coastline GT 在 Blender 5.3.1 原创建模的可拆展示牌和钢制支架。以美规 F40 的实车照片确认中央格栅安装位，以犹他 Centennial 牌的时代配色为参考。画面中的 `CST 040`、拱门丝印、字模和贴纸均为本项目绘制。照片和实物牌扫描未进入运行资源。适用项目现有资产条款。 [Supercars.net 美规 F40 后部](https://www.supercars.net/blog/1990-ferrari-f40-us-spec-gallery/774548-2/) · [Silodrome 美规 F40 后部](https://silodrome.com/us-spec-ferrari-f40/) · [Utah DMV 历史配色](https://dmv.utah.gov/plates/license-plates/historical-colors/) · [Centennial 设计记录](https://www.deseret.com/1991/5/14/18920608/centennial-license-plate-wins-raves-from-utah-panel/)

牌面 304.8 × 152.4 毫米，低于 Ferrari 字标，离格栅约 20 毫米。支架翼片延伸到格栅内侧。号码使用有倒角的实体冲压层。Blender 中可编辑的图案和字样烘焙到一层带 mipmap 的反光膜，消除印刷薄层在移动镜头中的深度争抢。通过车身挂点拆装，适用于 Fruita 高画质 F40。游戏版为 2,113 个三角面和四个材质批次。

使用 Blender 重建 `.blend` 工程和游戏网格。

```sh
Blender --background --python tools/fruita-car/registration.py -- /path/to/F40-plate.blend
```
