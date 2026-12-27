import {registerTrunks} from '../../src/world/solid-trunks.mjs';
// Alder Mill uses the original Creek valley terrain and track. Forest
// structure references https://research.fs.usda.gov/silvics/red-alder and
// https://www.dnr.wa.gov/publications/lm_hcp_ch4d.pdf. Timber districts are fictional.
// Original fir and cedar bough geometry uses the CC0 needle and bark photographs
// by Rico Cilliers and Rob Tuytel. See woodland-v98/CREDITS.md and SOURCES.md.
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';
import {forestStemIndex} from './forest-habitat.mjs';
import {alderFirLaterals,alderForestNeedles,alderNeedles,alderStandConifer} from './alder-conifers.mjs';
import {alderLitter,stampAlder} from './alder-ground.mjs';
import {mountPlantBatches} from './mesa-flora/index.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';
import {standTransitions} from '../../src/world/stand-transition.mjs';
import {bakeBranchSky} from './woodland-v98/branch-sky.mjs';
import {lightAlderNeedles,shapeAlderCrown} from './woodland-v98/alder-needle-light.mjs';
import {noteCanopy} from '../../src/render/ground-cover.mjs';
import {alderCreek as creek,alderWater as water,alderRidgeGrove,mountAlderRidge} from './alder-ridge.mjs';
import {alderStumpSites,mountAlderStumps} from './alder-cutover.mjs';
import {mountAlderYard} from './alder-yard.mjs';
import {alderDeadfallSites,mountAlderDeadfall} from './alder-deadfall.mjs';
import {alderFloorSites,mountAlderFloor} from './alder-floor.mjs';
import {alderSkirtSites,alderSedgeSites,alderSuccession} from './woodland-v98/forest-skirts.mjs';
import {mountAlderWindfall} from './alder-windfall.mjs';
import {planSouthWindthrow,mountSouthWindthrow} from './alder-south-windthrow.mjs';
import {alderTimberClearings,mountAlderTimber} from './alder-timber.mjs';
import {planAlderUnderstory,mountAlderUnderstory} from './woodland-v98/alder-understory.mjs';
import {alderPines,alderTrees,loadAlderPines} from './woodland-v98/alder-pines.mjs';
import {loadCanopy,stageStand} from './woodland-v98/stand-canopy.mjs';
import {alderVineMaple} from './woodland-v98/vine-maple.mjs';
import {eastForkNames,hemlockNames,loadAlderHemlocks,loadRedAlders} from './woodland-v98/alder-hemlocks.mjs';
import {mountAlderDuffBanks} from './woodland-v98/alder-duff-banks.mjs';
import {plantCutbankToe,plantCutbankRegrowth,plantAlderSouthToe,mountAlderToeShale} from './alder-cutbank.mjs';
import {organiseAlderReaches,mountAlderFloodplain} from './alder-reaches.mjs';
import {growAlderWatershed} from './alder-watershed.mjs';
import {growAlderSouthReach,plantAlderSouthReachFloor} from './alder-south-reach.mjs';
import {growAlderNorthFork,plantAlderNorthForkFloor} from './alder-north-fork.mjs';
import {alderOutwashDecks,growAlderOutwash,plantAlderOutwash} from './alder-outwash-basin.mjs';
import {alderEastForkDeadfall,growAlderEastFork,plantAlderEastFork} from './alder-east-fork.mjs';
import {growAlderClassicRegrowth,plantAlderClassicRegrowth} from './alder-classic-regrowth.mjs';
import {growAlderCedarCreek,plantAlderCedarCreek} from './alder-cedar-creek.mjs';
import {growAlderOverlook,growAlderDivide,plantAlderOverlook} from './alder-overlook.mjs';
import {growAlderInterior,plantAlderInterior} from './alder-interior.mjs';
import {mountAlderEscarpment} from './woodland-v98/alder-escarpment.mjs';
import {alderLandingIsClear,alderOnLandingSpur,mountAlderWorkingLanding} from './alder-working-landing.mjs';

const stems=['redcedar','young Douglas-fir','mature Douglas-fir'];
const species=[...stems,...alderTrees,'vine maple',...hemlockNames,'creek maple',...eastForkNames,'wet hemlock','open alder'];
const broadleafIndex=stems.length+alderPines.length;
const mapleIndex=broadleafIndex+2,hemlockIndex=mapleIndex+1,creekMapleIndex=hemlockIndex+hemlockNames.length;
const eastForkIndex=creekMapleIndex+1;
const wetIndex=eastForkIndex+eastForkNames.length,openIndex=wetIndex+1;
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
const divideDistricts=[
 [0,440,0,3],[440,1040,1,3],[1040,1750,1,1],
 [1750,2210,1,2],[2210,2610,3,4],[2610,3020,2,4],
 [3020,3540,0,3],[3540,3950,4,3],[3950,4290,1,3],
 [4290,4490,0,1],[4490,5200,1,1],[5200,5750,2,4],
 [5750,6320,3,1],[6320,6930,4,3],[6930,7230,2,1],[7230,Infinity,3,0]
];
const palette=[
 [0xd2d9bf,0xbfcfb5,0xd1d6b4,0xb8c4a6],
 [0xd4dbc4,0xc0ccaf,0xcbd8c0,0xb4c4ab],
 [0xd2d7bc,0xc5d0b4,0xbdc8ad,0xc9d5b3]
];
const widths=[0,20,36,60,89,125,169,227,312,382];
const clearings=[[108,-34.8,13,17],[120,-20.8,9,15],[124,-32.5,8,7],[142,-45,9,9],
 [510,42,9,10],[1224,-22.5,7,15]];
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
const dividePioneers=[
 [667,1,18,39],[988,-1,17,37],[1190,1,21,47],[1460,-1,17,35],
 [1610,1,18,44],[1997,1,21,37],[2250,-1,18,52],[2570,1,19,45],
 [2860,1,21,44],[3080,-1,19,33],[3370,1,20,41],[3660,-1,18,42],
 [3977,1,18,32],[4210,-1,16,36],[4470,1,17,32],[4720,-1,15,38],
 [5030,1,16,37],[5350,-1,20,39],[6020,1,17,36],[6550,-1,22,44]
];
const divideBrowse=[
 [803,-1,21,51],[1180,1,20,44],[1445,-1,18,37],[1520,1,18,39],
 [1710,-1,23,57],[1999,1,22,56],[2380,-1,22,51],[2630,1,24,49],
 [3075,1,21,45],[3340,-1,21,49],[3730,1,18,34],[3990,-1,19,46],
 [4215,1,18,41],[4465,-1,19,38],[4920,1,18,45],[5680,-1,21,56],
 [5970,1,21,44],[6320,-1,24,48],[6850,-1,18,34],[7060,1,18,40]
];
const shoulderGroves=[
 [1230,1720,-1,29],[1275,1650,1,25],[3890,4290,-1,24],
 [3965,4320,1,26],[4660,5030,1,27],[5950,6190,-1,42]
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

function seatOnAlderTerrain(site,ground,original,grade=false){
 const {x,z}=site,dy=ground(x,z)-original(x,z);
 if(Math.abs(dy)<.0001)return;
 site.y+=dy;
 if(grade){
  site.dx=(ground(x+.55,z)-ground(x-.55,z))/1.1;
  site.dz=(ground(x,z+.55)-ground(x,z-.55))/1.1;
 }
}

function dressRootHollows(track,ground,datum,stems,floor,low){
 const twigs=[];
 if(track.layout!=='grand')return twigs;
 // The old redcedar above the bend and the young fir by the lower swale.
 // Pick their existing stems so the litter stays attached through both LODs.
 for(const [x,z,large] of [[489.68,-735.08,true],[534.83,-731.33,false]]){
  const stem=stems.find(s=>Math.hypot(s.x-x,s.z-z)<.8);
  if(!stem)continue;
  const r=large?1.55:.69,base=location(ground,stem.x,stem.z);
  if(base.grade<.01)continue;
  const nx=-base.dx/base.grade,nz=-base.dz/base.grade;
  const at=(down,side)=>location(ground,stem.x+r*(down*nx-side*nz),stem.z+r*(down*nz+side*nx));
  const safe=p=>(datum?.near?.(p.x,p.z)?.d??Math.abs(track.project(p.x,p.z).lateral))>track.width+5;
  const patches=[
   [1.20,-.85,.72,'fern'],[.95,.82,.49,'stone'],[1.66,.51,.57,'fern'],
   [1.48,-1.28,.39,'stone'],[2.68,-.38,.48,'fern'],[.31,1.89,.68,'fern']
  ];
  for(const [i,[down,side,scale,kind]] of patches.entries()){
   if(low&&i>=3)break;
   const p=at(down,side),near=floor[kind];
   if(!safe(p)||p.grade>.97||near.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.43))continue;
   near.push({...p,y:p.y-.11*scale,scale,yaw:stem.yaw+.94*i,type:i%3,
    shade:.77,tint:kind==='fern'?0x859973:0x7d8a60});
  }
  const p=at(1.87,.14),scale=large?.51:.38,length=3.05*scale;
  if(!safe(p)||p.grade>.99)continue;
  // Use the existing weathered wood scan along the contour. The deadfall
  // batch samples the underside against the same ground before seating it.
  twigs.push({...p,y:p.y-.015,scale,length,diameter:.278*scale,yaw:Math.atan2(-nx,-nz),
   pitch:0,type:0,color:.88});
 }
 return twigs;
}

function pineType(track,site){
 // Group the competing trees by moisture and exposure, retaining the
 // original scanned seedling forms and scattered emergent open pines.
 if(site.height>5.2&&site.moistStand&&site.release>.26&&site.seedling!==0)return wetIndex;
 if(site.dominant&&site.release<.79)return site.type===0?0:2;
 if(site.height>=6&&site.height<16&&site.release<.47)return site.type===0?0:1;
 if(site.seedling!==undefined)return stems.length+site.seedling;
 if(site.eastFork!==undefined)return eastForkIndex+site.eastFork;
 if(site.interiorHemlock!==undefined)return hemlockIndex+site.interiorHemlock;
 if(site.northForkForm!==undefined)return site.northForkForm;
 const position=site.s===undefined||site.lateral===undefined?track.project(site.x,site.z):site;
 const station=position.s;
 if(track.layout==='grand'&&((station>5030&&station<5290)||(station>5560&&station<5700)))return site.type;
 const local=patch(site.x*.027+31.5,site.z*.031-18.3);
 const pocket=patch(site.x*.072-11.2,site.z*.065+15.6);
 const recruits=site.young||site.community===2;
 const exposed=site.community===2||site.community===4;
 const seed=.61*local+.39*pocket;
 if(seed<(recruits?.37:exposed?.41:.59))return site.type;
 if(site.height<6.2)return stems.length;
 if(site.height<16.6)return stems.length+(pocket<.47?1:2);
 // The bend and the bridge are mixed, closed stands. Keep the existing
 // broad fir skirts on the immediate bank between the taller open pines.
 if(track.layout==='grand'&&Math.abs(position.lateral)<44){
  if(station>2360&&station<2500&&seed<.73)return site.type;
  if(station>4170&&station<4341&&seed<.76)return site.type;
 }
 return stems.length+3;
}

export function alderLandscapeSites({track,groundY,datum,landmarks,low=false}){
 const ground=groundY.rendered??groundY,random=rand(90645943),conifers=[],riparian=[],occupied=forestStemIndex();
 const reserve=landmarks?.sawmill;
 const grand=track.layout==='grand';
 const scale=grand?1:track.length/2088.5565;
 const units=grand?divideDistricts:districts;
 const ancillaryClearings=grand?clearings.slice(0,4):clearings;
 const workingDecks=alderTimberClearings(track);
 const bridge=grand?track.sample(4384):null;
 function clearStem(site,s,lat,radius){
  const hit=datum?.near?.(site.x,site.z)??track.project(site.x,site.z);
  const distance=hit.d??Math.abs(hit.lateral);
  if(distance<track.width+3.4+radius*.90)return false;
  if(reserve&&Math.hypot(site.x-reserve.x,site.z-reserve.z)<18.5+radius)return false;
  if(bridge){
   const dx=site.x-bridge.x,dz=site.z-bridge.z,sn=Math.sin(bridge.yaw),cs=Math.cos(bridge.yaw);
   if(((dx*sn+dz*cs)/(32+radius))**2+((dx*cs-dz*sn)/(75+radius))**2<1)return false;
  }
  return !ancillaryClearings.some(([cs,cd,w,l])=>((s/scale-cs)/(l+radius))**2+((lat-cd)/(w+radius))**2<1)&&
   !workingDecks.some(([cs,cd,w,l])=>((s-cs)/(l+radius))**2+((lat-cd)/(w+radius))**2<1);
 }
 function drySite(site){
  return Math.abs(site.z-creek(site.x))>27||site.y>water(site.x)+.9;
 }
 function conform(s,side,band){
  const p=track.sample(s),q=Math.cos(p.yaw),r=Math.sin(p.yaw);
  const lateral=side*mix(band===0?11.5:widths[band],grand&&band===0?26:widths[band+1],random());
  return {...location(ground,p.x+lateral*q,p.z-lateral*r),s,lateral};
 }
 for(let cursor=4;cursor<track.length;cursor+=7.8){
  for(const side of [-1,1])for(let band=0;band<widths.length-1;band++){
   const s=(cursor+(random()-.5)*14+track.length)%track.length;
   const named=s/scale,section=units.findIndex(row=>named<row[1]);
   const [a,b,left,right]=units[section];
   const site=conform(s,side,band);
   if(site.grade>1.04||site.y>181||!drySite(site))continue;
   const edge=Math.min(named-a,b-named),neighbor=(section+(named-a<b-named?units.length-1:1))%units.length;
   const own=side<0?left:right;
   let community=edge<26&&random()<.53*(1-edge/26)?units[neighbor][side<0?2:3]:own;
   const broad=patch(site.x*.018+19,site.z*.018-12),fine=patch(site.x*.088,site.z*.088+8);
   // Retention islands in the clearfell and fresh group mortality among
   // otherwise old trees create jagged edges without drawing a noise grid.
   if((community===2||community===4)&&broad>.72&&site.grade>.29)community=1;
   if(community===1&&broad<.20&&fine<.52)community=0;
   const habitat=groundTypes[community];
   const waterDistance=Math.abs(site.z-creek(site.x));
   const bank=waterDistance>9.2&&waterDistance<46&&site.y<water(site.x)+12;
   const extent=band===0?.78:band<6?1.01:band===8?.48:.68;
   const closedGrand=grand&&community===1;
   const ownCluster=clamp((broad-.27)*1.86+.43*(fine-.43)+(closedGrand?.26:0),.04,1.11);
   let density=habitat.density*extent*ownCluster;
   if(bank&&community!==4)density+=.105;
   if((community===2||community===4)&&band>5)density*=.62;
   if(closedGrand&&band<4)density*=band===0?1.68:1.32;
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
 if(grand)for(const [start,end,side,spacing] of shoulderGroves){
  const seed=rand(start*7107+13);
  for(let station=start;station<end;station+=spacing*(.83+seed()*.38)){
   const p=track.sample(station),c=Math.cos(p.yaw),s=Math.sin(p.yaw);
   const seat=side*mix(15,35,seed());
   for(let j=0;j<5;j++){
    const d=seat+mix(-5.2,7.2,seed()),along=mix(-7.5,7.5,seed());
    const x=p.x+c*d+s*along,z=p.z-s*d+c*along,site=location(ground,x,z);
    if(site.grade>.88||!drySite(site))continue;
    const height=mix(5.2,13.9,seed()**.75),width=height*mix(.60,.87,seed());
    if(!clearStem(site,station+along,d,width*.30)||!occupied.add(x,z,Math.max(3.0,height*.36)))continue;
    const type=site.grade<.45&&seed()>.69?0:1;
    conifers.push({...site,s:station+along,lateral:d,y:foot(ground,site,.21),
     height,width,yaw:seed()*TAU,type,community:2,young:true,
     color:palette[type][Math.floor(seed()*palette[type].length)]});
   }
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
 for(const [station,side,lo,hi] of grand?dividePioneers:pioneerGlades){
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
 if(!low)for(const [station,side,lo,hi] of grand?divideBrowse:browseEdges){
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
function alderPack(T,low,withMaple,withHemlock,withCreekMaple,withEastFork){
 let caches=packCache.get(T);
 if(!caches){caches=new Map();packCache.set(T,caches);}
 const key=(low?1:0)+(withMaple?2:0)+(withHemlock?4:0)+(withCreekMaple?8:0)+(withEastFork?16:0);
 if(caches.has(key))return caches.get(key);
 const bark=new T.MeshStandardMaterial({color:0xb1a492,vertexColors:true,side:T.DoubleSide,roughness:.96,envMapIntensity:.23});
 const leaves=alderNeedles(T);
 const needle=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,forceSinglePass:true,roughness:.99,envMapIntensity:.40,
  map:leaves.preview,alphaTest:.252,alphaToCoverage:!low});
 const far=needle.clone();far.alphaTest=low?.208:.236;
 const pineNeedle=needle.clone();pineNeedle.envMapIntensity=.46;pineNeedle.alphaTest=low?.235:.259;
 const broadleaf=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,forceSinglePass:true,
  roughness:.87,envMapIntensity:.44,alphaTest:.32,alphaToCoverage:!low});
 const smoothBark=new T.MeshStandardMaterial({color:0x838171,vertexColors:true,side:T.DoubleSide,
  roughness:.89,envMapIntensity:.25});
 const mapleLeaf=broadleaf.clone();
 lightFoliage(T,broadleaf,{center:.47,spread:1.82,transmission:.22});
 lightFoliage(T,mapleLeaf,{center:.48,spread:1.44,transmission:.20});
 lightAlderNeedles(broadleaf,!low);
 lightAlderNeedles(mapleLeaf,!low);
 lightFoliage(T,pineNeedle,{center:.47,spread:1.93,transmission:.38});
 lightAlderNeedles(pineNeedle,!low);
 for(const leaf of [needle,far]){
  leaf.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #ifdef USE_MAP
     if(vMapUv.y<0.) {
      vec4 needles=texture2D(map,vec2(vMapUv.x,-vMapUv.y));
      diffuseColor.rgb*=mix(vec3(.078,.115,.052),needles.rgb,.82);
      diffuseColor.a*=smoothstep(.08,.57,needles.a);
     } else {
      diffuseColor*=texture2D(map,vMapUv);
     }
    #endif
   `);
  };
  lightFoliage(T,leaf,{center:.47,spread:2.15,transmission:.41});
  lightAlderNeedles(leaf,!low);
 }
 // Native branch generations and the branch-aligned photograph share UVs.
 // That keeps the foliage attached even when an entire stand uses the far LOD.
 const overstorey=loadCanopy(T,low);
 const fallback=()=>variants.map(v=>low?[alderStandConifer(T,v,true)]:[alderStandConifer(T,v),alderStandConifer(T,v,true)]);
 const wood=canLoadCoastal()?coastalTexture(T,'pine-bark.webp',true,true).catch(()=>null):null;
 const barkRelief=!low&&canLoadCoastal()?coastalTexture(T,'pine-bark-height.webp',false,true).catch(()=>null):null;
 const alder=canLoadCoastal()?coastalTexture(T,'regions/akina-broadleaf.webp').catch(()=>null):null;
 // On the compact geometry each conifer spray spans a much longer branch.
 // Keep its cutout at full size to avoid opaque triangular fans. Low skips
 // the normal, hardwood branch and bark scans and uses the small leaf map.
 const laterals=alderFirLaterals(T);
 const scans=!low&&canLoadCoastal()?Promise.all([
  laterals,
  coastalTexture(T,'woodland-v98/fir-sprays-normal.webp',false).catch(()=>null),
  coastalTexture(T,'woodland-v98/alder-boughs.webp').catch(()=>null),
  coastalTexture(T,'port-industrial/street-tree-bark.webp',true,true).catch(()=>null)
 ]):Promise.all([laterals]);
 const photograph=laterals.then(spray=>spray??alderForestNeedles(T));
 const maple=withMaple?alderVineMaple(T,low):null,hemlock=withHemlock?loadAlderHemlocks(T,low):null;
 const creekMaple=withCreekMaple?alderVineMaple(T,low,true):null;
 const eastFork=withEastFork?loadAlderHemlocks(T,low,true):null;
 const ready=Promise.all([photograph,wood,barkRelief,loadAlderPines(T,low),alder,leaves.photo,maple,hemlock,creekMaple,eastFork,scans,loadRedAlders(T,low),overstorey]).then(
  ([leaf,trunk,relief,pines,leafAtlas,pineAtlas,mapleModels,hemlocks,creekMaples,eastModels,[spray,normal,boughs,alderBark],forks,stock])=>{
  if(leaf)for(const mat of [needle,far]){mat.map=leaf;mat.needsUpdate=true;}
  if(trunk){
   bark.map=trunk;
   bark.color.setHex(0xe6ddcb);
   if(relief){bark.bumpMap=relief;bark.bumpScale=.032;}
   bark.needsUpdate=true;
  }
  if(leafAtlas||boughs)for(const mat of [broadleaf,mapleLeaf]){
   mat.map=boughs??leafAtlas;
   if(boughs)mat.alphaTest=.442;
   mat.needsUpdate=true;
  }
  if(alderBark){
   // The branch atlas occupies the left half of Tree Small 02. The right
   // half is a separate trunk projection, with an incompatible UV seam.
   alderBark.repeat.set(.47,2.4);
   alderBark.offset.set(.012,.029);
   smoothBark.color.setRGB(1.07,1.07,1.03);
   smoothBark.map=alderBark;
   smoothBark.bumpMap=alderBark;
   smoothBark.bumpScale=.017;
   smoothBark.needsUpdate=true;
  }
  if(pineAtlas){pineNeedle.map=pineAtlas;pineNeedle.needsUpdate=true;}
  if(spray)for(const mat of [needle,far,pineNeedle]){
   mat.map=spray;
   mat.color.setRGB(.80,.68,.91);
   mat.alphaTest=low?.363:mat===far?.403:.434;
   if(normal&&mat!==far){
    mat.normalMap=normal;
    mat.normalScale.set(.76,.76);
   }
   mat.needsUpdate=true;
  }
  for(const mat of [bark,needle,far,pineNeedle])shapeAlderCrown(T,mat);
  const models=stock?.slice(0,3)??fallback();
  const trees=pines??[models[1],models[1],models[2],models[0]];
  const all=[...models,...trees];
  // All three distances share the trunk and primary forks. Retain the
  // open alder from the mixed pine pack if a dedicated mesh is missing.
  if(pines&&forks)for(const [i,tiers] of forks.entries()){
   all[broadleafIndex+i]=tiers;
  }
  if(mapleModels&&pines)all[mapleIndex]=mapleModels;
  if(withHemlock){
   all[hemlockIndex]=hemlocks?.[0]??pines?.[2]??models[1];
   all[hemlockIndex+1]=hemlocks?.[1]??pines?.[0]??models[0];
  }
  if(creekMaples&&pines)all[creekMapleIndex]=creekMaples;
  if(withEastFork){
   all[eastForkIndex]=eastModels?.[0]??hemlocks?.[1]??pines?.[2]??models[1];
   all[eastForkIndex+1]=eastModels?.[1]??pines?.[0]??models[0];
  }
  all[wetIndex]=stock?.[3]??hemlocks?.[1]??models[0];
  all[openIndex]=stock?.[4]??all[broadleafIndex];
  return {models:all,bark,needle,far,broadleaf,smoothBark,pineNeedle,mapleLeaf,leafAtlas,
   hasCreekMaple:!!(pines&&broadleaf.map&&creekMaples),
   hasMaple:!!(pines&&broadleaf.map&&mapleModels),
   hasAlder:!!(pines&&broadleaf.map),hasPines:!!(pines&&pineNeedle.map!==leaves.preview)};
 });
 caches.set(key,ready);
 return ready;
}

export function installAlderLandscape(T,parent,{track,groundY,datum,landmarks,groundMaterial,low=false}){
 const surface=groundY.rendered??groundY,previous=groundY.beforeSouthCut;
 const sites=alderLandscapeSites({track,groundY:previous??surface,datum,landmarks,low}),group=new T.Group();
 if(track.layout==='classic')growAlderClassicRegrowth(track,sites,surface,low);
 if(previous){
  for(const rows of Object.values(sites))for(const site of rows)seatOnAlderTerrain(site,surface,previous);
  organiseAlderReaches(track,sites,surface,low);
  growAlderWatershed(track,sites,surface,datum,low);
  growAlderSouthReach(track,sites,surface,low);
  growAlderNorthFork(track,sites,surface,low);
  growAlderInterior(track,sites,surface,low);
  growAlderOverlook(track,sites,surface,low);
  growAlderDivide(track,sites,surface,low);
  growAlderOutwash(track,sites,surface,low);
  growAlderCedarCreek(track,sites,surface,low);
  growAlderEastFork(track,sites,surface,low);
 }
 const rainStems=[...sites.conifers,...sites.riparian,...sites.ridge];
 const slopeFloor={fern:[],stone:[],grass:[]};
 let south=null;
 if(previous){
  const established=rainStems.length;
  plantCutbankRegrowth(track,surface,datum,rainStems,low);
  south=planSouthWindthrow(track,surface,datum,rainStems,slopeFloor,low);
  rainStems.push(...south.conifers);
  sites.conifers.push(...rainStems.slice(established));
 }
 const succession=alderSuccession(track,surface,datum,landmarks,rainStems,low);
 for(const [kind,rows] of Object.entries(succession)){
  sites[kind].push(...rows);
  rainStems.push(...rows);
 }
 stageStand(track,sites,surface,patch);
 rainfallCanopy.set(parent,rainStems);
 group.name='Alder Mill / riparian, retention and regeneration forest';
 parent.add(group);
 const stats={conifers:sites.conifers.length,riparian:sites.riparian.length,ridge:sites.ridge.length,contactStems:0,
  young:sites.conifers.filter(p=>p.young).length,draws:0,visible:0,triangles:0};
 const material=groundMaterial??parent.children.find(o=>o.name.startsWith('Creek valley'))?.material;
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
  // Distant closed stands still darken the soil between their stems.
  // Skip the directional bake there. The tree and its ground contact
  // remain colocated through the same world-space footprint field.
  if(site.distance<216)cover.push([site.x,site.z,site.width*.34,site.height]);
  else if(site.divideForest)cover.push([site.x,site.z,Math.max(5.2,site.width*.58)]);
  else if(site.old)cover.push([site.x,site.z,Math.max(3.4,site.width*.37)]);
 }
 const ridge=mountAlderRidge(T,group,sites.ridge,low);
 const dead=alderDeadfallSites(track,surface,datum,landmarks,rainStems);
 if(south)dead.push(...south.boles);
 if(previous&&track.layout==='grand'){
  const boles=alderEastForkDeadfall(track,surface,rainStems,low);
  dead.push(...boles.filter(p=>!dead.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<4.2)));
 }
 const floorSites=alderFloorSites(track,previous??surface,datum,landmarks,[...sites.conifers,...sites.riparian],dead,low);
 if(previous){
  for(const rows of Object.values(floorSites))for(const row of rows)seatOnAlderTerrain(row,surface,previous,true);
  plantCutbankToe(floorSites,surface,datum,low);
  plantAlderSouthReachFloor(track,surface,floorSites,low);
  plantAlderNorthForkFloor(track,surface,floorSites,low);
  for(const [kind,rows]of Object.entries(slopeFloor)){
   const layer=floorSites[kind],clearance=kind==='stone'?.87:.54;
   for(const row of rows){
    if(!layer.some(p=>Math.hypot(row.x-p.x,row.z-p.z)<clearance))layer.push(row);
   }
  }
 }
 const understorySites=planAlderUnderstory(track,surface,datum,landmarks,rainStems,floorSites,low);
 if(previous){
  plantAlderInterior(track,surface,floorSites,understorySites.shrubs,low);
  plantAlderOverlook(track,surface,floorSites,understorySites.shrubs,low);
 }
 floorSites.fern.push(...understorySites.fern);
 floorSites.grass.push(...understorySites.grass);
 if(previous){
  plantAlderOutwash(track,surface,floorSites,understorySites.shrubs,low);
  plantAlderCedarCreek(track,surface,floorSites,understorySites.shrubs,low);
  if(track.layout==='grand')plantAlderEastFork(track,surface,floorSites,understorySites.shrubs,low);
 }
 if(track.layout==='classic')plantAlderClassicRegrowth(track,surface,floorSites,understorySites.shrubs,low);
 const rootTwigs=dressRootHollows(track,surface,datum,rainStems,floorSites,low);
 plantAlderSouthToe(track,surface,datum,rainStems,floorSites,low,rootTwigs);
 if(south)understorySites.shrubs.push(...south.shrubs);
 let deadwood=[...dead,...rootTwigs];
 if(track.layout==='grand'){
  const keep=p=>!alderLandingIsClear(p.x,p.z,true)&&!alderOnLandingSpur(p.x,p.z,.30);
  for(const key of Object.keys(floorSites))floorSites[key]=floorSites[key].filter(keep);
  understorySites.shrubs=understorySites.shrubs.filter(keep);
  deadwood=deadwood.filter(keep);
 }
 const logs=mountAlderDeadfall(T,group,deadwood,surface,low,track);
 const understory=mountAlderUnderstory(T,group,understorySites.shrubs,low);
 const pack=alderPack(T,low,sites.riparian.some(p=>p.vineMaple),sites.conifers.some(p=>p.interiorHemlock!==undefined),
  sites.riparian.some(p=>p.cedarCreek&&p.vineMaple),sites.conifers.some(p=>p.eastFork!==undefined));
 const skirts=alderSkirtSites(track,surface,datum,landmarks,rainStems,low);
 for(const rows of Object.values(skirts))for(const plant of rows){
  if(plant.scale>.87)noteCanopy(parent,plant.x,plant.z,'scrub',plant.scale*1.65,plant.scale);
 }
 if(!low)skirts.sedge=alderSedgeSites(track,surface,datum,landmarks);
 const floor=mountAlderFloor(T,group,{...floorSites,...skirts},low,pack.then(p=>p.leafAtlas));
 const litter=alderLitter(T),duffBanks=mountAlderDuffBanks(T,group,track,surface,litter,low);
 const windfalls=mountAlderWindfall(T,group,track,surface,datum,[...rainStems,...dead],low);
 const windthrow=south?mountSouthWindthrow(T,group,south.uproots,surface,low):null;
 const stumps=mountAlderStumps(T,group,alderStumpSites(track,surface,datum,landmarks,sites.conifers),low);
 const yard=mountAlderYard(T,group,track,surface,datum,low);
 const escarpment=mountAlderEscarpment(T,group,track,surface,yard,low);
 const floodplain=mountAlderFloodplain(T,group,track,surface,low,yard.rockFinish);
 const shale=mountAlderToeShale(T,group,track,surface,yard,low);
 const landing=mountAlderWorkingLanding(T,group,track,surface,yard.rockFinish,low);
 const outwashDecks=previous?alderOutwashDecks(track,surface):[];
 const timber=mountAlderTimber(T,group,track,surface,datum,low,[...landing.decks,...outwashDecks]);
 if(material){
  const footprints=[];
  for(const site of deadwood){
   const dx=Math.cos(site.yaw),dz=-Math.sin(site.yaw),radius=.22+site.diameter*.65;
   for(let distance=-site.length*.44;distance<site.length*.46;distance+=Math.max(.54,radius*.83)){
    footprints.push([site.x+dx*distance,site.z+dz*distance,radius]);
   }
  }
  const deckFeet=timber.sites.flatMap(({x,z,yaw,width,length})=>
   [-.24,.24].map(a=>[x+Math.sin(yaw)*a*length,z+Math.cos(yaw)*a*length,width*.49]));
  const erratics=floorSites.stone.map(s=>[s.x,s.z,.21+s.scale*.48]);
  const rootFeet=windfalls.sites.map(s=>[s.x,s.z,s.radius]);
  const sun=parent.children.find(light=>light.isDirectionalLight);
  stampAlder(T,material,[...footprints,...deckFeet,...landing.footprints,...erratics,...rootFeet,...(south?.footprints??[]),...cover],'Alder forest and landings',surface,sun);
  stats.contactStems=cover.length;
 }
 const prev=new T.Vector3(Infinity,Infinity,Infinity),orientation=new T.Quaternion();
 const viewProjection=new T.Matrix4(),frustum=new T.Frustum(),bounds=new T.Sphere();
 const temp=new T.Object3D(),color=new T.Color(),tiles=new Map(),sets=[];
 const size=54,key=(x,z)=>x+4096*z;
 const counts=species.map(()=>0),staged=[],limit=low?250:428;
 const stands=standTransitions(T);
 let broadleaf=null,lastCamera=null,disposed=false;
 function gather(site,type){
  const keyX=Math.floor(site.x/size),keyZ=Math.floor(site.z/size),id=key(keyX,keyZ);
  if(!tiles.has(id))tiles.set(id,[]);
  const bend=.029*(patch(site.x*.03,site.z*.03)-.5);
  temp.position.set(site.x,site.y,site.z);
  temp.rotation.set(bend,site.yaw,-bend*.80,'YXZ');
  const oval=(site.type===0?1.07:site.type===1?.92:1.02)*
   mix(.89,1.15,patch(site.x*.066+18.2,site.z*.071));
  const spread=type<stems.length||type>=broadleafIndex?1:type===stems.length?1.01:1.20;
  temp.scale.set(spread*site.width*oval,site.height,spread*site.width/oval);
  temp.updateMatrix();
  const leafTone=clamp(.86+.22*patch(site.x*.055+2,site.z*.06)+.050*(site.young?1:0),.85,1.15);
  color.setHex(site.color).multiplyScalar(leafTone);
  // Damp, shaded lows keep the blue-green older needles. Exposed margins
  // show a brighter yellow flush. Variation is coherent across a grove.
  const broad=type===openIndex||type===mapleIndex||type===creekMapleIndex||type===broadleafIndex||type===broadleafIndex+1;
  if(!low){
   const opening=patch(.017*site.x+11,.019*site.z+47);
   const tree=patch(.162*site.x-1.8,.158*site.z+5.3);
   const flush=.49*opening+.28*tree+.23*Number(site.young);
   color.r*=broad?.86+.43*flush:.74+.62*flush;
   color.g*=broad?.89+.18*flush:.89+.17*flush;
   color.b*=broad?1.20-.47*flush:1.48-.73*flush;
  }
  tiles.get(id).push({type,height:site.height,young:site.young,position:new T.Vector3(site.x,site.y+site.height*.50,site.z),
   radius:Math.hypot(site.height*.60,site.width*(broad?.76:.40)),matrix:temp.matrix.clone(),tint:color.clone(),
   weight:.65+clamp(site.height/22,.30,1.65),distance:0,rank:0});
  counts[type]++;
 }
 for(const site of sites.conifers)gather(site,pineType(track,site));
 // Red alder is a pioneer along damp swales. Keep the short shrubs and
 // mixed crowns already occupying the banks, and reserve the storm gap.
 const alderTreesHere=sites.riparian.filter(p=>p.height>=3.8&&
  (track.layout!=='grand'||Math.hypot(p.x-796,p.z+448)>119&&Math.hypot(p.x-514,p.z+738)>55)&&
  (p.watershed||patch(.059*p.x+15,.049*p.z-2)>.39));
 const hasTree=new Set(alderTreesHere),depthVariants=new Map();
 function canopyDepth(material){
  if(!depthVariants.has(material)){
   const shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,
    alphaTest:material.alphaTest,map:material.map,side:T.DoubleSide});
   if(material.alphaTest)shadow.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
     #ifdef USE_MAP
      diffuseColor.a*=texture2D(map,vec2(vMapUv.x,abs(vMapUv.y))).a;
     #endif
    `);
   };
   shapeAlderCrown(T,shadow);
   depthVariants.set(material,shadow);
  }
  return depthVariants.get(material);
 }
 function makeBins({models,bark,needle,far,broadleaf,smoothBark,pineNeedle,mapleLeaf,hasAlder,hasPines,hasMaple,hasCreekMaple}){
  if(disposed)return;
  if(hasAlder)for(const site of alderTreesHere){
   const maple=hasMaple&&site.vineMaple,creek=hasCreekMaple&&site.cedarCreek&&site.vineMaple;
   gather({...site,young:site.height<6.3,width:site.height*site.aspect*(maple?.91:1)},
    creek?creekMapleIndex:maple?mapleIndex:site.openAlder?openIndex:broadleafIndex+Number(site.height<6.3));
  }
  const occluders=species.map(()=>[]);
  for(const rows of tiles.values())for(const row of rows)occluders[row.type].push(row.matrix);
  for(const [type,tiers] of models.entries()){
   if(!counts[type])continue;
   sets[type]=tiers.map(([body,crown],tier)=>{
    const maple=type===mapleIndex||type===creekMapleIndex;
    const hardwood=maple||type===openIndex||type>=broadleafIndex&&type<mapleIndex;
    const shade=maple?mapleLeaf:hardwood?broadleaf:(hasPines&&type>=stems.length)||type>=hemlockIndex?pineNeedle:low||tier?far:needle;
    const trunk=hardwood?smoothBark:bark;
    if(!low)bakeBranchSky(T,crown);
    // The static sky survey keeps the complete set of matrices above.
    // Each moving LOD can only contain the active view's visible prefix.
    const capacity=Math.min(limit,counts[type]);
    const a=new T.InstancedMesh(body,trunk,capacity),b=new T.InstancedMesh(crown,shade,capacity);
    a.name='Alder timber / '+species[type]+' '+tier;
    if(!tier)registerTrunks(a,occluders[type]);
    b.name='Alder canopy / '+species[type]+' '+tier;
    a.instanceMatrix.setUsage(T.DynamicDrawUsage);
    a.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
    b.instanceMatrix=a.instanceMatrix;
    b.instanceColor=a.instanceColor;
    if(low||tier===tiers.length-1){
     a.userData.skyOccluders=occluders[type];
     b.userData.skyOccluders=occluders[type];
    }
    for(const ob of [a,b]){
     ob.count=0;ob.visible=false;ob.frustumCulled=false;
     // Coarse stands receive the surrounding skylight but don't multiply
     // the camera-local shadow pass. A small near tier casts real shadows.
     ob.receiveShadow=!low&&tier===0;ob.castShadow=!low&&tier===0;
     if(ob.castShadow&&!hardwood)ob.customDepthMaterial=canopyDepth(ob.material);
     group.add(ob);
    }
    return {bark:a,crown:b,bands:stands.bind([a,b]),slots:[],size:0,triangles:(body.index.count+crown.index.count)/3};
   });
  }
 }
 const trees=pack.then(makeBins);
 const banks=canLoadCoastal()&&sites.riparian.length?pack.then(({hasAlder})=>mountPlantBatches(T,group,
  hasAlder?sites.riparian.filter(site=>!hasTree.has(site)):sites.riparian,{
   file:'geometry-river.json',ranges:{river:low?153:196},tiers:{river:39},low,
   label:'Alder Creek / mixed young riparian broadleaf'
  })).then(result=>{
  if(disposed){group.remove(result.group);return;}
  broadleaf=result;
 }).catch(error=>console.warn('Alder riparian crowns unavailable',error)):Promise.resolve();
 const ready=Promise.all([trees,banks,litter.ready,duffBanks.ready,ridge.ready,stumps.ready,yard.ready,escarpment.ready,shale.ready,logs.ready,floor.ready,timber.ready,windfalls.ready,windthrow?.ready,understory.ready]).then(()=>{
  prev.set(Infinity,Infinity,Infinity);
  if(lastCamera)update(lastCamera);
  return stats;
 });
 function assign(b,row,start,finish,fade,reach){
  const index=b.size++;
  if(b.slots[index]!==row){
   b.slots[index]=row;
   b.bark.setMatrixAt(index,row.matrix);
   b.bark.setColorAt(index,row.tint);
   b.changed=true;
  }
  const data=b.bands.array,i=index*4;
  if(data[i]!==Math.fround(start)||data[i+1]!==Math.fround(finish)||
     data[i+2]!==Math.fround(fade)||data[i+3]!==Math.fround(reach)){
   b.bands.setXYZW(index,start,finish,fade,reach);
   b.reband=true;
  }
 }
 function update(camera,pose){
  if(!camera?.position||disposed)return;
  stands.prepare(camera,pose);
  lastCamera=camera;
  const p=camera.position;
  ridge.update(camera,pose);
  floodplain.update(camera);
  escarpment.update(camera);
  stumps.update(camera);
  yard.update(camera);
  landing.update(camera);
  timber.update(camera);
  logs.update(camera);
  floor.update(camera);
  duffBanks.update(camera);
  understory.update(camera);
  broadleaf?.update(camera);
  if(prev.distanceToSquared(p)<4&&(!camera.quaternion||1-Math.abs(orientation.dot(camera.quaternion))<.00016))return;
  prev.copy(p);
  if(camera.quaternion)orientation.copy(camera.quaternion);
  if(camera.isCamera){
   camera.updateMatrixWorld();
   frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  const range=low?375:535;
  // A 30 m crown still fills most of the image at 45 m. Select the
  // hemlock and fir skeleton by apparent height in the active lens.
  const focal=camera.isPerspectiveCamera?.5*camera.projectionMatrix.elements[5]:1.;
  const minX=Math.floor((p.x-range)/size),maxX=Math.floor((p.x+range)/size);
  const minZ=Math.floor((p.z-range)/size),maxZ=Math.floor((p.z+range)/size);
  staged.length=0;
  for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++)for(const row of tiles.get(key(x,z))??[]){
   if(!sets[row.type])continue;
   const dx=p.x-row.position.x,dz=p.z-row.position.z,d2=dx*dx+dz*dz;
   const visibleRange=row.young?range*.65:range;
   // The canopy behind the lens is visible in the roof and rear quarter.
   // Keep a small all-azimuth ring for the high-quality vehicle probe.
   const inProbe=!low&&d2<44*44;
   if(d2>visibleRange**2||!inProbe&&camera.isCamera&&
    !frustum.intersectsSphere(bounds.set(row.position,row.radius+2+.035*Math.sqrt(d2))))continue;
   row.distance=Math.sqrt(d2);
   row.rank=d2/row.weight;
   staged.push(row);
  }
  if(staged.length>limit)staged.sort((a,b)=>a.rank-b.rank);
  const total=Math.min(staged.length,limit);
  const edge=staged.length>limit?staged[limit].rank:Infinity;
  for(const tiers of sets)for(const b of tiers??[])b.size=0;
  for(let i=0;i<total;i++){
   const row=staged[i],bins=sets[row.type],d=row.distance;
   // A valley-spanning view can fill the draw budget before the normal
   // distance limit. Fade the last ranked trees too, including on low.
   const reach=Math.min(row.young?range*.65:range,Math.sqrt(edge*row.weight));
   if(bins.length===1){assign(bins[0],row,0,0,.86*reach,reach);continue;}
   const swept=row.type<stems.length||row.type===hemlockIndex||row.type===hemlockIndex+1||row.type>=eastForkIndex;
   const scale=row.height*focal;
   const alder=row.type===openIndex||row.type===broadleafIndex||row.type===broadleafIndex+1;
   // Short coppice and nursery stock disappear under the same camera
   // angle as the overstorey at a much smaller ground distance.
   const sapling=row.young&&row.height<10&&sets[row.type].length===3;
   const near=sapling?clamp(scale/.32,14,34):alder?clamp(scale/.24,19,46):swept?clamp(scale/.40,27,63):clamp(row.height*1.3+24,36,60);
   const middle=sapling?clamp(scale/.14,34,76):swept?clamp(scale/.17,56,118):clamp(row.height*2.25+46,72,136);
   const a=near-6,b=near+5,c=middle-9,e=middle+8;
   const guard=Math.max(2,stands.ahead(row.position.x,row.position.z));
   if(d<b+guard)assign(bins[0],row,0,0,a,b);
   if(d>a-2){
    if(bins.length===2)assign(bins[1],row,a,b,.86*reach,reach);
    else{
     if(d<e+guard)assign(bins[1],row,a,b,c,e);
     if(d>c-2)assign(bins[2],row,c,e,.86*reach,reach);
    }
   }
  }
  stats.visible=total;stats.draws=0;stats.triangles=0;
  for(const tiers of sets)for(const b of tiers??[]){
   b.crown.count=b.bark.count=b.size;b.crown.visible=b.bark.visible=b.size>0;
   if(b.reband){
    b.reband=false;
    b.bands.clearUpdateRanges();b.bands.addUpdateRange(0,b.size*4);b.bands.needsUpdate=true;
   }
   if(b.changed){
    b.changed=false;
    for(const attribute of [b.bark.instanceMatrix,b.bark.instanceColor]){
     attribute.clearUpdateRanges();
     attribute.addUpdateRange(0,b.size*attribute.itemSize);
     attribute.needsUpdate=true;
    }
   }
   if(b.size){stats.draws+=2;stats.triangles+=b.triangles*b.size;}
  }
 }
 function dispose(){
  disposed=true;
  ridge.dispose();
  floodplain.dispose();
  escarpment.dispose();
  stumps.dispose();
  shale.dispose();
  yard.dispose();
  landing.dispose();
  timber.dispose();
  logs.dispose();
  duffBanks.dispose();
  floor.dispose();windfalls.dispose();windthrow?.dispose();understory.dispose();
  if(rainfallCanopy.get(parent)===rainStems)rainfallCanopy.delete(parent);
  for(const tiers of sets)for(const b of tiers??[]){b.bark.dispose();b.crown.dispose();}
  for(const depth of depthVariants.values())depth.dispose();
  parent.remove(group);
 }
 return {ready,update,dispose,stats};
}
