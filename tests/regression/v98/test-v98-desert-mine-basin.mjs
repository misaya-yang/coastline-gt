import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeBasinField} from '../../../assets/terrain/desert-survey/mid-basin/index.mjs';

const blob=gunzipSync(readFileSync(new URL('../../../assets/terrain/desert-survey/mine-basin/copper-cut.bin.gz',import.meta.url)));
const buffer=blob.buffer.slice(blob.byteOffset,blob.byteOffset+blob.byteLength);
const track=createTrack(T,new T.Scene(),{circuitId:'desert',layout:'grand',quickArt:true});
function station(s,d){
 const q=track.sample(s);
 return [q.x+Math.cos(q.yaw)*d,q.z-Math.sin(q.yaw)*d];
}
const p=track.sample(3872),[x,z]=station(3872,-38),yaw=p.yaw+.19;
const co=Math.cos(yaw),si=Math.sin(yaw);
const facilities=[[-4,-3.6],[4,3.6],[4,-24],[-.1,-19],[5.75,33.7],[-5.75,46.3]];
for(const low of [false,true]){
 const field=decodeBasinField(buffer,{low});
 const sample=(s,d)=>field.sculpt(...station(s,d),0,Math.abs(d));
 assert(sample(3850,48)>8,'the sandstone seam forms a deep wall across the mine access');
 assert(sample(3920,-88)<-1.4,'the ore valley includes an incised lower drainage bed');
 assert(sample(4040,30)<-1.7,'the road-facing scree drains into a cut at the mine exit');
 assert(sample(4047,-27)<-1.3,'the opposite bank has a recessed mouth close to the road');
 assert(sample(4155,-31)<-3.3,'the second dry fork stays open at the lower bend');
 assert(sample(4155,-52)>4.2,'the far bank continues as a connected lower ridge');
 assert(sample(4580,45)===0,'Copper Cut leaves the Chalk Narrows field alone');
 for(let s=3600;s<=4450;s+=17){
  for(const d of [-17,-8,0,8,17])assert.equal(sample(s,d),0,'mine edits preserve the entire engineered verge');
 }
 for(const [u,v] of facilities){
  const px=x+u*co+v*si,pz=z-u*si+v*co;
  const projection=track.project(px,pz);
  const d=Math.hypot(px-projection.x,pz-projection.z);
  assert(Math.abs(field.sculpt(px,pz,0,d))<.04,'existing mine footings keep their surveyed grades');
 }
}
console.log('Red Mesa Copper Cut retains the mine grade and a continuous, incised seam on both tiers.');
