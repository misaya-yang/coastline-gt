import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {bayinAlluvium,bayinPools,bayinPoolSpan} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
import {buildBayinPools} from '../../../assets/terrain/bayin-pools.mjs';
import {bayinRiverFrame} from '../../../assets/track/routes.mjs';
import {bayinVergeSeat,visitSward,swardBlocks} from '../../../assets/terrain/bayin-sward.mjs';
import {bayinBankStands} from '../../../assets/terrain/bayin-graminoids.mjs';
import {bayinFoothillSites,bayinMeadowSedges,bayinSwardSites} from '../../../assets/terrain/bayin-steppe.mjs';
import {bayinPiedmontStones,bayinTalusPlan} from '../../../assets/terrain/bayin-verge.mjs';
import {bayinPastureSite,buildBayinPasture} from '../../../assets/terrain/bayin-pasture.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'bayin',quickArt:true});
const terrain=createTerrain(T,scene,track);
const surface=terrain.renderedGroundY;
const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
const oldRoad=[];
for(let station=0;station<track.length;station+=16){
 const p=track.sample(station);
 for(const offset of [-12,0,12]){
  const x=p.x+Math.cos(p.yaw)*offset,z=p.z-Math.sin(p.yaw)*offset;
  oldRoad.push([x,z,surface(x,z)]);
 }
}
const file=new URL('../../../assets/terrain/bayin/tianshan-field.bin.gz',import.meta.url);
const bytes=gunzipSync(readFileSync(file));
const sample=decodeBayinField(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
sample.measuredDrainage=true;
sample.alluvium=bayinAlluvium(track,sample);
terrain.groundY.setSurvey(sample);
for(const [x,z,y] of oldRoad)assert.equal(surface(x,z),y,'alluvial cut must leave the running surface intact');
const returnSite=(x,z)=>sample.alluvium(x,z,surface(x,z),datum.near(x,z).d);
const nearTrough=returnSite(330,-447),nearBank=returnSite(345,-447);
assert(surface(317,-447)-surface(330,-447)>1.4&&surface(345,-447)-surface(330,-447)>8,
 'the return ravine has an asymmetric cross section in the rendered triangles');
assert(nearTrough.returnCut>10&&nearBank.incision>.8,
 'the bare bank carries its exposure and belongs to the incised terrain');
const outlet=returnSite(291,-396),apron=returnSite(304,-397);
assert(apron.sediment>.75&&outlet.sediment<.2&&apron.delta>.5&&outlet.delta<0,
 'the downstream toe retains raised sediment beside the washed trough');
assert(returnSite(293,-854).returnCut>14&&returnSite(275,-854).returnCut===0,
 'the measured ridge above the valley has one defined far cut and an intact lip');
assert(returnSite(278,-373).delta===0,'the modeled return fan tapers into the existing plain');
const westScarp=returnSite(-193,-1082),westDebris=returnSite(-147,-902);
assert(westScarp.delta<-18&&westScarp.incision>.76&&westDebris.delta>7&&westDebris.sediment>.85,
 'the broad western slope failure cuts across the ribs and builds a separate deposit');
assert(Math.abs(returnSite(66,-961).returnGrade)>4&&returnSite(-155,-1360).delta===0,
 'cross-slope regrading uses the measured neighbours and leaves the upper crest intact');
const floodBed=returnSite(-566,2),floodMargin=returnSite(-586,8),floodBar=returnSite(-598,12);
assert(floodBed.meadowHeight<-1.1&&floodBed.meadowMud>.9&&floodBed.meadowReeds===0,
 'abandoned floodplain bed is a terrain depression and too wet for the high-fringe sward');
assert(floodMargin.meadowReeds>.8&&floodBar.meadowHeight>.15&&floodBar.meadowSilt>.25,
 'sedge fringe and lifted alluvial bank have distinct growing conditions');
assert(returnSite(181,-576).meadowHeight<-1.1&&returnSite(189,-557).meadowHeight>.55,
 'the return meadow also follows a terrain cut and a raised deposit');
assert(returnSite(181,-576).meadowCover>returnSite(100,-630).meadowCover+.25,
 'a wet tributary carries grass farther uphill than its dry interfluve');
for(const [x,z] of [[29,-525],[158,-532]]){
 const fan=returnSite(x,z);
 assert(fan.meadowGravel>.6&&fan.meadowCover<.45,'coarse gravel on both dry fan toes remains exposed');
}
const wetBed=returnSite(14,-548);
assert(wetBed.meadowMud>.9&&wetBed.meadowCover>.65,'the saturated channel through the fan retains its wet vegetation');
for(const pool of bayinPools){
 assert(surface(pool.x,pool.z)<pool.y);
 assert(bayinPoolSpan(pool,pool.x,pool.z)<.01);
 const shore=sample.alluvium(pool.x,pool.z,surface(pool.x,pool.z),datum.near(pool.x,pool.z).d);
 assert(shore.riparian>.1,'shallow depression supports aquatic vegetation');
}
const scrollPool=bayinPools.find(pool=>pool.scroll);
const scrollHeight=(u,v)=>surface(scrollPool.x+scrollPool.c*scrollPool.rx*u+scrollPool.s*scrollPool.rz*v,
 scrollPool.z-scrollPool.s*scrollPool.rx*u+scrollPool.c*scrollPool.rz*v)-scrollPool.y;
assert(scrollHeight(.37,.23)>.25&&scrollHeight(0,0)<-.45&&scrollHeight(-.48,-.47)>-.4,
 'the launch oxbow has an exposed sediment tongue and a second shoal beside the deeper channel');

const parent=new T.Group();
const pools=buildBayinPools(T,parent,track,datum,surface,true);
const [mesh]=parent.children,{position,bayinWaterDepth}=mesh.geometry.attributes;
let submergedVertices=0;
for(let i=0;i<position.count;i++){
 if(bayinWaterDepth.getX(i)<=.04)continue;
 const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
 assert(datum.near(x,z).d>track.width+18);
 assert(y>surface(x,z)+.037);
 assert(bayinPools.some(pool=>Math.abs(y-pool.y)<1e-5&&bayinPoolSpan(pool,x,z)<.98));
 submergedVertices++;
}
assert(submergedVertices>100,'protected marsh still has several physically supported, wet banks');
pools.dispose();
assert.equal(parent.children.length,0);

const pasture=buildBayinPasture(T,track,datum,surface);
assert(pasture,'the upper terrace has an entire stock enclosure');
const site=bayinPastureSite(track,datum,surface),bounds=new T.Vector3();
pasture.updateMatrixWorld(true);
let buried=0;
pasture.traverse(o=>{
 const p=o.geometry?.attributes.position;
 if(!p)return;
 for(let i=0;i<p.count;i++){
  bounds.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
  assert(site.pass(p.getX(i),p.getZ(i)));
  if(bounds.y<surface(bounds.x,bounds.z)+.01)buried++;
 }
});
assert(buried>100,'the exposed stockyard is fixed into the real hillside');

// The conformed fill is higher than the underlying terrain. Shoot a ray
// at the gravel toe and compare the planting surface to the actual mesh.
assert.equal(bayinVergeSeat(track),null);
assert(track.conformShoulderToGround(surface,terrain));
const verge=bayinVergeSeat(track),river=bayinRiverFrame(track);
const shoulder=track.root.children.find(o=>o.userData.verge);
for(const side of [-1,1])for(const s of [54,215,734,1325,1793,2473]){
 const q=track.sample(s),d=side*(track.width+2.24);
 const x=q.x+Math.cos(q.yaw)*d,z=q.z-Math.sin(q.yaw)*d,seat={};
 assert(verge(s,side,x,z,seat));
 const ray=new T.Raycaster(new T.Vector3(x,q.y+2,z),new T.Vector3(0,-1,0));
 const [hit]=ray.intersectObject(shoulder,false);
 assert(hit&&Math.abs(hit.point.y-seat.y)<1e-5);
}

for(const low of [false,true]){
 const opts={track,datum,river,surface,low,verge,habitat:sample.alluvium};
 const blocks=swardBlocks(track,low);
 let raised=0,middle=0;
 for(const row of blocks.filter((_,i)=>i%22<2)){
  visitSward(row,opts,(x,y,z,h)=>{
   const q=track.project(x,z),extra=Math.abs(q.lateral)-track.width;
   assert(extra>1.95,'Grass never starts in the drivable shoulder');
   if(y>surface(x,z)+.09){
    const seat={};
    assert(verge(q.s,Math.sign(q.lateral),x,z,seat));
    assert(y<seat.y&&y+h>seat.y,'Fill roots are buried with the crown above grade');
    raised++;
   }
   if(extra>23){
    assert(returnSite(x,z).inundation<=.04,'The new channels stay open');
    middle++;
   }
  });
 }
 assert(raised>30&&middle>30,'Both the graded shoulder and the outer meadow have rooted cover');
 const fringe=bayinBankStands(track,datum,surface,null,low,sample.alluvium.belt);
 assert(fringe.length>30&&fringe.every(p=>surface(p.x,p.z)>p.stage+.034),
  'Classic overflow supports carex along the dry side of the water line');
 const sward=bayinSwardSites(track,datum,surface,sample.alluvium,{low});
 assert(sward.length>(low?800:2500)&&sward.length<(low?2000:5000));
 const wet=sward.filter(row=>row.wet);
 assert(wet.length>sward.length*.09&&wet.length<sward.length*.27);
 for(const {x,y,z} of sward){
  assert.equal(y,surface(x,z)-.027);
  assert(returnSite(x,z).inundation<=.04,'Do not interpret open water as damp meadow');
  assert(!bayinPools.some(pool=>bayinPoolSpan(pool,x,z)<1&&y<pool.y));
 }
 const sedges=bayinMeadowSedges(track,datum,surface,sample.alluvium,{low});
 assert(sedges.some(row=>row.x<-430)&&sedges.some(row=>row.z<-450),
  'the floodplain and the return valley both have sedge clusters');
 for(const {x,y,z} of sedges){
  assert.equal(y,surface(x,z)-.049);
  assert(returnSite(x,z).meadowReeds>=.23&&datum.near(x,z).d>=track.width+32);
 }
 const talus=bayinTalusPlan(track,surface,{low});
 assert(talus.some(p=>p.radius>2&&p.large));
 assert(talus.length<(low?54:154));
 for(const p of talus){
  assert(p.y<surface(p.x,p.z));
  assert(datum.near(p.x,p.z).d-track.width>p.radius*p.long+6);
 }
 const scree=bayinPiedmontStones(track,surface,{low});
 assert(scree.some(p=>p.z<-325&&p.x>310&&p.large),'return scarp grounds rock fragments on the fan');
 assert(scree.some(p=>p.x<-470&&p.z>150),'the western fans have detached debris');
 for(const p of scree){
  assert(p.y<surface(p.x,p.z));
  assert(datum.near(p.x,p.z).d>=track.width+22,'piedmont debris leaves the driven corridor open');
 }
 const thickets=bayinFoothillSites(track,datum,surface,low);
 assert(thickets.length>(low?24:110)&&thickets.length<(low?160:520),
  'the steppe retains an open foreground and clustered headwater vegetation');
 for(const {x,y,z,h} of thickets){
  assert(datum.near(x,z).d>=track.width+45);
  assert.equal(y,surface(x,z)-.12,'shrubs take root in the actual rendered slope');
  assert(h<1.4&&y>34&&y<154);
 }
}
await terrain.scansReady;
console.log(`PASS Bayin closed marsh beds, planted terraces, and slope debris. Protected ${oldRoad.length} road samples.`);
