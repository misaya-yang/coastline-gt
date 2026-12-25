import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {alderEastForkAt,alderEastForkDeadfall,alderEastForkHeight,growAlderEastFork,plantAlderEastFork,stampAlderEastFork} from '../../../assets/terrain/alder-east-fork.mjs';
import {decodeAlderHemlocks} from '../../../assets/terrain/woodland-v98/alder-hemlocks.mjs';

async function asset(relative){
 const raw=gunzipSync(await readFile(new URL('../../../assets/terrain/'+relative,import.meta.url)));
 return raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
}
const survey=decodeDivide(await asset('grand/alder-divide.bin.gz'));
assert.equal(alderEastForkHeight(825,93,24),0,'the road and shoulder keep their prior formation');
assert.equal(alderEastForkHeight(675,155,120),0,'the bridge foundation and channel remain open');
assert.equal(alderEastForkHeight(796,-448,120),0,'the adjoining windthrow remains on its existing ground');
assert(alderEastForkHeight(825,93,51)<-3.2&&alderEastForkHeight(781,-220,36)>2.5,
 'the surveyed toe contains a cut as well as an uphill bench');
assert(alderEastForkAt(825,93).wash>.70&&alderEastForkAt(781,-220).cover>.75,
 'the two terrain surfaces have distinct material zones');
const grid=new Uint8Array(50*50*4).fill(25);
stampAlderEastFork(grid,50,750,56,.5,.5);
assert(grid.some((v,i)=>i%4===2&&v>155)&&grid.some((v,i)=>i%4===3&&v>85));
assert(grid.every((v,i)=>i%4>1||v===25),'damp soil preserves the contact and directional shadow channels');

for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',layout:'grand',quickArt:true});
 track.divideElevation=survey;
 const {renderedGroundY:ground}=createTerrain(T,scene,track,{quickArt:true,low});
 const trees={conifers:[],riparian:[],ridge:[]};
 growAlderEastFork(track,trees,ground,low);
 const stems=Object.values(trees).flat();
 for(const [a,b] of [[4460,4645],[4645,4800],[4800,5020]]){
  const around=stems.filter(t=>t.s>=a&&t.s<b);
  assert(around.some(t=>t.height>21)&&around.some(t=>t.height<11),'canopy ages remain mixed within the route windows');
 }
 assert(stems.every(t=>t.y<ground(t.x,t.z)&&Math.abs(t.lateral)>track.width+5.8));
 assert(trees.conifers.some(t=>t.eastFork===0)&&trees.conifers.some(t=>t.eastFork===1)&&trees.riparian.length>0);
 const logs=alderEastForkDeadfall(track,ground,stems,low);
 assert(logs.length>=4&&logs.every(p=>p.y<ground(p.x,p.z)+p.diameter*.20&&p.s>=4501&&p.s<=5041));
 const floor={fern:[],stone:[],grass:[]},shrubs=[];
 plantAlderEastFork(track,ground,floor,shrubs,low);
 assert(floor.fern.length>200&&floor.stone.length>54&&shrubs.length>25);
 assert([...Object.values(floor).flat(),...shrubs].every(p=>p.y<ground(p.x,p.z)&&p.d>track.width+5.4));
}
let old=Infinity;
for(const tier of ['near','mid','far']){
 const pack=decodeAlderHemlocks(T,await asset('woodland-v98/east-fork-conifers-'+tier+'.bin.gz'));
 const count=pack.flat().reduce((total,p)=>total+p.index.count/3,0);
 assert(count<old&&count>1400,'each band is smaller and still has a true branch and crown mesh');
 for(const [trunk,needles] of pack){
  trunk.computeBoundingBox();needles.computeBoundingBox();
  const crown=needles.boundingBox.getSize(new T.Vector3());
  const wood=trunk.boundingBox.getSize(new T.Vector3());
  assert(wood.y>1&&crown.x>.5&&crown.z>.5&&crown.y>.54);
  trunk.dispose();needles.dispose();
 }
 old=count;
}
console.log('Alder East Fork relief, protected crossing, woodland and three canopy tiers PASS.');
