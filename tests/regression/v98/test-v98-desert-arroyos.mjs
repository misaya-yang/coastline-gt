import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {decodeArroyoKit,grandArroyoSites,installGrandArroyos} from '../../../assets/terrain/desert-survey/grand-arroyos.mjs';
import {installGrandFloodplains} from '../../../assets/terrain/desert-survey/grand-floodplains.mjs';

const assets=new URL('../../../assets/terrain/desert-survey/',import.meta.url);
const unpack=name=>gunzipSync(readFileSync(new URL(name,assets)));
const high=decodeArroyoKit(T,unpack('arroyo-kit.bin.gz'));
const low=decodeArroyoKit(T,unpack('arroyo-kit-low.bin.gz'));
assert.equal(high.length,3);assert.equal(low.length,2);
const tris=items=>items.reduce((sum,g)=>sum+g.index.count/3,0);
assert(tris(high[0])>tris(high[1])*1.5&&tris(high[1])>tris(high[2])*1.35);
for(const [i,tier] of high.entries()){
 assert.equal(tier.length,14);
 for(const mesh of tier.slice(0,12)){
  const {position}=mesh.attributes,bounds=mesh.boundingBox;
  assert(bounds.min.y<-.055&&bounds.max.y>.19,'Each prototype has authored depth and a buried root');
  assert(bounds.max.z-bounds.min.z>.23&&position.count>24);
 }
 if(i>0)assert.deepEqual(tier.map(g=>g.index.count),low[i-1].map(g=>g.index.count));
}

const bytes=unpack('red-canyon-height.bin.gz');
const profile=decodeRedCanyon(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout:'grand',quickArt:true});
const terrain=createTerrain(T,scene,track,{low:false});
await terrain.scansReady;
terrain.groundY.setRedCanyon(profile,surveyedRedCanyonHeight,weatherBeds);
const ground=terrain.renderedGroundY,datum={near(x,z){
 const q=track.project(x,z);
 return {d:Math.hypot(x-q.x,z-q.z)};
}};
const environment={track,datum,ground};
const tiles=grandArroyoSites(environment);
const coverage=[1932,3312,4232,5612,7452];
const stations=[...tiles.values()].flatMap(tile=>[...tile.stations]);
for(const goal of coverage)assert(stations.some(s=>Math.abs(s-goal)<52),`${goal} has a surveyed habitat`);
assert(stations.every(s=>Math.abs(s-5152)>295&&Math.abs(s-6532)>158),'approved shoulder reaches are left intact');

const liftedBank=(x,z)=>ground(x,z)+.72;
const withReturn=grandArroyoSites({...environment,returnGround:liftedBank});
const shrubs=collection=>[...collection.values()].flatMap(tile=>tile.objects);
const oldRoots=new Set(shrubs(tiles).map(stem=>stem.x+':'+stem.z));
const planted=shrubs(withReturn).filter(stem=>!oldRoots.has(stem.x+':'+stem.z));
assert(planted.length>25&&planted.length<55,'the return adds sparse edge communities');
assert(planted.every(stem=>stem.s>=6869&&stem.s<=7552&&stem.role<6),'the open washes get sparse vegetation only');
for(const stem of planted){
 const root=stem.y+stem.size*stem.sy*high[0][stem.role].boundingBox.min.y;
 assert(stem.y>ground(stem.x,stem.z)&&root<liftedBank(stem.x,stem.z),'shrubs follow the raised gravel shelf');
 assert(datum.near(stem.x,stem.z).d>track.width+6.1,'new roots stay outside the engineered verge');
}


let banks=0;
for(const tile of tiles.values()){
 for(const stem of tile.objects){
  assert(datum.near(stem.x,stem.z).d>track.width+5.5);
  const g=high[0][stem.role];
  assert(stem.y+stem.size*stem.sy*g.boundingBox.min.y<ground(stem.x,stem.z),'root or clast base is buried');
 }
 for(const fan of tile.fans){
  banks++;
  assert.equal(fan.path.length,8);
  for(const p of fan.path)assert(datum.near(p.x,p.z).d>track.width+6.9+p.width);
 }
}
assert(banks>=12,'The new bed profiles are distributed along the highway');
const existing=new T.Group();
await installGrandArroyos(T,existing,{...environment,track:{layout:'classic'},low:false});
await installGrandFloodplains(T,existing,{...environment,track:{layout:'classic'},rockMaterial:new T.MeshStandardMaterial()});
assert.equal(existing.children.length,0);
for(const economy of [false,true]){
 const group=new T.Group();
 await installGrandArroyos(T,group,{...environment,low:economy,wet:economy});
 const chunks=group.children[0].children;
 assert.equal(chunks.length,tiles.size);
 for(const chunk of chunks){
  assert(chunk.isLOD&&chunk.levels.length===(economy?3:4));
  assert.equal(chunk.levels.at(-1).object.children.length,0,'distant habitat culls entirely');
  for(const bed of chunk.levels[0].object.children.filter(o=>o.name.endsWith('arroyo banks'))){
   const n=bed.geometry.attributes.normal,p=bed.geometry.attributes.position;
   let up=0,exposed=0,buried=0;
   for(let i=0;i<p.count;i++){
    up+=n.getY(i)>.20;
    const elevation=p.getY(i)-ground(p.getX(i),p.getZ(i));
    exposed+=elevation>.18;buried+=elevation<-.10;
   }
   assert(up>p.count*.63&&exposed>0&&buried>0,'sculpted fan faces up and its skirts enter the mapped slope');
  }
 }
}
let baseline;
for(const low of [false,true]){
 const group=new T.Group(),rockMaterial=new T.MeshStandardMaterial();
 await installGrandFloodplains(T,group,{...environment,low,rockMaterial});
 const watershed=group.children[0],patches=watershed.children.filter(o=>o.material===rockMaterial);
 assert.equal(patches.length,15);
 const triangles=patches.reduce((sum,mesh)=>sum+mesh.geometry.index.count/3,0);
 if(low)assert(triangles<baseline*.32);
 else baseline=triangles;
 for(const patch of patches){
  const p=patch.geometry.attributes.position,drain=patch.geometry.attributes.arroyos;
  let exposed=0,rooted=0,channel=0;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i),rise=p.getY(i)-ground(x,z);
   rooted+=rise<-.25;channel=Math.max(channel,drain.getX(i));
   if(rise<.14)continue;
   assert(datum.near(x,z).d>track.width+10.4,`${patch.name} lifts the engineered verge`);
   exposed++;
  }
  assert(exposed>150&&rooted>120&&channel>.21,`${patch.name} joins clear terrain to actual raised drainage banks`);
 }
}
console.log('Red Mesa tiers, protected road, grounded channel geometry and long flash-wash reaches',tiles.size,banks);
