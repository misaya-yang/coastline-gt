import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeBasinField} from '../../../assets/terrain/desert-survey/mid-basin/index.mjs';

const source=await readFile(new URL('../../../assets/terrain/desert-survey/mid-basin/fan-field.bin.gz',import.meta.url));
const bytes=gunzipSync(source);
const payload=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
for(const low of [false,true]){
 const track=createTrack(T,null,{circuitId:'desert',layout:'grand',quickArt:true});
 const land=createTerrain(T,new T.Scene(),track,{low});
 const ground=land.groundY,visible=land.renderedGroundY;
 const road=[],district=[];
 for(let s=4460;s<6080;s+=8){
  const p=track.sample(s);
  for(const d of [0,track.width,-track.width,track.width+3.4,-track.width-3.4,22,-22,31,-31,46,-46,70,-70]){
   const x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
   (Math.abs(d)<14?road:district).push([x,z,visible(x,z)]);
  }
 }
 const field=decodeBasinField(payload,{low});
 ground.setRedCanyon(()=>null,(x,z,reference,y)=>y,null,field);
 for(const [x,z,y] of road)assert.equal(visible(x,z),y,'the road and rail bench retain their original terrain triangles');
 const delta=district.map(([x,z,y])=>visible(x,z)-y);
 assert(Math.min(...delta)<-1.4&&Math.max(...delta)>1.15,'the new valley floor includes actual cuts and raised gravel fans');
 assert(delta.filter(v=>Math.abs(v)>.6).length>90,'the relief continues along the route');
}
console.log('Chalk Narrows: high and low terrain retain the road and rail grade, with continuous wash and gravel relief.');
