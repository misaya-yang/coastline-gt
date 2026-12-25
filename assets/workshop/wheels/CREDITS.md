# 改装工坊轮组

四类轮辋、四种胎面和两组制动件为 Coastline GT 原创几何，由 [Blender 建模与导出脚本](../../../tools/workshop/wheels-bake.py)生成。街道版为多辐，漂移版为深唇五辐，拉力版为护盘与短粗辐条。八款赛道轮辐沿用各车原厂模型的辐条结构特征，轮辋和卡钳的默认颜色读取原车材质，工坊手动设色仍可覆盖。GT3 的五组分叉辐与单中央锁参考保时捷维修资料，F40 的粗五辐与中央锁参考 RM Sotheby’s 所摄原厂车辆。参考照片用于对照，所有替换几何由本项目建模并随项目分发。[保时捷 991 原厂轮组维修资料](https://static.nhtsa.gov/odi/tsbs/2019/MC-10165156-9999.pdf#page=5) · [RM Sotheby’s Ferrari F40 实车图册](https://rmsothebys.com/auctions/mi25/lots/r0050-1991-ferrari-f40/)

胎体冠面以实体凹槽区分各套胎面。制动盘、高档盘面孔槽、浮动盘帽、固定钳体和固定销分别建模。

原厂轮组见各车的原有署名。改装件读取对应车辆实际的轮轴、胎体宽度、有效半径和原刹车位置。橡胶表面复用了项目原有[胎侧材料和自制纹理](../../cars/FLEET-CREDITS.md)，保留上路时的负载形变。胎面与轮辋跟随轮轴转动，卡钳以独立部件挂接在同一个转向节的固定架。930 原厂封闭式轮辋后方没有独立制动网格，选用开口改装轮辋和原厂制动时补装原创铸铁盘和卡钳。

wheelset.bin.gz 和 wheelset-low.bin.gz 分别用于高低档。低档保留轮廓、基本胎沟、辐条布局和固定卡钳，减小环形分段和装配细件。每种赛道轮辐只导出一个重复扇区，挂载时沿轮轴复用并合入公用轮辋。运行时按需载入一套，两个档位都依照载入的原厂轮胎数据装配。

    blender --background --factory-startup --python tools/workshop/wheels-bake.py -- assets/workshop/wheels /tmp/coastline-wheel-authoring.blend
