import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {bayinRiverFrame} from '../../../assets/track/routes.mjs';
import {bayinAlluvium} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
import {decodeBayinReaches} from '../../../assets/terrain/bayin-sculpted-reaches.mjs';
import {buildBayinPools} from '../../../assets/terrain/bayin-pools.mjs';
import {bayinCutFragments} from '../../../assets/terrain/bayin-verge.mjs';
import {bayinEasternBankSites} from '../../../assets/terrain/bayin-bank-lips.mjs';

function inflate(asset){
 const data=gunzipSync(readFileSync(new URL('../../../assets/terrain/bayin/'+asset+'.bin.gz',import.meta.url)));
 return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
}
const terrain=decodeBayinField(inflate('tianshan-field'),inflate('east-wall'),inflate('tributaries'));
const reaches=decodeBayinReaches(inflate('long-reaches'));
const track=createTrack(T,null,{circuitId:'bayin',layout:'grand'});
const datum={near(x,z){return {d:Math.abs(track.project(x,z).lateral)};}};
const sculpted=bayinAlluvium(track,terrain,reaches), original=bayinAlluvium(track,terrain);
const base=(sample,x,z)=>sample(x,z,terrain(x,z).y,datum.near(x,z).d);
const surface=(x,z)=>terrain(x,z).y+base(sculpted,x,z).delta;
const change=(x,z)=>base(sculpted,x,z).delta-base(original,x,z).delta;

// Opening meadow, valley throat, canyon, eastern colluvium, southern pass
// and the homeward seasonal channel follow different bed and sod profiles.
for(const [x,z,heave] of [
 [-407,348,-2],[507,648,-2],[643,587,-2],[955,309,3],[465,406,2],
 [367,-92,6],[689,-348,3],[400,-1012,-2],[-339,-790,-4],[-553,-710,-2],
]){
 assert(change(x,z)*Math.sign(heave)>Math.abs(heave),'The painted cut and fill changes rendered ground height');
 const profile=reaches.sample(x,z,{});
 assert(profile.cut>.1||profile.seep>.3,'Exposed banks and seepage use the same editable terrain tile');
}
for(let s=22;s<track.length;s+=34){
 const p=track.sample(s);
 for(const d of [-track.width,0,track.width]){
  const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
  assert.equal(change(x,z),0,'The deck and both verge contact strips retain their original datum');
 }
}
const kaidu=bayinRiverFrame(track);
for(const u of [-350,-100,-20,0,20,100,350]){
 const [x,z]=kaidu.world(u);
 assert.equal(change(x,z),0,'The active Kaidu river grade is protected');
}
const classic=createTrack(T,null,{circuitId:'bayin'});
const classicGround=bayinAlluvium(classic,terrain,reaches),classicStock=bayinAlluvium(classic,terrain);
for(const [x,z] of [[-407,348],[465,406],[689,-348],[-830,-461]]){
 const y=terrain(x,z).y,d=Math.abs(classic.project(x,z).lateral);
 assert.deepEqual(classicGround(x,z,y,d),classicStock(x,z,y,d));
}
assert(change(602,448)<-3,'The valley mouth is lower than the dry grazing shelf');
assert(change(1050,-330)>12&&change(1074,-270)<-7,'The eastern piedmont retains a distinct ridge and incised ravine');
assert(change(923,308)<-3&&change(872,305)<-5,'The distributary excavates its own falling bed');
assert(change(602,375)<-2&&change(335,282)>1.8&&change(219,161)<-3,
 'The new feeder and wet-to-dry shelves continue into the valley cut');
assert(change(461,266)>8&&change(455,292)<-2.7,
 'A limestone rib and an incised gully divide the valley shoulder');
const shoulderFan=base(sculpted,588,363);
assert(shoulderFan.delta<-2.4&&shoulderFan.damp>.50&&shoulderFan.meadowCover>.80,
 'The lower alluvial fan has a wetter rooted shelf');


const bayScour=base(sculpted,645,660);
assert(surface(658,669)-surface(645,660)>7&&surface(618,704)-surface(609,707)>5,
 'The upper bay terrain has exposed spurs divided by genuinely incised gullies');
assert(bayScour.damp>.52&&bayScour.incision>.59&&bayScour.meadowCover>.40,
 'The near gully deposits moist sediment along the edge of the upper pasture');


const saddleCrest=reaches.sample(251,-822,{});
const saddleSpur=reaches.sample(243,-847,{});
assert(saddleCrest.delta< -9&&saddleSpur.delta>5&&saddleSpur.cut>.60,
 'The rounded saddle crest retreats behind an exposed gravel spur');
const tillOutlet=reaches.sample(-230,-735,{});
assert(tillOutlet.delta< -3.7&&tillOutlet.seep>.59&&tillOutlet.sod>.65,
 'The northern till outlet grades down into a rooted wet meadow');

let detailed, clasts, marshes;
for(const low of [false,true]){
 const water=reaches.water(low);
 assert.equal(water.length,8);
 if(low)assert(water[0].length<detailed);
 else detailed=water[0].length;
 for(const [i,channel] of water.slice(0,6).entries()){
  assert(channel[0].y>channel.at(-1).y,'Each connected meadow channel falls downstream');
  const [bottom,top,maximumWidth]=i<2?[24,31,26]:i<4?[22,33,26]:i===4?[20,22,18]:[21,23,28];
  assert(channel.every(row=>row.y>bottom&&row.y<top&&row.width<maximumWidth&&row.width>8));
  assert(channel.some(row=>row.flow>.8&&row.y-surface(row.x,row.z)>.45),
   'The standing water stage crosses an excavated bed');
 }
 const distributary=water[4];
 const channelMiddle=distributary.filter(p=>p.flow>.75&&p.y-surface(p.x,p.z)>.12);
 assert(channelMiddle.length>=distributary.length*.52,
  'Water follows the new wetland bed through the middle of the eastern reach');
 const [fen,sideChannel]=water.slice(6);
 for(const channel of [fen,sideChannel]){
  assert(channel[0].y>channel.at(-1).y);
  assert(channel.every(row=>row.x>700&&row.x<915&&row.z>-285&&row.z<-75));
  assert(channel.some(row=>row.flow>.8&&row.y-surface(row.x,row.z)>.5));
 }
 for(const join of [sideChannel[0],sideChannel.at(-1)]){
  assert(fen.some(row=>Math.hypot(row.x-join.x,row.z-join.z)<.015&&Math.abs(row.y-join.y)<.015),
   'The side channel has a shared inlet and outlet stage with the fen');
 }
 assert(change(816,-220)>3,'The grassy island stands above the former valley grade');
 const group=new T.Group();
 const pools=buildBayinPools(T,group,track,datum,surface,low,'rain',reaches);
 const {bayinWaterDepth:depth,bayinWaterReach:kind,bayinCurrent:current,position}=
  group.children[0].geometry.attributes;
 let east=0,west=0,downhill=0,fenSurface=0,fenCurrent=0;
 for(let i=0;i<depth.count;i++){
  if(depth.getX(i)<.05||kind.getX(i)<2)continue;
  assert(datum.near(position.getX(i),position.getZ(i)).d>track.width+22-.01);
  if(kind.getX(i)===3){
   fenSurface++;
   if(Math.hypot(current.getX(i),current.getY(i))>.10)fenCurrent++;
   continue;
  }
  if(position.getX(i)>0)east++;
  else west++;
  if(position.getX(i)>858&&position.getX(i)<950&&position.getZ(i)<328&&current.getX(i)<-.47)downhill++;
 }
 assert(west>80&&east>80,'The exported ribbons provide continuous backwaters without road contact');
 assert(downhill>10,'The visible eastern distributary flows towards lower western stations');
 assert(fenSurface>90&&fenCurrent>60,'Both fen arms contribute visible water and an in-plane current');
 pools.dispose();

 const banks=bayinEasternBankSites(track,datum,surface,sculpted,low);
 assert(banks.filter(p=>p.wet>.66).length>8,'Wet banks hold clusters of standing sedges');
 for(const [min,max] of [[2280,2440],[2515,2760],[2870,3030],[3120,3270]]){
  assert(banks.some(p=>p.s>min&&p.s<max),'Marsh banks continue around the route bends');
 }
 if(low)assert(banks.length<marshes);
 else marshes=banks.length;

 const fragments=bayinCutFragments(track,surface,low);
 if(low)assert(fragments.length<clasts);
 else clasts=fragments.length;
 for(const p of fragments){
  assert(p.y<=surface(p.x,p.z)&&Math.abs(p.d)>track.width+18+p.radius*p.long,
   'Fragments are seated and clear of the road');
 }
}
console.log('Editable Bayanbulak reaches, eastern and western backwaters, guide LODs and protected road/river pass.');
