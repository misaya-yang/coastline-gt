import {vehicleStream} from '../../cars/geometry-stream.mjs';
import {surveySurface} from './survey-surface.mjs';

const families=['river-terrace','jointed-wall','gully-mouth','caliche-bench','mine-spoil','playa-rim',
 'faulted-escarpment','colluvial-apron'];
const archive=[new URL('./river-terraces.bin.gz',import.meta.url),new URL('./river-terraces-low.bin.gz',import.meta.url)];
const loading=new WeakMap();
const valleyPanels=[[2768,3048],[3048,3328],[3328,3608],[3608,3888],[3888,4196]];
// Maximum fitted distance from the road in survey metres. The inside bank
// narrows through the hairpins and at the headframe. The middle basin opens
// on the opposite side over the old gravel terraces and the distant bluff.
const valleyWidths=[
 [[2768,59],[2840,55],[2895,57],[2980,58],[3105,59],[3195,58],[3275,75],
  [3380,128],[3485,188],[3580,224],[3650,179],[3730,139],[3793,79],
  [3860,57],[3980,65],[4080,110],[4196,113]],
 [[2768,77],[2845,66],[2910,105],[3040,113],[3195,151],[3270,138],[3390,96],
  [3500,98],[3590,82],[3654,52],[3710,44],[3770,48],[3850,79],[3980,102],
  [4070,114],[4196,123]],
];
const rimSpine=[
 [5282,32],[5326,26],[5383,33],[5443,38],[5500,43],[5544,34],[5590,29],
 [5656,29],[5717,38],[5787,30],[5830,32],[5870,32],[5948,45],
];
const easternSpine=[
 [2948,38],[2997,34],[3055,32],[3109,33],[3154,39],[3212,34],
 [3268,36],[3322,45],[3380,38],[3438,35],[3494,42],[3554,37],[3632,47],
];
const chalkSpine=[
 [4856,38],[4893,32],[4937,30],[4984,37],[5025,42],[5073,35],
 [5114,44],[5161,46],[5210,47],[5254,40],[5286,35],
];
const chalkApronLeft=[[4906,40],[4940,34],[4971,36],[5006,35],[5059,48]];
const chalkApronRight=[[4939,41],[4974,36],[5019,33],[5050,41],[5097,44]];
const narrowsApron=[[5159,39],[5215,33],[5268,43],[5319,39],[5372,31],
 [5412,32],[5459,37],[5509,35],[5559,43],[5589,50]];

// Strikes are fitted to the watershed or existing rock bed, with intervening
// unfilled gullies. Station values label the road overlook, not an asset grid.
// Station, side (+ left), setback (m), heading change (radians), scale along
// strike, width across the slope, rise, type, and independently authored mesh.
const reaches=[
 ['Water tower / basal talus',154,-1,42,.22,1.61,1.25,1.04,'jointed-wall',0],
 ['Water tower / outer spillway',263,1,49,-.40,1.39,1.39,.85,'gully-mouth',1],
 ['West dip / drained apron',493,-1,36,-.32,1.91,1.13,.83,'river-terrace',0],
 ['West dip / shale foot',611,1,41,.29,1.59,1.20,.68,'river-terrace',1],
 ['Claron gate / dark basal courses',981,1,38,.24,1.50,1.12,1.05,'jointed-wall',1],
 ['Claron gate / scoured ditch',1072,-1,30,-.27,1.60,.97,.74,'gully-mouth',0],
 ['North headland / eroded neck',1238,-1,43,.34,1.63,1.34,.83,'jointed-wall',0],
 ['Juniper / inside wash mouth',1510,1,30,.29,1.17,.81,.74,'gully-mouth',1],
 ['Juniper / broken sandstone end',1519,-1,31,.17,1.31,.95,1.01,'jointed-wall',1],
 ['Juniper / down-dip clay contact',1561,-1,35,-.14,1.23,1.14,1.07,'river-terrace',0],
 ['Ferry bend / overbank gravel terrace',1650,1,40,-.22,1.33,1.22,1.07,'river-terrace',1],
 ['Ferry bend / outer tributary fan',1751,1,37,.28,1.48,1.07,.90,'gully-mouth',0],
 ['Middle Flat / early gypsum bench',1807,-1,39,-.25,1.28,1.13,.93,'caliche-bench',0],
 ['Middle Flat / south fork terrace',1974,-1,34,-.25,1.44,1.04,.76,'river-terrace',0],
 ['Middle Flat / west runoff tongue',2046,1,36,.23,1.52,1.16,.81,'gully-mouth',1],
 ['Dry Crossing / resistance break',2327,-1,35,.18,1.88,1.15,1.27,'jointed-wall',0],
 ['Dry Crossing / inner gravel loop',2462,1,37,-.27,1.53,1.30,.70,'gully-mouth',0],
 ['Barley saddle / headward rill',2694,-1,41,.41,1.39,1.34,1.06,'caliche-bench',1],
 ['Eastern basin / mine approach debris tongue',3607,-1,49,.40,1.39,1.09,.76,'mine-spoil',0],
 ['Mine / broken bed under approach',3855,1,70,-.13,1.48,1.64,1.08,'jointed-wall',1],
 ['Mine / tipped quarry residue beyond the headframe',3870,-1,73,-.25,1.56,1.29,1.14,'mine-spoil',0],
 ['Mine / old ore bank past the timber foundations',3899,-1,52,.47,.91,1.08,1.10,'mine-spoil',1],
 ['Mine / older spoil erosion beside the trestle',3934,-1,52,.31,1.43,1.24,.99,'mine-spoil',1],
 ['Mine / recut outwash over the east foot',3986,1,65,.30,1.39,1.38,.78,'gully-mouth',0],
 ['East varnish / undermined pillar toe',4277,-1,44,-.14,1.76,1.18,1.09,'jointed-wall',0],
 ['East varnish / clay gully apron',4418,1,34,.27,1.77,1.11,.91,'gully-mouth',1],
 ['East varnish / close sandstone terrace',4424,-1,32,-.14,1.44,1.02,1.06,'river-terrace',0],
 ['East varnish / splintered apron',4537,-1,35,.29,1.30,1.08,.87,'river-terrace',1],
 ['Chalk approach / outer bench',4777,1,39,.32,1.66,1.20,.92,'caliche-bench',1],
 ['Chalk approach / truncated bench above the first feeder',4820,1,45,-.30,1.04,1.13,.83,'faulted-escarpment',1],
 ['Chalk approach / gravel at pinch',4907,-1,43,-.25,1.45,1.30,.86,'caliche-bench',0],
 ['Chalk approach / fractured lower cap',4980,1,40,-.30,1.23,1.19,1.05,'faulted-escarpment',0],
 ['Chalk approach / lower sandstone across the wash',4994,-1,41,.19,1.18,1.20,1.06,'faulted-escarpment',1],
 ['Chalk approach / back-slope caliche contacts',5018,1,72,.37,1.55,1.08,.93,'caliche-bench',1],
 ['Chalk approach / tilted rear scarp',5089,-1,53,-.36,1.15,1.08,.96,'faulted-escarpment',0],
 ['Chalk approach / apron past the outcrop',5081,1,43,.24,1.15,1.12,.86,'gully-mouth',1],
 ['Chalk narrows / stepped rock below the west shoulder',5173,1,41,-.37,1.32,1.21,1.12,'faulted-escarpment',1],
 ['Chalk narrows / collapsed slab front',5192,-1,45,.27,1.44,1.37,.96,'faulted-escarpment',0],
 ['Chalk narrows / split before the lower gulch',5270,1,44,-.26,1.55,1.15,.77,'gully-mouth',1],
 ['South Rim / terminal gravel fan',5327,1,35,.32,1.22,1.11,.97,'gully-mouth',0],
 ['South Rim / opposite fractured bed foot',5362,-1,39,-.27,1.31,1.16,.83,'river-terrace',1],
 ['South Rim / outcrop taper beside the outer feeder',5421,1,45,.31,1.21,1.22,.80,'faulted-escarpment',0],
 ['South Rim / breached ridge over the inside bend',5434,-1,50,-.41,1.66,1.36,1.01,'faulted-escarpment',1],
 ['South Rim / fan under the outer feeder',5483,-1,42,-.20,1.37,1.35,.83,'gully-mouth',0],
 ['South Rim / deflected lower scarp',5527,1,52,-.38,1.60,1.24,.87,'faulted-escarpment',0],
 ['South Rim / outer runoff trunks',5563,-1,42,.30,1.78,1.17,.99,'gully-mouth',0],
 ['South Rim / buried northern end of the interior bed',5592,1,48,.18,1.48,1.24,.70,'faulted-escarpment',1],
 ['South Rim / interior bedrock bench',5684,1,46,-.27,1.37,1.36,.94,'faulted-escarpment',1],
 ['South Rim / collapsed toe of the interior bed',5689,1,37,.29,1.12,1.06,.78,'gully-mouth',1],
 ['South Rim / colluvial fines',5883,-1,38,.28,1.45,1.21,.71,'river-terrace',0],
 ['West Dry Creek / distal chalk fan',6170,1,44,.36,1.66,1.19,.98,'caliche-bench',1],
 ['Salt Pan / first sediment ridge',6897,-1,38,-.38,1.71,1.16,1.20,'playa-rim',0],
 ['Salt Pan / east wash drainage',7055,1,42,.23,1.48,1.22,1.02,'gully-mouth',1],
 ['Salt Pan / close crescent over older evaporites',7060,-1,30,.41,1.22,.86,1.78,'playa-rim',0],
 ['Salt Pan / changing evaporation rim',7137,-1,32,-.24,1.55,1.11,1.45,'playa-rim',1],
 ['Salt Pan / north terraced bend',7258,1,41,.34,1.39,1.28,1.05,'playa-rim',0],
 ['Return wash / high outside terrace',7608,1,39,.36,1.46,1.18,.85,'caliche-bench',1],
 ['Return wash / outer gravel break',7698,-1,34,.40,1.22,1.05,.81,'river-terrace',1],
 ['Return wash / remnant cut near the overlook',7731,1,30,-.18,1.31,.98,.98,'caliche-bench',0],
 ['Return wash / inner gypsum contact',7770,1,38,-.44,1.62,1.37,1.02,'caliche-bench',0],
 ['Return wash / final river head',7815,-1,43,-.23,1.53,1.28,.80,'gully-mouth',0],
 ['Return basin / abandoned floodplain across the ravine',7938,-1,163,.68,3.2,2.55,1.15,'river-terrace',0],
];

const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}

export function decodeRiverTerraces(raw){
 return decodeTerraceArchive(raw,(families.length+valleyPanels.length)*2+1);
}

export function decodeTerraceArchive(raw,total){
 const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
 if(raw.length<5||view.getUint32(0)!==0x52544d31||view.getUint8(4)!==total)
  throw Error('Invalid Red Mesa terrace archive');
 let cursor=5;
 return Array.from({length:total},(_,shape)=>{
  if(cursor+4>raw.length)throw Error('Truncated Red Mesa terrace');
  const vertices=view.getUint16(cursor,true),indices=view.getUint16(cursor+2,true);
  cursor+=4;
  if(vertices<3||indices<3||indices%3||cursor+vertices*12+indices*2>raw.length)
   throw Error('Invalid Red Mesa terrace geometry');
  const p=new Float32Array(vertices*3),pigment=new Uint8Array(vertices*3),water=new Uint8Array(vertices*3);
  for(let i=0;i<vertices;i++,cursor+=12)for(let k=0;k<3;k++){
   p[3*i+k]=view.getInt16(cursor+2*k,true)*.01;
   pigment[3*i+k]=view.getUint8(cursor+6+k);
   water[3*i+k]=view.getUint8(cursor+9+k);
  }
  const idx=new Uint16Array(indices);
  for(let i=0;i<indices;i++,cursor+=2){
   idx[i]=view.getUint16(cursor,true);
   if(idx[i]>=vertices)throw Error('Invalid Red Mesa terrace index');
  }
  if(shape===total-1&&cursor!==raw.length)throw Error('Unexpected Red Mesa terrace data');
  return {p,pigment,water,idx};
 });
}

function loadTerraces(T,low){
 let both=loading.get(T);
 if(!both){both=[];loading.set(T,both);}
 const i=Number(low);
 return both[i]??=vehicleStream(archive[i],1000000).then(decodeRiverTerraces).catch(error=>{
  delete both[i];throw error;
 });
}

function regionFrame(track,station,side,setback,rotate){
 const q=track.sample(station);
 const ax=q.x+side*Math.cos(q.yaw)*setback,az=q.z-side*Math.sin(q.yaw)*setback;
 const tx=Math.sin(q.yaw+rotate),tz=Math.cos(q.yaw+rotate);
 const ox=side*tz,oz=-side*tx;
 return (u,v)=>[ax+tx*u+ox*v,az+tz*u+oz*v];
}

export function terrainReach(T,site,shape,{track,datum,ground,material,pigment,verge=[10,18],stoneMaterial},collector){
 const [name,station,side,setback,angle,long,wide,tall]=site;
 const place=collector??regionFrame(track,station,side,setback,angle);
 const {p,pigment:stone,water,idx}=shape;
 const points=new Float32Array(p.length),colour=new Float32Array(p.length);
 const runoff=new Float32Array(p.length/3*2),curve=new Float32Array(p.length/3);
 const index=idx.slice(),anchor=ground(...place(0,0)),seat=new Float32Array(p.length/3);
 const valley=site[8]==='sandstone-valley';
 const facies=valley||site[8]==='runoff-collector'?new Float32Array(seat.length*4):null;
 const occlusion=facies?new Uint8Array(seat.length):null;
 const contact=facies&&stoneMaterial?.isMaterial;
 const soilGain=contact?.57:1;
 const stoneGain=contact&&!valley?.69:1;
 let exposed=0,lift=0;
 for(let i=0;i<p.length;i+=3){
  const u=p[i]*long,v=p[i+2]*wide,h=p[i+1]*tall,[x,z]=place(u,v);
  const soil=ground(x,z),clearance=smooth(track.width+verge[0],track.width+verge[1],datum.near(x,z).d);
  const feather=water[i]/255,channel=water[i+1]/255;
  const scree=valley?(water[i+2]&15)/15:water[i+2]/255;
  // Hard sandstone shelf dip is independent of the v slope under it.
  // Limit the adjustment on a raised existing cut to avoid a floating cap.
  const bedding=!valley&&feather>0
   ?clamp(.64*(ground(...place(u*.86,Math.min(0,v*.18)))-soil)+.10*(anchor-soil),-2.2,1.20)*feather
   :0;
  const delta=(h+bedding)*clearance-.45;
  // A vertex below the lip goes all the way under the actual underlying
  // triangle. At the foot normalize against the exposed alluvial strata.
  const y=soil+delta;
  points[i]=x;points[i+1]=y;points[i+2]=z;
  if(delta>.4){exposed++;lift=Math.max(lift,delta);}
  const cover=smooth(.06,1.54,delta);
  const sample=pigment?.(x,z)??{r:.412,g:.225,b:.134,channel:0,deposit:0,curvature:0};
  colour[i]=mix(sample.r*soilGain,stoneGain*stone[i]/255,cover);
  colour[i+1]=mix(sample.g*soilGain,stoneGain*stone[i+1]/255,cover);
  colour[i+2]=mix(sample.b*soilGain,stoneGain*stone[i+2]/255,cover);
  runoff[i/3*2]=mix(sample.channel,.19+.62*channel,cover);
  runoff[i/3*2+1]=mix(sample.deposit,.64*scree+.13*channel,cover);
  curve[i/3]=mix(sample.curvature,-.22*feather+.39*channel+.13*scree,cover);
  seat[i/3]=cover;
  if(facies){
   // Same measured sandstone, packed sediment and short-range occlusion
   // as the Chalk cut. Only the in-situ rock receives vertical varnish.
   const k=i/3,unit=4*k;
   facies[unit]=valley?feather:.31*feather;
   facies[unit+1]=channel;
   facies[unit+2]=scree;
   facies[unit+3]=cover;
   occlusion[k]=valley?(water[i+2]>>4)*17:0;
  }
 }
 if(exposed<p.length*.072||lift<1.3)return;
 if(side<0){
  for(let i=0;i<index.length;i+=3){const tmp=index[i+1];index[i+1]=index[i+2];index[i+2]=tmp;}
 }
 const mesh=new T.BufferGeometry(),rgb=new Uint8Array(p.length/3*2).fill(255);
 mesh.setAttribute('position',new T.BufferAttribute(points,3));
 mesh.setAttribute('color',new T.BufferAttribute(colour,3));
 mesh.setAttribute('arroyos',new T.BufferAttribute(runoff,2));
 mesh.setAttribute('landformCurvature',new T.BufferAttribute(curve,1));
 mesh.setAttribute('ridgeLight',new T.Uint8BufferAttribute(rgb,2,true));
 if(facies){
  mesh.setAttribute('chalkBeds',new T.BufferAttribute(facies,4));
  mesh.setAttribute('localOcclusion',new T.BufferAttribute(occlusion,1,true));
 }
 mesh.setIndex(new T.BufferAttribute(index,1));
 mesh.computeVertexNormals();
 const {normal}=mesh.attributes,terrainNormal=new T.Vector3(),rockNormal=new T.Vector3();
 for(let i=0;i<seat.length;i++){
  if(seat[i]>.998)continue;
  const x=points[i*3],z=points[i*3+2];
  terrainNormal.set(ground(x-1.35,z)-ground(x+1.35,z),2.7,ground(x,z-1.35)-ground(x,z+1.35)).normalize();
  rockNormal.fromBufferAttribute(normal,i);
  terrainNormal.lerp(rockNormal,seat[i]).normalize();
  normal.setXYZ(i,terrainNormal.x,terrainNormal.y,terrainNormal.z);
 }
 mesh.computeBoundingBox();mesh.computeBoundingSphere();
 const result=new T.Mesh(mesh,contact?stoneMaterial:material);
 result.name='Painted Rim / '+name;result.receiveShadow=true;
 result.userData={station,side,formation:site[8],lift};
 return result;
}

// Contiguous unrolled sections end before the first detached fragment.
// Weld the lighting attributes after bending both sections onto the survey.
function valleyJoin(T,previous,panel,shape){
 let cols=1;
 const p=shape.p;
 while(3*cols<p.length&&p[cols*3]===p[0])cols++;
 let end=cols;
 while(3*end<p.length&&p[end*3]>p[3*(end-cols)])end+=cols;
 const now=panel.geometry.attributes;
 if(previous){
  const {attributes:prior,offset}=previous;
  const normal=new T.Vector3(),other=new T.Vector3();
  for(let k=0;k<cols;k++){
   normal.fromBufferAttribute(prior.normal,offset+k).add(other.fromBufferAttribute(now.normal,k)).normalize();
   prior.normal.setXYZ(offset+k,normal.x,normal.y,normal.z);
   now.normal.setXYZ(k,normal.x,normal.y,normal.z);
   const a=prior.localOcclusion.array,b=now.localOcclusion.array;
   a[offset+k]=b[k]=Math.max(a[offset+k],b[k]);
  }
 }
 return {attributes:now,offset:end-cols};
}

function collectorFrame(T,track,spine,side,span){
 const points=spine.map(([s,d])=>{
  const [x,z]=regionFrame(track,s,side,d,0)(0,0);
  return new T.Vector3(x,0,z);
 });
 const bank=new T.CatmullRomCurve3(points,false,'centripetal');
 const samples=new Map();
 return (u,v)=>{
  let row=samples.get(u);
  if(!row){
   const t=clamp(u/span+.5),pt=bank.getPointAt(t),slope=bank.getTangentAt(t);
   row=[pt.x,pt.z,side*slope.z,-side*slope.x];samples.set(u,row);
  }
  return [row[0]+row[2]*v,row[1]+row[3]*v];
 };
}

function valleyFrame(track,station,bank){
 const side=bank===0?-1:1,widths=valleyWidths[bank],rows=new Map();
 return (strike,cross)=>{
  let row=rows.get(strike);
  if(!row){
   const distance=station+strike;
   const i=Math.max(1,widths.findIndex(([s])=>s>=distance));
   const [before,a]=widths[i-1],[after,b]=widths[i];
   const width=mix(a,b,smooth(before,after,distance));
   const q=track.sample(distance);
   row=[q.x,q.z,side*Math.cos(q.yaw),-side*Math.sin(q.yaw),width];
   rows.set(strike,row);
  }
  const crossSlope=clamp(cross/120)**(1+.35*smooth(60,155,row[4]));
  const d=mix(14,row[4],crossSlope);
  return [row[0]+d*row[2],row[1]+d*row[3]];
 };
}

export async function installCanyonReaches(T,group,{track,datum,ground,low,rockMaterial,floodplain,chalk}){
 if(track.layout!=='grand'||!rockMaterial)return;
 const [archive,floor,scarps]=await Promise.all([loadTerraces(T,low),floodplain,chalk]);
 const pigment=surveySurface(group),terrain=floor??ground;
 const section=new T.Group();section.name='Painted Rim / bedrock reaches and connected deposits';
 const environment={track,datum,ground:terrain,material:rockMaterial,pigment,stoneMaterial:scarps?.children?.[0]?.material};
 const template=(family,revision)=>archive[2*families.indexOf(family)+revision];
 const {juniper,waterTower}=group.userData.topographicalSurvey??{};
 for(const site of reaches){
  if(scarps&&site[1]>=5327&&site[1]<=5592)continue;
  if(scarps?.userData.claron&&[154,263,7055,7060,7137].includes(site[1]))continue;
  if(juniper&&site[1]>=1490&&site[1]<=2340)continue;
  if(waterTower&&(site[1]===493||site[1]===611))continue;
  const shape=template(site[8],site[9]);
  const mesh=terrainReach(T,site,shape,environment);
  if(mesh)section.add(mesh);
 }
 const collectors=[
  [['South Rim / continuous gravel collector',5600,1,0,0,1,1.08,1.20,'runoff-collector'],rimSpine],
  [['Eastern basin / continuous gravel wash',3280,-1,0,0,1,1.25,1.41,'runoff-collector'],easternSpine],
  [['Chalk approach / sandstone-foot drainage',4984,1,0,0,1,.91,1.31,'runoff-collector'],chalkSpine],
  [['Chalk approach / left slope colluvium',4985,1,0,0,1,1.05,1.29,'colluvial-apron'],chalkApronLeft,152,template('colluvial-apron',0)],
  [['Chalk approach / right slope colluvium',5020,-1,0,0,1,1.02,1.04,'colluvial-apron'],chalkApronRight,152,template('colluvial-apron',0)],
  [['Chalk narrows / linked rockfall and alluvial fans',5395,-1,0,0,1,.98,1.26,'colluvial-apron'],narrowsApron,426,template('colluvial-apron',1)],
 ];
 for(const [site,spine,span=620,shape=archive.at(-1)] of collectors){
  // Keep the previous spillways beyond the new faces, clipping the stretches
  // now covered by the larger continuous alluvial sections on either bank.
  const trail=scarps&&spine===narrowsApron?spine.slice(0,4):
   scarps&&spine===rimSpine?spine.slice(7):spine;
  const channel=terrainReach(T,site,shape,environment,collectorFrame(T,track,trail,site[2],span));
  if(channel)section.add(channel);
 }
 const previous=[];
 for(const [i,[begin,end]] of valleyPanels.entries())for(const bank of [0,1]){
  const station=(begin+end)/2,side=bank===0?-1:1,label=bank===0?'right':'left';
  const site=[`East valley / ${begin}–${end} m ${label} bank`,station,side,0,0,1,1,1,'sandstone-valley'];
  const shape=archive[2*(families.length+i)+bank];
  const panel=terrainReach(T,site,shape,environment,valleyFrame(track,station,bank));
  if(panel){
   panel.userData.range=[begin,end];
   previous[bank]=valleyJoin(T,previous[bank],panel,shape);
   section.add(panel);
  }else previous[bank]=null;
 }
 group.add(section);
 if(scarps)group.add(scarps);
}
