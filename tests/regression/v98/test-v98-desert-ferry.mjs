import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeBasinField} from '../../../assets/terrain/desert-survey/mid-basin/index.mjs';

const raw=gunzipSync(readFileSync(new URL('../../../assets/terrain/desert-survey/early-basin/juniper-valley.bin.gz',import.meta.url)));
const field=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
const track=createTrack(T,new T.Scene(),{circuitId:'desert',layout:'grand',quickArt:true});
function station(s,d){
 const p=track.sample(s);
 return [p.x+d*Math.cos(p.yaw),p.z-d*Math.sin(p.yaw)];
}
for(const low of [false,true]){
 const next=decodeBasinField(field,{low});
 const lift=(s,d)=>next.sculpt(...station(s,d),0,Math.abs(d));
 for(let s=1220;s<=2430;s+=11){
  for(const d of [-17,-8,0,8,17])assert.equal(lift(s,d),0,'the engineered verge keeps its surveyed elevation');
 }
 assert(lift(1505,-46)>6.2,'the Juniper cut has a real bed above the lower terraces');
 assert(lift(1745,49)>10.1,'the largest west wall controls the Ferry narrows silhouette');
 assert(lift(1845,29)<-4.3,'the Ferry tributary is cut into the near bank');
 assert(lift(1935,-46)>8.1,'the opposite lower basin continues as solid bedrock');
 assert(lift(2100,-139)>7.1,'the distant ridge extends beyond the original broad slope');
 assert(lift(2750,31)===0,'the Juniper survey leaves the East Valley terrain intact');
}
console.log('Juniper and Ferry retain the surveyed road from the cut crest through the recessed feeds and gravel plain.');
