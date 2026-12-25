import {ginestreValleyRise,inValleyWoods,valleyReach} from './ginestre-fondovalle.mjs';
import {inSellaWood,sellaReach,sellaSoilCover,shapeSellaShoulders} from './ginestre-sella-plan.mjs';
import {fontiRebuild,inFontiWood,shapeFontiFlanks} from './ginestre-fonti-plan.mjs';
import {inPietraGrove,pietraSettlement,shapePietraBanks} from './ginestre-pietra-plan.mjs';
import {calaSettlement,shapeCalaforte} from './ginestre-cala-plan.mjs';
import {seatSorgentiFields,sorgentiFarms} from './ginestre-sorgenti-plan.mjs';
import {foceApproach} from './ginestre-foce-approach.mjs';
import {valloneCascine} from './ginestre-vallone-plan.mjs';
import {filtriFieldWeight,filtriSettlement,seatFiltriBenches} from './ginestre-filtri-plan.mjs';

// All coordinates are metres in the existing survey frame. The coast districts
// are shared by the two layouts. The inner districts follow the Grand road.
export const ginestreTour=[
 {id:'ponente',name:'Marina di Ponente',shared:true,reach:[390,730],bounds:[-341,-150,242,552],
  houses:[[-250,317,7,9,-.31,2,'harbour'],[-260,331,6,7,-.7,2,'harbour'],[-246,342,7,8,-.28,3,'harbour'],
   [-259,352,5.7,8,-.28,2,'harbour'],[-247,360,7.2,8,-.13,2,'harbour'],[-263,367,6.5,9,.18,2,'harbour'],
   [-247,376,5.8,8,.21,3,'harbour'],[-252,388,6.4,9,.20,2,'harbour'],[-239,400,5.7,8,.42,2,'harbour'],
   [-258,403,6.6,10,.42,1,'store'],[-232,416,6,7.5,.39,2,'harbour'],[-236,431,7.3,9,.48,2,'harbour'],
   [-222,445,6.6,8.4,.67,3,'harbour'],[-224,460,7.0,8.8,.58,2,'harbour'],[-215,474,6.4,7.9,.81,2,'harbour'],
   [-214,492,7.0,8.5,.54,1,'store']],
  plots:[[-239,330,1.54,60,7,3,17,.92,'orchard'],[-239,378,1.50,44,6,2,18,.8,'orchard'],
   [-224,468,1.47,61,7.8,3,25,.89,'orchard']],
  trails:[[[-254,307],[-255,329],[-247,353],[-255,373],[-248,391],[-246,406]],
   [[-259,373],[-271,378],[-276,389],[-279,401]],
   [[-246,406],[-239,421],[-229,434],[-231,448],[-225,465],[-216,482],[-214,503]]],
  coast:[[-281,381,-284,407,-316,410,-330,394]],
  boats:[[-298,-17.05,400,1.15,5.4],[-304,-17.05,393,1.54,7.6],[-312,-17.05,401,-.93,4.1]],
  stone:[[-274,337,1.4,42,15,3],[-267,389,1.15,32,14,4],[-254,420,1.35,35,14,4]],
  woods:[[-229,414,22,25,19,'pine'],[-251,293,22,26,17,'maquis'],[-195,442,25,23,13,'oak']]},
 {id:'capo',name:'Capo delle Fasce',shared:false,reach:[870,1440],bounds:[-248,154,701,1025],
  houses:[[-123,884,6.5,8.4,.48,2,'farm'],[-110,893,5.8,7.7,.28,1,'store'],[-100,886,5.4,8,.56,2,'farm'],
   [-159,928,6.0,8,-.29,1,'stone'],[-145,933,7.4,8.4,-.12,2,'farm'],[-130,939,5.1,6,.15,1,'stone']],
  plots:[[-130,912,.14,66,9,4,43,-2.4,'vine'],[-91,878,-.36,53,8,3,48,1.7,'orchard']],
  trails:[[[-155,924],[-138,918],[-122,922],[-106,912],[-100,898],[-109,881]]],
  stone:[[-175,908,.79,51,21,4],[-189,952,1.44,43,18,3],[-151,966,.91,48,18,4]],
  woods:[[-160,966,36,29,34,'pine'],[-200,890,25,43,24,'maquis'],[-87,916,30,26,18,'cypress'],[49,866,48,45,42,'pine']]},
 {id:'vallone',name:'Fasce del Rio',shared:false,reach:valloneCascine.reach,bounds:valloneCascine.bounds,
  houses:valloneCascine.houses,courts:valloneCascine.courts,walls:valloneCascine.walls,plantedEdges:valloneCascine.plantedEdges,
  plots:[[97,308,-.31,77,8.3,4,25,1.3,'vine'],[234,317,-.30,77,9.3,4,35,2.1,'vine'],[286,371,-.40,66,9,3,39,-1.58,'orchard'],
   [356,310,1.27,59,8,3,39,1.85,'vine'],...valloneCascine.plots],
  trails:[[[67,276],[79,283],[87,282],[98,267],[112,263]],
   [[223,324],[246,337],[271,343],[286,355],[312,355],[336,350],[355,358],[368,376]],...valloneCascine.trails],
  stone:[[260,393,.16,60,21,3],[330,383,.22,49,16,3],[392,387,.77,46,15,4],...valloneCascine.stone],
  woods:[[207,473,58,35,46,'oak'],[282,435,53,31,40,'oak'],[315,393,32,23,22,'chestnut'],
   [379,432,49,30,31,'chestnut'],[321,159,54,32,28,'pine'],[53,334,40,25,36,'olive'],...valloneCascine.woods]},
 {id:'canale',name:'Valle dei Filtri',shared:false,reach:filtriSettlement.reach,bounds:filtriSettlement.bounds,
  houses:filtriSettlement.houses,courts:filtriSettlement.courts,walls:filtriSettlement.walls,plantedEdges:filtriSettlement.plantedEdges,
  plots:[[710,468,-.55,82,8.8,4,76,4.25,'orchard'],[720,263,.47,73,9.3,3,96,-.28,'vine'],
   [776,207,-.58,77,8,3,105,1.7,'orchard'],
   [875,55,-1.51,109,8.4,4,103.5,2.55,'vine'],[878,-35,-1.20,82,9.2,3,111,3.05,'orchard'],
   [645,14,2.72,91,9.9,4,100.5,2.70,'orchard'],
   [680,-34,2.69,62,7.3,3,101.0,1.95,'orchard'],...filtriSettlement.plots],
  trails:[[[687,465],[711,457],[737,449],[749,439],[764,436]],[[664,359],[675,368],[681,377],[711,394],[726,410],[736,439]],
   [[693,256],[711,255],[734,245],[749,231],[766,219],[775,197],[769,180],[755,172]],
   [[906,102],[904,77],[898,48],[898,30],[904,9],[905,-14],[893,-33]],
   [[673,-36],[665,-25],[663,-7],[669,12],[657,24],[635,26],[611,23],[587,27],[564,27],[544,23],[523,17]],...filtriSettlement.trails],
  water:[[662,365],[684,373],[706,380],[737,392],[758,401]],
  channels:[[745,386,.45,97,11,5.7],[745,277,1.58,91,12,4.9],[785,135,.23,118,15,5.2],
   [906,86,1.69,129,16,5.8],[915,-53,1.22,104,19,7.7],[739,36,-.28,108,21,6.8],
   [554,67,.49,116,18,8.4],[515,-85,1.06,116,18,6.2]],
  stone:[[666,446,1.48,50,14,6],[688,268,.90,41,14,4],[747,275,.58,51,16,5],
   [796,303,.48,60,23,5],[802,175,.80,43,14,5],
   [913,104,1.31,71,19,4],[920,16,.96,72,23,6],[873,-68,1.03,72,18,5],
   [737,55,.31,101,22,5],[577,55,.31,94,22,4],[509,-52,.98,89,23,5],
   [710,-33,.32,52,13,3],[653,3,.21,48,13,3]],
  woods:[[713,489,47,28,34,'chestnut'],[774,404,60,34,50,'chestnut'],[755,303,59,26,34,'oak'],
   [649,253,40,34,32,'chestnut'],[671,211,48,29,30,'oak'],[815,354,60,42,42,'pine'],[790,114,49,33,38,'oak'],
   [813,13,42,54,44,'chestnut'],[772,55,52,43,52,'oak'],[923,143,40,58,40,'pine'],
   [924,-29,42,45,43,'oak'],[698,53,43,50,39,'chestnut'],[620,71,53,42,44,'oak'],
   [558,-47,51,32,32,'oak'],[491,-91,45,41,33,'chestnut'],...filtriSettlement.woods]},
 {id:'sorgenti',name:'Colline delle Sorgenti',shared:false,reach:[4490,5950],bounds:[145,974,-815,-49],
  houses:[[581,-128,7.5,9.8,.76,2,'stone'],[574,-142,6.0,8.2,.65,2,'farm'],[585,-154,5.4,7.7,.68,1,'store'],
   [663,-246,6.7,8.1,.06,2,'stone'],[677,-242,7.2,10.0,.04,2,'farm'],[685,-254,5.2,7.3,-.17,1,'store'],
   [430,-404,7.3,10.1,-.73,2,'mill'],[419,-414,5.8,8.1,-.83,2,'farm'],[423,-432,6.4,8.7,-.69,2,'stone'],
   [410,-449,6.2,7.9,-.86,1,'store'],[416,-568,7.2,9.8,1.42,2,'farm'],[400,-565,6.1,8.6,1.65,2,'farm'],
   [384,-573,5.7,7.4,1.73,1,'stone'],[412,-591,6.4,8.3,1.73,2,'stone'],[395,-604,6.8,8.9,1.90,2,'farm'],
   [356,-650,6.2,8.5,1.36,1,'store'],[343,-645,5.7,7.1,1.48,2,'stone'],
   [520,-674,7.5,9.6,-.15,2,'farm'],[538,-677,6.7,8.7,-.02,2,'stone'],[532,-693,7.5,9.9,-.10,3,'farm'],
   [549,-690,6.8,8.9,-.02,2,'farm'],[544,-708,6.0,8.2,.12,2,'stone'],[566,-716,6.2,8.4,-.02,1,'store'],...sorgentiFarms.houses],
  courts:sorgentiFarms.courts,walls:sorgentiFarms.walls,plantedEdges:sorgentiFarms.edges,
  plots:[[603,-207,.10,71,9.2,3,77,-2.5,'orchard'],[431,-455,-.78,78,8.8,4,53,1.18,'vine'],
   [788,-197,-.36,89,8.9,4,75,3.37,'orchard'],[382,-582,1.36,99,9,4,56,.95,'orchard'],
   [358,-623,.96,68,9,3,52,1,'vine'],[535,-658,.31,81,9.4,4,44,3.26,'vine'],
   [538,-109,-.42,82,8.6,3,82.0,2.55,'orchard'],...sorgentiFarms.plots],
  trails:[[[578,-130],[580,-146],[596,-164],[617,-178]],[[650,-240],[674,-252],[688,-257]],
   [[420,-399],[434,-408],[421,-428],[409,-456]],[[423,-549],[403,-565],[389,-584],[404,-592],[395,-604],[365,-632],[350,-654]],
   [[511,-666],[525,-681],[539,-687],[549,-698],[557,-715],[572,-725]],
   [[502,-138],[515,-127],[533,-123],[550,-119],[566,-125]],...sorgentiFarms.lanes],
  water:[[429,-405],[409,-421],[393,-447],[375,-467]],
  channels:[[869,-212,-1.18,121,22,11.7],[794,-305,-.58,109,18,7.6],[376,-494,1.26,111,13,7.4],
   [569,-628,-.61,115,18,9.6],[576,-739,.29,92,21,7.9]],
  stone:[[738,-190,-.52,51,18,4],[851,-171,.67,63,25,7],[848,-302,.80,55,21,6],[463,-408,.74,58,21,5],
   [454,-489,1.11,47,19,5],[382,-531,.32,65,22,5],[553,-612,.67,53,21,4],[570,-741,1.07,62,20,5],
   [277,-653,1.10,40,17,4]],
  woods:[[625,-266,66,40,52,'oak'],[592,-379,65,49,46,'oak'],[409,-380,49,32,41,'chestnut'],[362,-482,60,30,39,'oak'],
   [342,-552,59,41,39,'cypress'],[445,-623,47,40,35,'pine'],[260,-604,58,33,43,'oak'],[284,-753,59,31,45,'pine'],
   [817,-279,53,36,41,'chestnut'],[880,-235,61,47,49,'pine'],[602,-710,61,43,43,'chestnut'],...sorgentiFarms.woods]},
 {id:'foce',name:'Marina della Foce',shared:true,reach:[5660,6750],bounds:[-402,467,-847,-188],
  houses:[[-145,-426,6.5,10.3,-2.44,2,'harbour'],[-134,-430,6.6,9.4,-2.42,3,'harbour'],
   [-125,-422,7,8.8,-2.65,2,'harbour'],[-115,-428,6.8,8.8,-2.62,2,'harbour'],
   [-111,-439,6.8,8.1,-2.17,2,'store'],[-103,-432,6.2,7.9,-2.51,2,'harbour'],
   [-93,-444,6.8,9.0,-2.15,2,'harbour'],[-82,-435,6.5,9.9,-2.41,2,'farm'],
   [-284,-500,6.4,8.2,2.94,2,'harbour'],[-273,-505,7.5,9.3,3.02,3,'harbour'],
   [-256,-503,7.4,9.7,3.02,3,'harbour'],[-247,-505,6.8,8.4,2.91,3,'harbour'],
   [-236,-505,6.6,8.3,2.86,2,'harbour'],[-224,-512,7.7,9.9,2.84,3,'harbour'],
   [-242,-520,7.0,10,2.94,2,'stone'],[-230,-519,7.5,9.3,2.82,3,'harbour'],
   [-213,-529,6.8,8.2,-2.98,2,'farm'],[-202,-526,7.9,9.7,-3.05,2,'harbour'],
   [-188,-530,7.8,8.4,2.94,2,'farm'],[-177,-542,6.8,8.3,2.81,1,'store'],
   [-94,-512,6.0,8.5,-.67,2,'farm'],[-83,-507,7.1,10.3,-.77,2,'harbour'],[-77,-493,6.8,9.2,-.82,2,'harbour'],
   [-79,-520,6.5,8.2,-.18,1,'stone'],
   [-59,-503,7.8,10.2,-.53,2,'farm'],[-47,-514,5.9,8.5,-.52,1,'store'],
   [46,-464,7.5,9.8,.57,2,'mill'],[59,-477,5.9,8,.72,1,'store'],
   [91,-295,7.5,9.7,2.09,2,'farm'],[78,-289,6.6,9.0,2.36,2,'stone'],[66,-297,6.0,8.1,1.79,1,'store'],
   [-242,-292,8.6,10.1,1.67,1,'stone'],[-230,-281,6.6,9.1,1.49,1,'farm'],...foceApproach.houses],
  plots:[[31,-431,.23,72,8.8,3,15,1.6,'vine'],[105,-348,.20,94,6.1,3,17,2.3,'vine'],
   [58,-363,-.10,58,6.0,3,12,1.9,'orchard'],[-101,-516,.24,85,8.3,4,8.9,2.65,'orchard'],
   [-263,-509,-.30,74,6.2,3,12,1.7,'orchard'],[-219,-534,-.20,59,8.5,3,11,1.3,'vine'],
   [-57,-503,1.40,86,7.9,4,13,2.1,'vine'],[-75,-430,.82,52,8.4,3,8.2,1.38,'orchard'],
   [-239,-303,1.47,78,7.2,3,9.4,1.7,'orchard'],...foceApproach.plots],
  trails:[[[-149,-432],[-139,-437],[-127,-435],[-116,-432],[-108,-421],[-98,-419],[-86,-426]],
   [[-288,-496],[-276,-495],[-266,-495],[-256,-499],[-247,-502],[-233,-505],[-220,-512],[-211,-525],[-188,-534],[-168,-545]],
   [[-106,-512],[-96,-506],[-84,-503],[-72,-512],[-55,-527]],
   [[-106,-484],[-96,-477],[-97,-466],[-96,-457],[-89,-449],[-80,-442]],
   [[39,-475],[52,-470],[56,-458],[72,-437]],[[57,-309],[70,-293],[84,-293],[92,-305],[109,-313]],
   [[-261,-306],[-252,-295],[-244,-289],[-232,-278],[-225,-272]],...foceApproach.trails],
  coast:[[-190,-516,-219,-510,-251,-493,-274,-479],[-155,-437,-188,-448,-212,-454,-226,-451]],
  outerCoast:[[-286,-498,-303,-481,-322,-457,-335,-430,-329,-413]],
  yards:[[-247,-501,2.82,35,9.8],[-160,-442,-2.63,26,7.6]],
  boats:[[-200,-17.05,-491,1.16,5.7],[-213,-17.05,-487,1.43,7.4],[-244,-17.05,-473,-.79,4.4],
   [-251,-17.05,-477,.24,7.3],[-157,-17.05,-451,1.01,5.9],[-174,-17.05,-443,.82,4.9]],
  stone:[[-165,-421,-.43,62,20,4],[-115,-453,-1.42,44,17,4],[-149,-519,-.82,61,19,5],
   [-300,-489,-.28,56,16,6],[-265,-504,-.21,62,16,5],[-213,-532,-.18,61,18,4],
   [-166,-539,-1.02,62,20,4],[130,-312,-.33,78,24,5],[-260,-323,1.53,65,20,4],[-265,-261,1.11,65,24,5],...foceApproach.stone],
  woods:[[-109,-395,47,25,37,'cypress'],[-71,-434,31,23,19,'maquis'],[-150,-516,43,30,31,'maquis'],
   [-296,-514,29,17,33,'maquis'],[-234,-541,42,21,45,'pine'],[-187,-557,39,22,34,'olive'],
   [-48,-553,49,33,42,'pine'],[-49,-534,42,27,35,'cypress'],[78,-500,48,40,33,'oak'],
   [123,-303,52,40,47,'oak'],[62,-318,50,26,34,'olive'],[-252,-328,31,40,36,'maquis'],[-241,-257,30,33,26,'pine'],
   ...foceApproach.woods],walls:foceApproach.walls,courts:foceApproach.courts,porticos:foceApproach.porticos},
 calaSettlement,pietraSettlement,fontiRebuild,sellaReach,valleyReach,
];

const clamp=x=>Math.max(0,Math.min(1,x));
export function tourEase(a,b,x){
 const t=clamp((x-a)/(b-a));return t*t*(3-2*t);
}
export function tourSiteWeight(region,x,z){
 const [x0,x1,z0,z1]=region.bounds;
 if(x<=x0||x>=x1||z<=z0||z>=z1)return 0;
 return tourEase(x0,x0+28,x)*(1-tourEase(x1-28,x1,x))*tourEase(z0,z0+28,z)*(1-tourEase(z1-28,z1,z));
}
export function tourSiteClear(x,z,pad=0){
 return !inPietraGrove(x,z)&&!inFontiWood(x,z)&&!inSellaWood(x,z)&&!inValleyWoods(x,z)&&ginestreTour.every(region=>!tourSiteWeight(region,x,z)||region.houses.every(([a,b,w,d])=>
  Math.abs(x-a)>w*.61+pad||Math.abs(z-b)>d*.70+pad));
}

export function gradeGinestreTour(x,z,y,roadDistance,width,common){
 if(roadDistance<width+10)return y;
 for(const region of ginestreTour){
  if(region.shared!==common)continue;
  const weight=tourSiteWeight(region,x,z);
  if(weight<=0)continue;
  const outer=weight*tourEase(width+10,width+28,roadDistance);
  // The cultivated benches taper up the folded rock faces and leave the crests whole.
  const fieldWeight=region.id==='canale'?filtriFieldWeight(x,z,roadDistance):1;
  if(region.id==='cala')y=shapeCalaforte(x,z,y,roadDistance,width);
  if(region.id==='pietra')y=shapePietraBanks(x,z,y,roadDistance,width);
  if(region.id==='fonti')y=shapeFontiFlanks(x,z,y,roadDistance,width);
  if(region.id==='sella')y+=(shapeSellaShoulders(x,z,y,roadDistance,width)-y)*weight;
  if(region===valleyReach)y+=ginestreValleyRise(x,z,roadDistance,width);
  for(const [a,b,az,length,channel,depth] of region.channels??[]){
   const co=Math.cos(az),si=Math.sin(az),u=(x-a)*co+(z-b)*si,v=-(x-a)*si+(z-b)*co;
   const along=1-tourEase(length*.28,length*.50,Math.abs(u));
   if(along<=0)continue;
   const cut=v-4.8*Math.sin(u*.037)-2.7*Math.sin(u*.082);
   const stream=Math.exp(-(cut*cut)/(channel*channel*.26));
   const bank0=(cut+.79*channel)/channel,bank1=(cut-1.20*channel)/channel;
   const berms=.28*Math.exp(-bank0*bank0/.29)+.38*Math.exp(-bank1*bank1/.35);
   y+=outer*along*depth*(berms-stream);
  }
  for(const [a,b,az,span,step,tiers,crest,rise] of region.plots){
   // The approach orchards follow the existing bank through the lower bend.
   if(region.id==='cala'&&a>0)continue;
   const co=Math.cos(az),si=Math.sin(az),u=(x-a)*co+(z-b)*si,v=-(x-a)*si+(z-b)*co;
   const across=v-.9*Math.sin(u*.09)-1.3*Math.sin(u*.026);
   const terrace=across/step;
   const t=tourEase(-.6,.09,terrace)*(1-tourEase(tiers-.43,tiers+.62,terrace))*
     (1-tourEase(span*.35,span*.62,Math.abs(u)))*outer*fieldWeight;
   if(t<=0)continue;
   const graded=region.id==='sorgenti'||region.id==='cala'||region.id==='pietra'||region.id==='fonti'||region.id==='sella';
   const nextTier=Math.floor(terrace+.32);
   const tier=graded?nextTier-1+tourEase(-.28,.20,terrace-nextTier):Math.floor(terrace);
   const bed=crest+rise*Math.max(0,Math.min(tiers,tier))+.028*u+1.1*Math.sin(u*.024);
   const cap=common?4.2:graded?4.8:8.1;
   y+=Math.max(-cap,Math.min(cap,bed-y))*t;
  }
  // Shared ditch and tilted flysch extends independently of the house pads.
  for(const [a,b,az,span,depth] of region.stone??[]){
   const co=Math.cos(az),si=Math.sin(az),u=(x-a)*co+(z-b)*si,v=-(x-a)*si+(z-b)*co;
   const age=Math.exp(-(u*u/(span*span*.20)+v*v/(depth*depth*.64)));
   y+=outer*age*(3.5*Math.sin(.145*v+.055*u)-1.95*Math.exp(-(((v-2.6*Math.sin(u*.061))/3.25)**2)));
  }
  if(region.id==='canale')y=seatFiltriBenches(x,z,y,roadDistance,width,fieldWeight);
  if(region.id==='sorgenti')y=seatSorgentiFields(x,z,y,roadDistance,width);
 }
 return y;
}

export function paintGinestreTour(T,common){
 const oak=new T.Color(0x4b5840),pine=new T.Color(0x4a5744),scrub=new T.Color(0x697358),loam=new T.Color(0x897155);
 const orchardFloor=new T.Color(0x777452),sellaClay=new T.Color(0x796b52);
 const {pow,sin,cos,exp}=Math;
 return (c,x,z)=>{
  for(const region of ginestreTour){
   if(region.shared!==common||!tourSiteWeight(region,x,z))continue;
   if(region.id==='sella')c.lerp(sellaClay,sellaSoilCover(x,z));
   for(const [a,b,w,h,,kind] of region.woods){
    if(Math.abs(x-a)>w||Math.abs(z-b)>h)continue;
    const radius=pow((x-a)/w,2)+pow((z-b)/h,2),shade=.79+.12*sin(.136*x+.073*z)+.09*cos(.091*z-.077*x);
    c.lerp(kind==='oak'||kind==='chestnut'?oak:kind==='pine'?pine:scrub,(1-tourEase(.15,1.03,radius))*shade*.79);
   }
   for(const [a,b,az,span,step,tiers,,,crop] of region.plots){
    const co=cos(az),si=sin(az),u=(x-a)*co+(z-b)*si,v=-(x-a)*si+(z-b)*co;
    if(Math.abs(u)>span*.58||v< -7||v>step*tiers+7)continue;
    const reach=exp(-pow(u/(span*.52),4))*tourEase(-6,2,v)*(1-tourEase(step*tiers-3,step*tiers+6,v));
    const orchard=(region.id==='canale'||region.id==='sorgenti'||region.id==='cala'||region.id==='pietra'||region.id==='fonti'||region.id==='sella')&&crop==='orchard';
    const furrow=cos(v/step*2*Math.PI+.55*sin(u*.12));
    c.lerp(orchard?orchardFloor:loam,reach*(.43+(orchard?.07:.12)*furrow));
   }
  }
 };
}
