import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {alderLandscapeSites} from '../../../assets/terrain/alder-landscape.mjs';
import {alderWatershedGrade,growAlderWatershed,sampleAlderWatershed} from '../../../assets/terrain/alder-watershed.mjs';
import {mountAlderFloodplain} from '../../../assets/terrain/alder-reaches.mjs';

const track=createTrack(T,null,{circuitId:'forest',layout:'grand',quickArt:true});
const bytes=gunzipSync(await readFile(new URL('../../../assets/terrain/grand/alder-divide.bin.gz',import.meta.url)));
track.divideElevation=decodeDivide(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const terrain=createTerrain(T,new T.Scene(),track,{quickArt:true});
const ground=terrain.renderedGroundY,original=terrain.groundY.beforeSouthCut;

const windows=[[320,990],[1200,1970],[2470,2880],[3400,4100],[4490,5060],[5180,5750],[6040,7150]];
const change={};
for(const [start,end] of windows){
 let trough=0,bench=0;
 for(let station=start;station<end;station+=18){
  const p=track.sample(station),c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  for(const d of [-173,-124,-86,-49,49,86,124,173]){
   const x=p.x+c*d,z=p.z-s*d;
   if(Math.abs(track.project(x,z).lateral)<43)continue;
   const actual=ground(x,z)-original(x,z);
   trough=Math.min(trough,actual);
   bench=Math.max(bench,actual);
  }
 }
 assert(trough<-2.5&&bench>2.5,`Rendered ground at ${start} has separate channels and benches`);
}
for(let s=12;s<track.length;s+=23){
 const p=track.sample(s),c=Math.cos(p.yaw),n=Math.sin(p.yaw);
 for(const d of [-track.width-2.8,0,track.width+2.8]){
  const x=p.x+c*d,z=p.z-n*d;
  assert.equal(ground(x,z),original(x,z),'Track grade and guardrail bed preserve existing samples');
 }
}
for(const [x,z] of [[-215,-70],[-36,762],[675,155],[796,-448],[522,-723],[43,-502]]){
 assert.equal(alderWatershedGrade(x,z,140),0,'The watershed sculpt stops at existing landmarks');
}
assert(sampleAlderWatershed(284,324,change).wash>.6);
const upperBench=sampleAlderWatershed(950,-720,change);
assert(upperBench.cover>.80&&upperBench.wash<.14,'A mature eastern shoulder remains out of the saturated channel');

for(const low of [false,true]){
 const sites=alderLandscapeSites({track,landmarks:terrain.landmarks,groundY:ground,low});
 const before=new Set(Object.values(sites).flat());
 const matureEastSide=side=>sites.conifers.filter(row=>row.s>4790&&row.s<5020&&
  row.lateral*side>13&&row.lateral*side<85&&row.height>18).length;
 const matureHarvest=matureEastSide(-1),matureRetained=matureEastSide(1);
 growAlderWatershed(track,sites,ground,null,low);
 assert(matureEastSide(-1)<matureHarvest*.40&&matureEastSide(1)===matureRetained,
  'The inside retained grove frames the lower canopy across the east harvest slope');
 const newTrees=Object.values(sites).flat().filter(row=>!before.has(row));
 for(const [start,end] of windows){
  const rows=newTrees.filter(row=>row.s>=start&&row.s<end);
  assert(rows.length>5&&rows.some(p=>p.height<13)&&rows.some(p=>p.height>15),
   `The live canopy varies by age across the ${start} m approach`);
 }
 assert(newTrees.every(row=>row.y<ground(row.x,row.z)&&Math.abs(row.lateral)>track.width+9));
 const group=new T.Group();
 const wet=mountAlderFloodplain(T,group,track,ground,low);
 const channel=group.getObjectByName('Alder interior tributary / glacial gravel riffles');
 const stone=group.getObjectByName('Alder interior tributary / exposed gravel shelf');
 assert(channel&&stone);
 for(const mesh of [channel,stone]){
  const p=mesh.geometry.attributes.position;
  const indexed=new Set(mesh.geometry.index.array);
  for(const i of indexed){
   const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
   assert(Math.abs(track.project(x,z).lateral)>track.width+13-.005);
   if(mesh===stone)assert(Math.abs(y-ground(x,z)-.043)<.001);
  }
 }
 wet.dispose();
 assert.equal(group.children.length,0);
}
console.log('Alder watershed benches, mounted woodland and protected road grades PASS.');
