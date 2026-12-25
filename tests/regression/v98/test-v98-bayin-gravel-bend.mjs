import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {bayinAlluvium} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
import {bayinGravelBend,gravelBendFragments,gravelBendSward} from '../../../assets/terrain/bayin-gravel-bend.mjs';

const bytes=gunzipSync(await readFile(new URL('../../../assets/terrain/bayin/tianshan-field.bin.gz',import.meta.url)));
const track=createTrack(T,null,{circuitId:'bayin',layout:'grand',quickArt:true});
const sample=decodeBayinField(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
sample.measuredDrainage=true;
const landscape=bayinAlluvium(track,sample),profile={};
const direct=(x,z)=>bayinGravelBend(x,z,1,{});
sample.alluvium=landscape;
const enhanced=createTerrain(T,new T.Scene(),track,{quickArt:true});
enhanced.groundY.setSurvey(sample);
sample.alluvium=(x,z,y,d,reuse)=>{
 const out=landscape(x,z,y,d,reuse);
 const t=Math.max(0,Math.min(1,(d-track.width-23)/19));
 out.delta-=bayinGravelBend(x,z,t*t*(3-2*t),profile).delta;
 return out;
};
const old=createTerrain(T,new T.Scene(),track,{quickArt:true});
old.groundY.setSurvey(sample);
const ground=enhanced.renderedGroundY,before=old.renderedGroundY;
assert(ground(621,-786)-before(621,-786)< -4.2,'the existing triangles gain an eroded thalweg');
assert(ground(589,-778)-before(589,-778)>2.2,'the side of the outlet gains an alluvial lobe');
assert(direct(605,-802).sod>.53,'the thin sward follows the damp edge, outside the active gravel');
for(let x=550;x<728;x+=4)for(let z=-878;z<-708;z+=4){
 const {shale,gravel,seep,sod}=direct(x,z);
 assert([shale,gravel,seep,sod].every(v=>v>=0&&v<=1),'byte-packed material weights remain normalized');
}
for(let s=5515;s<5715;s+=6){
 const p=track.sample(s);
 for(const d of [-track.width-4,0,track.width+4]){
  const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
  assert.equal(ground(x,z),before(x,z),'the travelled surface and both shoulders keep their surveyed grade');
 }
}
for(const [x,z] of [[601,-672],[745,-923],[440,-745],[665,-688]])assert.equal(ground(x,z),before(x,z));
for(const low of [false,true]){
 const rocks=gravelBendFragments(track,ground,low),grass=gravelBendSward(track,ground,low);
 assert(rocks.length>=8&&rocks.length<=(low?11:23));
 assert(grass.length>=5&&grass.length<=(low?14:30));
 assert(rocks.filter(row=>row.large).length<=(low?0:3));
 for(const row of [...rocks,...grass])assert(Math.abs(row.d)>track.width+23&&row.y<ground(row.x,row.z));
}
const classic={...track,layout:'classic'};
assert.deepEqual(gravelBendFragments(classic,ground),[]);
assert.deepEqual(gravelBendSward(classic,ground),[]);
console.log('Bayanbulak gravel bend remains grounded with separate clay, gravel fan and short sward.');
