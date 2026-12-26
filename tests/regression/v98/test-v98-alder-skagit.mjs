import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {loadSkagit,decodeSkagit,installSkagitCuts,skagitHeight} from '../../../assets/terrain/alder-skagit/index.mjs';
import {mountAlderFloodplain} from '../../../assets/terrain/alder-reaches.mjs';
import {alderOutwashApron} from '../../../assets/terrain/alder-outwash-basin.mjs';

const bytes=gunzipSync(await readFile(new URL('../../../assets/terrain/grand/alder-divide.bin.gz',import.meta.url)));
const divide=decodeDivide(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
assert.throws(()=>decodeSkagit(new Uint8Array(16)),/Alder/);
for(const low of [false,true]){
 const survey=await loadSkagit(low);
 assert.equal(survey.n,low?181:361);
 for(const layout of ['classic','grand']){
  const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',layout,quickArt:true});
  if(layout==='grand')track.divideElevation=divide;
  const terrain=createTerrain(T,scene,track,{quickArt:true,low});
  await terrain.scansReady;
  const ground=terrain.renderedGroundY,posts=[];
  for(let s=0;s<track.length;s+=11){
   const q=track.sample(s);
   for(const d of [-11,0,11]){
    const x=q.x+d*Math.cos(q.yaw),z=q.z-d*Math.sin(q.yaw);
    posts.push([x,z,ground(x,z)]);
   }
  }
  const prior=ground(0,-1338);
  terrain.groundY.setSkagitSurvey(survey.sample,skagitHeight);
  for(const [x,z,h] of posts)assert.equal(ground(x,z),h,'road grade and steel rail footings stay on original vertices');
  assert(ground(0,-1338)>prior+74,'the distant valley uses the measured crest');
  const datum={near(x,z){const q=track.project(x,z);return {d:Math.hypot(q.x-x,q.z-z)};}};
  const material=terrain.group.getObjectByName('Creek valley and wooded ridgelines').material;
  const ledges=installSkagitCuts(T,terrain.group,{track,ground,datum,material,survey});
  for(const m of ledges){
   const {min}=m.userData.skagitCut;
   assert(min>track.width+6,'no visible chip enters a rail footing');
   const p=m.geometry.attributes.position;
   let buried=0,exposed=0;
   for(const i of m.geometry.index.array){
    const elevation=p.getY(i)-ground(p.getX(i),p.getZ(i));
    if(elevation<-.03)buried++;
    if(elevation>.55)exposed++;
   }
   assert(buried&&exposed,'each face has a buried toe and exposed rock');
   assert.equal(m.material,material);
  }
  assert(ledges.some(o=>o.userData.skagitCut.cx===-131),'the return street has a shared contact face');
  if(layout==='classic')continue;
  for(const x of [590,840]){
   assert(ledges.some(o=>o.userData.skagitCut.cx===x&&o.userData.skagitCut.high>6),'both south spurs have rocky crests');
  }
  const group=new T.Group();
  const beds=mountAlderFloodplain(T,group,track,ground,low);
  for(const m of group.children.filter(o=>o.name==='Alder outwash / shallow impounded water')){
   const {position:p,color}=m.geometry.attributes;
   for(const i of m.geometry.index.array){
    const x=p.getX(i),z=p.getZ(i);
    if(alderOutwashApron(x,z)>.25)assert(color.getW(i)===0&&p.getY(i)<ground(x,z),'pool cannot resurface on logging apron');
   }
  }
  beds.dispose();
 }
}
console.log('Skagit divide, rock contacts, dry loading bank and unchanged formation verified on both layouts and tiers.');
