// Human-facing character and route descriptions. Driving remains exclusively
// controlled by physics.mjs; no marketing data becomes a simulated parameter.
export const CAR_CHARACTER=Object.freeze({
 '930':{engine:'涡轮水平对置六缸',layout:'后置 · RWD',character:'老派涡轮的迟滞，紧凑车身与活跃后轴',accent:'#d8e0e3',camera:[0,0]},
 svj:{engine:'自然吸气 V12',layout:'中置 · AWD',character:'线性高转、强牵引与低重心',accent:'#ff8056',camera:[.08,-.10]},
 f40:{engine:'双涡轮 V8',layout:'中置 · RWD',character:'轻量高增压，油门与后轮需要细腻控制',accent:'#ed514a',camera:[-.03,-.05]},
 gt3:{engine:'自然吸气水平对置六缸',layout:'后置 · RWD',character:'高转响应，弯中稳定与精准刹车',accent:'#6adfbd',camera:[-.05,-.04]},
 chiron:{engine:'四涡轮 W16',layout:'中置 · AWD',character:'极强直线动力，入弯需要更早减速',accent:'#73a7ff',camera:[.22,.04]},
 r8:{engine:'自然吸气 V10',layout:'中置 · AWD',character:'稳定出弯，高转随踩随到',accent:'#ffd16b',camera:[.07,-.06]},
 amggt:{engine:'双涡轮 V8',layout:'前中置 · RWD',character:'长车头、低转扭矩和可控后驱滑移',accent:'#92cda2',camera:[.12,0]},
 gtr:{engine:'双涡轮 V6',layout:'前置 · AWD',character:'机械牵引与强劲起步，偏重但稳定',accent:'#d9d7d2',camera:[.14,.04]}
});
export const ROUTE_CHARACTER=Object.freeze({
 ginestre:{tag:'LIGURIA / COAST',note:'海风、岩壁与临海弯道。注意连续弯和背光。',accent:'#edba85'},
 alpine:{tag:'ALPINE / PASS',note:'两条捷径都在左侧。旧石坎上坡要保速，融雪便道下坡前先减速。',accent:'#bdd6ec'},
 desert:{tag:'MESA / CANYON',note:'开阔台地、砂石路肩与长直线。',grandNote:'主路绕上岩台，左岔下切赭岩棚道。进砂石急弯前先在柏油路上减速。',accent:'#e6a26d'},
 city:{tag:'PORT / NIGHT',note:'港区灯光、街道拐角与窄边界。',grandNote:'过北码头后，主路绕货场。右岔穿过保税区地磅，过第一个弯时给反向弯留足空间。',accent:'#7fbcf2'},
 forest:{tag:'ALDER / TIMBER',note:'密林隧道般的视野、连续转向与地形起伏。',accent:'#a9d4a0'},
 akina:{tag:'AKINA / TOUGE',note:'从山顶连续折返下坡，留意弯内排水渠。',accent:'#dbcaef'},
 bayin:{tag:'BAYANBULAK / RALLY',note:'天山草原、河谷、砂石和峡谷；根据路面调整刹车和油门。',accent:'#dcb77c'},
 yunling:{tag:'YUNLING / TRAVERSE',note:'白线沿主路翻越风垭。青线是捷径，红色尽头的望雪台需原路返回。',accent:'#9bd4bd'}
});

export function routeNote(id,grand){
 const character=ROUTE_CHARACTER[id];
 return grand?(character?.grandNote??grand.note):character?.note??'';
}

// Driver-facing guidance along the authored line. Distances and height
// differences come from the runtime road rather than these descriptions.
export const ROUTE_DETAIL=Object.freeze({
 ginestre:{terrain:'海岸公路',surface:'柏油',difficulty:'标准'},
 alpine:{terrain:'高山隘口',surface:'柏油',difficulty:'进阶'},
 desert:{terrain:'砂岩台地',surface:'柏油',difficulty:'入门'},
 city:{terrain:'工业港口',surface:'柏油',difficulty:'标准'},
 forest:{terrain:'溪谷密林',surface:'柏油',difficulty:'标准'},
 akina:{terrain:'山路发卡弯',surface:'柏油',difficulty:'进阶'},
 bayin:{terrain:'草原与峡谷',surface:'柏油 / 砂石',difficulty:'进阶'},
 yunling:{terrain:'山谷岔路',surface:'柏油 / 砂石',difficulty:'挑战'}
});
