import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {decodeSurvey} from '../../../assets/terrain/mesa-survey/survey.mjs';
import {decodeApron} from '../../../assets/terrain/mesa-survey/apron.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {buildField} from '../../../src/world/mesa/field.mjs';
import {bakeMesaDrainage} from '../../../src/world/mesa/drainage.mjs';
import {daylight} from '../../../src/world/mesa/indirect.mjs';

function unpack(name){
 const bytes=gunzipSync(readFileSync(new URL('../../../assets/terrain/mesa-survey/fruita-'+name+'.bin.gz',import.meta.url)));
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const survey=decodeSurvey(unpack('dem')),raw=unpack('apron');
const track=createTrack(T,new T.Scene(),{circuitId:'desert',quickArt:true});
const sun=new T.Vector3(...daylight.dir);
const first=buildField(T,track,survey,sun,[]);
assert.throws(()=>decodeApron(raw.slice(0,-1)),/dimensions/);
assert.throws(()=>decodeApron(new ArrayBuffer(14)),/header/);
const apron=survey.apron=decodeApron(raw);
assert.equal(apron.sample(-1100,945),0);
assert.equal(apron.sample(41,-725),0);
const world=buildField(T,track,survey,sun,[]);
assert.equal(world.apron,apron);
for(let s=0;s<track.length;s+=5){
 const p=track.sample(s);
 for(const d of [-18,-8.5,0,8.5,18]){
  const x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
  assert.equal(world.ground(x,z),first.ground(x,z),'keep the graded course and rock seats');
 }
}
// The changed mesh and the texture share the same sign at the two visible
// fan systems, independent of camera, weather and selected detail tier.
for(const [x0,z0] of [[-650,593],[-596,-264]]){
 let hollows=0,spurs=0,tilted=0,sky=0;
 for(let z=z0;z<z0+105;z++)for(let x=x0;x<x0+174;x++){
  const delta=world.ground(x,z)-first.ground(x,z),rise=apron.sample(x,z);
  const i=4*(x-apron.x+(z-apron.z)*apron.width);
  if(apron.rgba[i+3]<120)continue;
  if(delta<-.4&&rise<-.4)hollows++;
  if(delta>.24&&rise>.24)spurs++;
  if(Math.abs(world.lightBoundary(x,z)-first.lightBoundary(x,z))>.18)sky++;
  if(Math.hypot(apron.rgba[i]-128,apron.rgba[i+1]-128)>46)tilted++;
 }
 console.log('Fruita hillside',x0,z0,{hollows,spurs,tilted,sky});
 assert(hollows>160&&spurs>130&&tilted>480&&sky>280);
}
for(const low of [true,false]){
 const {texture,bounds,window,relief}=bakeMesaDrainage(T,world,low);
 const {width,height,data}=texture.image;
 assert.equal(data.length,4*width*height);
 assert.equal(window.w*height,apron.height);
 assert(Math.round(window.z*height)-apron.height>=24);
 assert.equal((apron.x-relief.x)*relief.z,.5/width);
 assert.equal((apron.z-relief.y)*relief.w,.5/height);
 assert(Math.abs(bounds.z*width-1/(low?4.2:2.7))<1e-7);
 assert(data.subarray(0,apron.rgba.length).every((byte,i)=>byte===apron.rgba[i]));
 assert(data.subarray(4*width*Math.round(window.z*height)).some(v=>v>70),'keep the local runoff channels');
 texture.dispose();
}
