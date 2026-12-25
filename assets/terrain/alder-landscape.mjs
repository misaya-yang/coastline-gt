// Alder Mill uses the original Creek valley terrain and track. Forest
// structure references https://research.fs.usda.gov/silvics/red-alder and
// https://www.dnr.wa.gov/publications/lm_hcp_ch4d.pdf. Timber districts are fictional.
// Original fir and cedar bough geometry uses the CC0 needle and bark photographs
// by Rico Cilliers and Rob Tuytel. See woodland-v98/CREDITS.md and SOURCES.md.
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';
import {forestStemIndex} from './forest-habitat.mjs';
import {alderForestNeedles,alderNeedles,alderStandConifer} from './alder-conifers.mjs';
import {alderLitter,stampAlder} from './alder-ground.mjs';
import {mountPlantBatches} from './mesa-flora/index.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';
import {noteCanopy} from '../../src/render/ground-cover.mjs';
import {alderCreek as creek,alderWater as water,alderRidgeGrove,mountAlderRidge} from './alder-ridge.mjs';
import {alderStumpSites,mountAlderStumps} from './alder-cutover.mjs';
import {mountAlderYard} from './alder-yard.mjs';
import {alderDeadfallSites,mountAlderDeadfall} from './alder-deadfall.mjs';
import {alderFloorSites,mountAlderFloor} from './alder-floor.mjs';

const stems=['redcedar','young Douglas-fir','mature Douglas-fir'];
const variants=[0,3,2];
const groundTypes=[
 {density:.33,height:[9,19],spacing:.84,cedar:.31}, // mill glade and slash
 {density:.86,height:[22,37],spacing:1.04,cedar:.62}, // shade and retained old trees
 {density:.93,height:[4.7,12],spacing:.72,cedar:.13}, // even-aged fir replanting
 {density:.63,height:[15,29],spacing:.91,cedar:.28}, // second growth and edge
 {density:.17,height:[6,16],spacing:.71,cedar:.25} // open cut
];
// Both sides of a route section are separate management units. The changes
// span dozens of metres and leave copses in the young plots and open land.
const districts=[
 [0,164,0,3],[164,377,3,1],[377,610,1,4],[610,865,2,1],
 [865,1100,4,3],[1100,1288,1,2],[1288,1520,3,1],
 [1520,1733,2,4],[1733,1985,1,3],[1985,2089,3,0]
];
const palette=[
 [0xd2d9bf,0xbfcfb5,0xd1d6b4,0xb8c4a6],
 [0xd4dbc4,0xc0ccaf,0xcbd8c0,0xb4c4ab],
 [0xd2d7bc,0xc5d0b4,0xbdc8ad,0xc9d5b3]
];
const widths=[0,20,36,60,89,125,169,227,312,382];
const clearings=[[108,-34.8,13,17],[120,-20.8,9,15],[124,-32.5,8,7],[142,-45,9,9],[510,42,9,10],[1224,-22.5,7,15]];
const pioneerGlades=[
 [189,-1,17,37],[372,1,18,45],[577,-1,20,42],
 [684,-1,16,54],[789,1,18,39],[943,-1,14,34],[1091,1,22,48],
 [1233,-1,21,48],[1333,1,18,42],[1498,-1,19,53],[1645,1,18,40],
 [1714,-1,23,51],[1857,-1,21,39],[1958,1,15,44]
];
const browseEdges=[
 [520,-1,25,74],[598,1,38,96],[714,1,28,72],[982,-1,22,58],
 [1258,-1,21,51],[1587,1,31,81],[1792,-1,38,82],[1917,1,26,65],
 [1945,-1,21,35],[1971,-1,24,41],[1998,1,19,38]
];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=n=>n*n*(3-2*n);
const TAU=Math.PI*2;
const rand=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

function hash(x,z){
 let k=Math.imul(x,374761393)+Math.imul(z,668265263);
 k=Math.imul(k^(k>>>13),1274126177);
 return ((k^(k>>>16))>>>0)/4294967295;
}
function patch(x,z){
 const ix=Math.floor(x),iz=Math.floor(z),u=smooth(x-ix),v=smooth(z-iz);
 return mix(mix(hash(ix,iz),hash(ix+1,iz),u),mix(hash(ix,iz+1),hash(ix+1,iz+1),u),v);
}
function location(ground,x,z){
 const y=ground(x,z),dx=(ground(x+1.8,z)-ground(x-1.8,z))/3.6,dz=(ground(x,z+1.8)-ground(x,z-1.8))/3.6;
 return {x,z,y,dx,dz,grade:Math.hypot(dx,dz)};
}
function foot(ground,{x,y,z},root){
 return Math.min(y,ground(x-root,z),ground(x+root,z),ground(x,z-root),ground(x,z+root))-.072;
}

export function alderLandscapeSites({track,groundY,datum,landmarks,low=false}){
 const ground=groundY.rendered??groundY,random=rand(90645943),conifers=[],riparian=[],occupied=forestStemIndex();
 const reserve=landmarks?.sawmill;
 const scale=track.length/2088.5565;
 function clearStem(site,s,lat,radius){
  const hit=datum?.near?.(site.x,site.z)??track.project(site.x,site.z);
  const distance=hit.d??Math.abs(hit.lateral);
  if(distance<track.width+3.4+radius*.90)return false;
  if(reserve&&Math.hypot(site.x-reserve.x,site.z-reserve.z)<18.5+radius)return false;
  return !clearings.some(([cs,cd,w,l])=>((s/scale-cs)/(l+radius))**2+((lat-cd)/(w+radius))**2<1);
 }
 function drySite(site){
  return Math.abs(site.z-creek(site.x))>27||site.y>water(site.x)+.9;
 }
 function conform(s,side,band){
  const p=track.sample(s),q=Math.cos(p.yaw),r=Math.sin(p.yaw);
  const lateral=side*mix(band===0?11.5:widths[band],widths[band+1],random());
  return {...location(ground,p.x+lateral*q,p.z-lateral*r),s,lateral};
 }
 for(let cursor=4;cursor<track.length;cursor+=7.8){
  for(const side of [-1,1])for(let band=0;band<widths.length-1;band++){
   const s=(cursor+(random()-.5)*14+track.length)%track.length;
   const named=s/scale,section=districts.findIndex(row=>named<row[1]);
   const [a,b,left,right]=districts[section];
   const site=conform(s,side,band);
   if(site.grade>1.04||site.y>181||!drySite(site))continue;
   const edge=Math.min(named-a,b-named),neighbor=(section+(named-a<b-named?9:1))%districts.length;
   const own=side<0?left:right;
   let community=edge<26&&random()<.53*(1-edge/26)?districts[neighbor][side<0?2:3]:own;
   const broad=patch(site.x*.018+19,site.z*.018-12),fine=patch(site.x*.088,site.z*.088+8);
   // Retention islands in the clearfell and fresh group mortality among
   // otherwise old trees create jagged edges without drawing a noise grid.
   if((community===2||community===4)&&broad>.72&&site.grade>.29)community=1;
   if(community===1&&broad<.20&&fine<.52)community=0;
   const habitat=groundTypes[community];
   const waterDistance=Math.abs(site.z-creek(site.x));
   const bank=waterDistance>9.2&&waterDistance<46&&site.y<water(site.x)+12;
   const extent=band===0?.78:band<6?1.01:band===8?.48:.68;
   const ownCluster=clamp((broad-.27)*1.86+.43*(fine-.43),.04,1.11);
   let density=habitat.density*extent*ownCluster;
   if(bank&&community!==4)density+=.105;
   if((community===2||community===4)&&band>5)density*=.62;
   if(random()>density)continue;
   const young=community===2||random()<(band===0?.29:.14);
   const [lo,hi]=habitat.height,age=random();
   const height=young?mix(3.6,Math.min(12.1,hi),age):mix(lo,hi,age*.90+.10*fine);
   const width=height*mix(young?.62:.71,young?.88:1.10,random())*(site.grade>.65?.87:1);
   const radius=.325*width;
   if(!clearStem(site,s,site.lateral,radius)||!occupied.add(site.x,site.z,Math.max(2.8,height*.238)*habitat.spacing))continue;
   const type=random()<habitat.cedar+(bank?.13:0)?0:young||random()<.54?1:2;
   const yaw=random()*TAU;
   conifers.push({...site,y:foot(ground,site,.037*width+.11),height,width,yaw,type,community,young,
    color:palette[type][Math.floor(random()*palette[type].length)]});
  }
 }

 // Red alder recruits on low banks and freshly exposed moist ground. The
 // Searsia scan is a broadleaf visual proxy, as documented in mesa-flora.
 for(let x=-510;x<520;x+=23+19*random()){
  for(const bank of [-1,1]){
   const center=creek(x),base=location(ground,x,center),level=water(x);
   if(base.y>level+.8||random()<.23)continue;
   let shelf=null;
   for(let off=9;off<=52;off+=4){
    const p=location(ground,x,center+bank*off),height=p.y-level;
    if(height<.22||height>6.4||p.grade>.79)continue;
    const score=p.grade+height*.07;
    if(!shelf||score<shelf.score)shelf={score,off};
   }
   if(!shelf)continue;
   let planted=0;
   const count=3+(random()*4|0);
   for(let j=0;j<24&&planted<count;j++){
    const xx=x+(random()-.5)*31,zz=creek(xx)+bank*(shelf.off+(random()-.5)*13);
    const site=location(ground,xx,zz);
    if(site.y<water(xx)+.24||site.y>water(xx)+6.8||site.grade>.71)continue;
    const hit=track.project(xx,zz),height=mix(4.1,9.6,random()),gap=Math.abs(hit.lateral);
    if(gap>187||!clearStem(site,hit.s,hit.lateral,height*.29)||!occupied.add(xx,zz,3.8+height*.16))continue;
    riparian.push({...site,y:foot(ground,site,.32),species:'river',height,variant:(random()*3)|0,
     yaw:random()*TAU,aspect:mix(.80,1.16,random()),color:[0xc2cdb6,0xd0d2ae,0xc2c9a9,0xc8cbb8][j%4]});
    planted++;
   }
  }
 }
 // Along a recent cut edge, alder can colonize bare, damp spoil before
 // conifers reach the canopy. Retain a clear gap right beside each grove.
 for(const [station,side,lo,hi] of pioneerGlades){
  const center=station*scale,seed=rand(station*7727+7657);
  let core;
  for(let i=0;i<25;i++){
   const q=track.sample(center+(seed()-.5)*37);
   const d=side*mix(lo,hi,seed()),x=q.x+Math.cos(q.yaw)*d,z=q.z-Math.sin(q.yaw)*d;
   const g=location(ground,x,z);
   if(g.grade>.61||g.y<water(x)+.2&&Math.abs(z-creek(x))<9.2)continue;
   const concavity=(ground(x+5,z)+ground(x-5,z)+ground(x,z+5)+ground(x,z-5))*.25-g.y;
   const grade=g.grade*.53,moist=Math.max(0,.75-Math.abs(z-creek(x))*.024);
   const score=concavity*.18+moist-grade+.26*seed();
   if(!core||score>core.score)core={...g,score};
  }
  if(!core)continue;
  const heading=seed()*TAU,ax=Math.cos(heading),az=Math.sin(heading);
  const count=4+(seed()*5|0);
  let planted=0;
  for(let j=0;j<36&&planted<count;j++){
   const a=j*2.399963+seed()*.59,l=j===0?.6:7+9.5*seed(),u=l*Math.cos(a),v=l*Math.sin(a)*.52;
   const x=core.x+ax*u-az*v,z=core.z+az*u+ax*v,g=location(ground,x,z),hit=track.project(x,z);
   if(g.grade>.70||Math.abs(g.y-core.y)>3.1||g.y<water(x)+.21&&Math.abs(z-creek(x))<10)continue;
   const mature=planted===0?1.0:seed();
   const height=mix(2.9,8.8,mature**1.31);
   if(!clearStem(g,hit.s,hit.lateral,height*.30)||!occupied.add(x,z,2.45+height*.17))continue;
   riparian.push({...g,y:foot(ground,g,.32),species:'river',height,variant:(seed()*3)|0,
    yaw:seed()*TAU,aspect:mix(.81,1.18,seed()),color:[0xb6c1a8,0xbfc4a2,0xc2c3a9,0xbac1a7][j%4]});
   planted++;
  }
 }
 // Short broadleaf shrubs at drained cutbanks and beside older forest edges.
 // Start on concave portions of the slope so open crests remain in view.
 if(!low)for(const [station,side,lo,hi] of browseEdges){
  const random=rand(station*3929+619);
  let seat=null;
  for(let i=0;i<28;i++){
   const s=station*scale+(random()-.5)*28,p=track.sample(s),d=side*mix(lo,hi,random());
   const site=location(ground,p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d);
   if(site.grade>.83||site.grade<.14||!drySite(site)||!clearStem(site,s,d,1.8))continue;
   const {x,y,z}=site,basin=(ground(x+6,z)+ground(x-6,z)+ground(x,z+6)+ground(x,z-6))*.25-y;
   const score=basin+.49*random()-.51*site.grade;
   if(!seat||score>seat.score)seat={...site,score};
  }
  if(!seat)continue;
  const a=Math.atan2(seat.dz,seat.dx)+Math.PI*.5,c=Math.cos(a),s=Math.sin(a);
  for(let i=0,planted=0;i<74&&planted<22;i++){
   const u=(random()-.5)*25,v=(random()-.5)*(7+7*random());
   const x=seat.x+c*u-s*v,z=seat.z+s*u+c*v,g=location(ground,x,z),hit=track.project(x,z);
   const height=mix(1.25,3.2,random()**1.6);
   if(g.grade>.92||Math.abs(g.y-seat.y)>5.3||!drySite(g)||
      !clearStem(g,hit.s,hit.lateral,height*.55)||!occupied.add(x,z,1.13+height*.26))continue;
   riparian.push({...g,y:foot(ground,g,.30),species:'river',height,variant:(random()*3)|0,
    yaw:random()*TAU,aspect:mix(1.29,1.64,random()),color:[0xa8ba92,0xbfc4a2,0xb3bfa1,0xa1b28b][i%4]});
   planted++;
  }
 }
 const ridge=[];
 for(const stand of alderRidgeGrove(track,ground,datum,occupied,low)){
  // The inside edge of a retained grove must resolve as overlapping
  // crowns and individual dark stems when seen across a gap in the road.
  if(!low&&stand.distance<185&&stand.ink>.48&&stand.height>11){
   const type=stand.kind===2?0:stand.kind===1?1:2;
   conifers.push({...stand,type,young:stand.height<14,community:1,color:palette[type][(stand.ink*4)|0]});
  }else ridge.push(stand);
 }
 return {conifers,riparian,ridge};
}

const packCache=new WeakMap();
const rainfallCanopy=new WeakMap();
export function alderRainCanopy(parent){return rainfallCanopy.get(parent)??[];}
function alderPack(T,low){
 let caches=packCache.get(T);
 if(!caches){caches=new Map();packCache.set(T,caches);}
 if(caches.has(low))return caches.get(low);
 const bark=new T.MeshStandardMaterial({color:0xb1a492,vertexColors:true,side:T.DoubleSide,roughness:.96,envMapIntensity:.23});
 const leaves=alderNeedles(T);
 const needle=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,forceSinglePass:true,roughness:.99,envMapIntensity:.24,
  map:leaves.preview,alphaTest:.252,alphaToCoverage:!low});
 const far=needle.clone();far.alphaTest=low?.208:.236;far.alphaToCoverage=!low;
 for(const leaf of [needle,far])lightFoliage(T,leaf,{center:.47,spread:2.15,transmission:.19});
 // Native branch generations and the branch-aligned photograph share UVs.
 // That keeps the foliage attached even when an entire stand uses the far LOD.
 const models=variants.map(v=>low?[alderStandConifer(T,v,true)]:[alderStandConifer(T,v),alderStandConifer(T,v,true)]);
 const wood=canLoadCoastal()?coastalTexture(T,'pine-bark.webp',true,true).catch(()=>null):null;
 const photograph=alderForestNeedles(T);
 const ready=Promise.all([photograph,wood]).then(([leaf,trunk])=>{
  if(leaf)for(const mat of [needle,far]){mat.map=leaf;mat.needsUpdate=true;}
  if(trunk){bark.map=trunk;bark.color.setHex(0xe6ddcb);bark.needsUpdate=true;}
  return {models,bark,needle,far};
 });
 caches.set(low,ready);
 return ready;
}

export function installAlderLandscape(T,parent,{track,groundY,datum,landmarks,groundMaterial,low=false}){
 const sites=alderLandscapeSites({track,groundY,datum,landmarks,low}),group=new T.Group();
 const rainStems=[...sites.conifers,...sites.riparian,...sites.ridge];
 rainfallCanopy.set(parent,rainStems);
 group.name='Alder Mill / riparian, retention and regeneration forest';
 parent.add(group);
 const stats={conifers:sites.conifers.length,riparian:sites.riparian.length,ridge:sites.ridge.length,contactStems:0,
  young:sites.conifers.filter(p=>p.young).length,draws:0,visible:0,triangles:0};
 const material=groundMaterial??parent.children.find(o=>o.name.startsWith('Creek valley'))?.material;
 const surface=groundY.rendered??groundY;
 const cover=[];
 for(const site of sites.conifers){
  const {x,z,width,height}=site;
  if((datum?.near?.(x,z)?.d??Math.abs(track.project(x,z).lateral))>155)continue;
  noteCanopy(parent,x,z,'pine',width,height);
  cover.push([x,z,Math.max(1.3,width*.25),height]);
 }
 for(const site of sites.riparian){
  noteCanopy(parent,site.x,site.z,'olive',site.height*.79,site.height);
  cover.push([site.x,site.z,site.height*.29,site.height]);
 }
 for(const site of sites.ridge){
  // Keep the contact field resolved for road-level trunks. The distant
  // grove still informs the lower-resolution rain and sky exposure field.
  if(site.distance<216)cover.push([site.x,site.z,site.width*.34,site.height]);
 }
 if(material)stats.contactStems=stampAlder(T,material,cover,'river and retention',surface);
 const ridge=mountAlderRidge(T,group,sites.ridge,low);
 const dead=alderDeadfallSites(track,surface,datum,landmarks,rainStems);
 const logs=mountAlderDeadfall(T,group,dead,surface,low);
 const floorSites=alderFloorSites(track,surface,datum,landmarks,[...sites.conifers,...sites.riparian],dead,low);
 const floor=mountAlderFloor(T,group,floorSites,low);
 if(material){
  const footprints=[];
  for(const site of dead){
   const dx=Math.cos(site.yaw),dz=-Math.sin(site.yaw),radius=.22+site.diameter*.65;
   for(let distance=-site.length*.44;distance<site.length*.46;distance+=Math.max(.54,radius*.83)){
    footprints.push([site.x+dx*distance,site.z+dz*distance,radius]);
   }
  }
  stampAlder(T,material,footprints,'down wood');
  stampAlder(T,material,floorSites.stone.map(s=>[s.x,s.z,.21+s.scale*.48]),'mossy stone feet');
 }
 const stumps=mountAlderStumps(T,group,alderStumpSites(track,surface,datum,landmarks,sites.conifers),low);
 const yard=mountAlderYard(T,group,track,surface,datum,low);
 const prev=new T.Vector3(Infinity,Infinity,Infinity),orientation=new T.Quaternion();
 const viewProjection=new T.Matrix4(),frustum=new T.Frustum(),bounds=new T.Sphere();
 const temp=new T.Object3D(),color=new T.Color(),tiles=new Map(),sets=[];
 const size=54,key=(x,z)=>x+4096*z;
 const counts=[0,0,0],staged=[];
 let broadleaf=null,lastCamera=null,disposed=false;
 for(const site of sites.conifers){
  const keyX=Math.floor(site.x/size),keyZ=Math.floor(site.z/size),id=key(keyX,keyZ);
  if(!tiles.has(id))tiles.set(id,[]);
  const bend=.029*(patch(site.x*.03,site.z*.03)-.5);
  temp.position.set(site.x,site.y,site.z);
  temp.rotation.set(bend,site.yaw,-bend*.80,'YXZ');
  const oval=site.type===0?1.07:site.type===1?.92:1.02;
  temp.scale.set(site.width*oval,site.height,site.width/oval);
  temp.updateMatrix();
  const leafTone=clamp(.86+.22*patch(site.x*.055+2,site.z*.06)+.050*(site.young?1:0),.85,1.15);
  color.setHex(site.color).multiplyScalar(leafTone);
  tiles.get(id).push({...site,position:new T.Vector3(site.x,site.y+site.height*.50,site.z),
   radius:Math.hypot(site.height*.52,site.width*.36),matrix:temp.matrix.clone(),tint:color.clone(),tier:1,rank:0});
  counts[site.type]++;
 }
 function makeBins({models,bark,needle,far}){
  if(disposed)return;
  const occluders=stems.map(()=>[]);
  for(const rows of tiles.values())for(const row of rows)occluders[row.type].push(row.matrix);
  for(const [type,tiers] of models.entries()){
   if(!counts[type])continue;
   sets[type]=tiers.map(([body,crown],tier)=>{
    const shade=low||tier?far:needle;
    const a=new T.InstancedMesh(body,bark,counts[type]),b=new T.InstancedMesh(crown,shade,counts[type]);
    a.name='Alder timber / '+stems[type]+' '+tier;
    b.name='Alder canopy / '+stems[type]+' '+tier;
    a.instanceMatrix.setUsage(T.DynamicDrawUsage);
    a.instanceColor=new T.InstancedBufferAttribute(new Float32Array(counts[type]*3),3).setUsage(T.DynamicDrawUsage);
    b.instanceMatrix=a.instanceMatrix;
    b.instanceColor=a.instanceColor;
    if(low||tier===1){
     a.userData.skyOccluders=occluders[type];
     b.userData.skyOccluders=occluders[type];
    }
    for(const ob of [a,b]){
     ob.count=0;ob.visible=false;ob.frustumCulled=false;
     // Coarse stands receive the surrounding skylight but don't multiply
     // the camera-local shadow pass. A small near tier casts real shadows.
     ob.receiveShadow=!low&&tier===0;ob.castShadow=!low&&tier===0;
     group.add(ob);
    }
    return {bark:a,crown:b,slots:[],size:0,triangles:(body.index.count+crown.index.count)/3};
   });
  }
 }
 const trees=alderPack(T,low).then(makeBins);
 const banks=canLoadCoastal()&&sites.riparian.length?mountPlantBatches(T,group,sites.riparian,{
  file:'geometry-river.json',ranges:{river:low?153:196},tiers:{river:39},low,
  label:'Alder Creek / mixed young riparian broadleaf'
 }).then(result=>{
  if(disposed){group.remove(result.group);return;}
  broadleaf=result;
 }).catch(error=>console.warn('Alder riparian crowns unavailable',error)):Promise.resolve();
 const ready=Promise.all([trees,banks,alderLitter(T).ready,ridge.ready,stumps.ready,yard.ready,logs.ready,floor.ready]).then(()=>{
  prev.set(Infinity,Infinity,Infinity);
  if(lastCamera)update(lastCamera);
  return stats;
 });
 function update(camera){
  if(!camera?.position||disposed)return;
  lastCamera=camera;
  const p=camera.position;
  ridge.update(camera);
  stumps.update(camera);
  yard.update(camera);
  logs.update(camera);
  floor.update(camera);
  broadleaf?.update(camera);
  if(prev.distanceToSquared(p)<4.8&&(!camera.quaternion||1-Math.abs(orientation.dot(camera.quaternion))<.0018))return;
  prev.copy(p);
  if(camera.quaternion)orientation.copy(camera.quaternion);
  if(camera.isCamera){
   camera.updateMatrixWorld();
   frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  const range=low?375:535,limit=low?250:428;
  const minX=Math.floor((p.x-range)/size),maxX=Math.floor((p.x+range)/size);
  const minZ=Math.floor((p.z-range)/size),maxZ=Math.floor((p.z+range)/size);
  staged.length=0;
  for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++)for(const row of tiles.get(key(x,z))??[]){
   if(!sets[row.type])continue;
   const d2=p.distanceToSquared(row.position);
   const visibleRange=row.young?range*.65:range;
   // The canopy behind the lens is visible in the roof and rear quarter.
   // Keep a small all-azimuth ring for the high-quality vehicle probe.
   const inProbe=!low&&d2<44*44;
   if(d2>visibleRange**2||!inProbe&&camera.isCamera&&!frustum.intersectsSphere(bounds.set(row.position,row.radius)))continue;
   const near=clamp(row.height*1.3+24,36,60)+(row.tier===0?3:-2);
   row.tier=low||d2<near*near?0:1;
   row.rank=d2/(.65+clamp(row.height/22,.30,1.65));
   staged.push(row);
  }
  if(staged.length>limit)staged.sort((a,b)=>a.rank-b.rank);
  const total=Math.min(staged.length,limit);
  for(const tiers of sets)for(const b of tiers??[])b.size=0;
  for(let i=0;i<total;i++){
   const row=staged[i],b=sets[row.type][row.tier],index=b.size++;
   if(b.slots[index]===row)continue;
   b.slots[index]=row;
   b.bark.setMatrixAt(index,row.matrix);
   b.bark.setColorAt(index,row.tint);
   b.changed=true;
  }
  stats.visible=total;stats.draws=0;stats.triangles=0;
  for(const tiers of sets)for(const b of tiers??[]){
   b.crown.count=b.bark.count=b.size;b.crown.visible=b.bark.visible=b.size>0;
   if(b.changed){
    b.changed=false;b.bark.instanceMatrix.needsUpdate=true;b.bark.instanceColor.needsUpdate=true;
   }
   if(b.size){stats.draws+=2;stats.triangles+=b.triangles*b.size;}
  }
 }
 function dispose(){
  disposed=true;
  ridge.dispose();
  stumps.dispose();
  yard.dispose();
  logs.dispose();
  floor.dispose();
  if(rainfallCanopy.get(parent)===rainStems)rainfallCanopy.delete(parent);
  for(const tiers of sets)for(const b of tiers??[]){b.bark.dispose();b.crown.dispose();}
  parent.remove(group);
 }
 return {ready,update,dispose,stats};
}
