import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {alderInteriorHeight,growAlderInterior,plantAlderInterior} from '../../../assets/terrain/alder-interior.mjs';
import {mountAlderFloodplain} from '../../../assets/terrain/alder-reaches.mjs';
import {buildAlderDuffBanks,decodeAlderDuffBanks} from '../../../assets/terrain/woodland-v98/alder-duff-banks.mjs';
import {decodeAlderHemlocks} from '../../../assets/terrain/woodland-v98/alder-hemlocks.mjs';

const asset=path=>new URL('../../../assets/terrain/'+path,import.meta.url);
const readPack=async name=>{
 const raw=gunzipSync(await readFile(asset(name)));
 return raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
};
const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',layout:'grand',quickArt:true});
track.divideElevation=decodeDivide(await readPack('grand/alder-divide.bin.gz'));
const terrain=createTerrain(T,scene,track,{quickArt:true});
const ground=terrain.renderedGroundY,old=terrain.groundY.beforeSouthCut;
for(const [a,b] of [[418,1870],[3290,4720]]){
 for(let s=a;s<=b;s+=13){
  const p=track.sample(s),c=Math.cos(p.yaw),n=Math.sin(p.yaw);
  for(const d of [0,-track.width-3.2,track.width+3.2]){
   const x=p.x+c*d,z=p.z-n*d;
   assert.equal(ground(x,z),old(x,z),'woodland landforms stop outside both existing road shoulders');
  }
 }
}
assert.equal(alderInteriorHeight(675,155,65),0,'the established bridge and its ravine retain their ground');
assert.equal(alderInteriorHeight(203,757,60),0,'North Fork upper drainage remains outside the interior patch');
assert(alderInteriorHeight(422,317,70)<-1.8&&alderInteriorHeight(420,339,70)>.8,
 'a separate root shelf rises beside the moist depression');
assert(alderInteriorHeight(-401,236,62)<-2.2&&alderInteriorHeight(-400,268,62)>1.8,
 'the entrance draw drops to a wet bed beside the elevated forest floor');

for(const low of [true,false]){
 const tier=low?'far':'near';
 const hemlocks=decodeAlderHemlocks(T,await readPack('woodland-v98/hemlock-'+tier+'.bin.gz'));
 for(const [trunk,crown] of hemlocks){
  const points=trunk.attributes.position;
  assert(Array.from({length:points.count},(_,i)=>Math.hypot(points.getX(i),points.getZ(i))).some(r=>r>.24),
   'solid boughs extend well beyond the centreline');
  assert(crown.index.count/3<(low?1000:4100)&&crown.index.count/3>(low?550:2700));
  trunk.dispose();crown.dispose();
 }
 const sites={conifers:[],riparian:[],ridge:[]};growAlderInterior(track,sites,ground,low);
 for(const [a,b] of [[3330,3730],[3730,4290],[4440,4680]]){
  const rows=sites.conifers.filter(p=>p.s>=a&&p.s<b);
  assert(rows.some(p=>p.interiorHemlock===0&&p.height<14)&&rows.some(p=>p.interiorHemlock===1&&p.height>20),
   'young shelterwood and tall hemlock overlap across each part of the traverse');
 }
 const floor={fern:[],stone:[],grass:[]},shrubs=[];
 plantAlderInterior(track,ground,floor,shrubs,low);
 for(const [a,b] of [[425,840],[840,1280],[1280,1865]]){
  const members=Object.values(sites).flat().filter(p=>p.s>=a&&p.s<b);
  const colonies=floor.fern.filter(p=>p.s>=a&&p.s<b&&p.d<40);
  assert(members.some(p=>p.height<13)&&members.some(p=>p.height>20));
  assert(colonies.length>60&&shrubs.some(p=>p.s>=a&&p.s<b&&p.height>1.2),
   'near ground has understory bands across footslopes, draw mouths and retained stands');
 }
 assert(floor.fern.length>250&&shrubs.some(p=>p.height>1.2),'bank floor has overlapping shrubs and sword fern colonies');
 assert(floor.fern.every(p=>p.y<ground(p.x,p.z)&&p.d>track.width+4.8));
 const banks=decodeAlderDuffBanks(T,await readPack('woodland-v98/duff-bank-'+tier+'.bin.gz'));
 const meshes=buildAlderDuffBanks(T,banks,track,ground,low);
 assert(meshes.length>9&&meshes.some(p=>p.root));
 const entrance=meshes.filter(p=>p.ordinal>=12);
 assert(entrance.some(p=>p.ordinal===13&&!p.root)&&entrance.some(p=>p.ordinal===13&&p.root),
  'the new entrance relief reuses a fully seated soil-and-root pair');
 for(const {geometry,root} of meshes){
  const p=geometry.attributes.position;
  let buried=0,exposed=0;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i),delta=p.getY(i)-ground(x,z);
   buried=Math.min(buried,delta);exposed=Math.max(exposed,delta);
   assert(Math.abs(track.project(x,z).lateral)>track.width+5.28,'all duff wedges remain behind the guardrail envelope');
  }
  assert(buried<-.11&&exposed>(root?.18:.30),'ledge geometry is partially buried and partly visible');
  geometry.dispose();
 }
 for(const geometry of banks.flat())geometry.dispose();
 const flood=new T.Group(),creek=mountAlderFloodplain(T,flood,track,ground,low);
 const water=flood.getObjectByName('Alder entrance bench seep / glacial gravel riffles');
 assert(water&&water.geometry.index.count>500,'the perched meltwater run has exposed water in each LOD');
 creek.dispose();
}

console.log('Alder interior ground, hanging leaders, understory structure and contact banks pass.');
