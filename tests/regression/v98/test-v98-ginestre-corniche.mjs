import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {cornicheRunoff} from '../../../assets/terrain/ginestre-runoff.mjs';
import {buildWaterField} from '../../../src/weather/water-film.mjs';
import {celestialDirection} from '../../../assets/lighting/sky/registered-light.mjs';

// The same down-grade with and without two feeder slopes. Only the
// gully should collect water from both banks. The road margin is dry.
const axis=Array.from({length:25},(_,i)=>5*(i-12));
const setback=new Float32Array(25*25).fill(80);
const watershed=h=>{
 const pos=new Float32Array(axis.flatMap(z=>axis.flatMap(x=>[x,200-.21*z+h*Math.abs(x),z])));
 return cornicheRunoff(axis,axis,pos,setback);
};
const foot=25*12+12,plane=watershed(0),gully=watershed(.65);
assert(gully[2*foot]>plane[2*foot]*4);
assert(plane[2*foot+1]===0&&gully[2*foot+1]>175);
setback[foot]=6;
assert.deepEqual([...watershed(.65).slice(2*foot,2*foot+2)],[0,0]);

for(const layout of ['classic','grand']){
 const scene=new T.Scene(),track=createTrack(T,scene,{quickArt:true,circuitId:'ginestre',layout});
 const {position:p,uv}=track.root.getObjectByName('Reflective gypsum-white paint and dotted grit').geometry.attributes;
 const sides=[0,0];
 for(let i=0;i<p.count;i+=2){
  const s=uv.getY(i)/1.5;
  if(s<45||s>track.length-45)continue;
  const road=track.sample(s);
  const dx=(p.getX(i)+p.getX(i+1))*.5-road.x;
  const dz=(p.getZ(i)+p.getZ(i+1))*.5-road.z;
  const r=Math.hypot(dx,dz);
  if(r<1)continue; // dashed centre
  assert(Math.abs(r-3.78)<.026,'the SP24 edge must leave a broad paved refuge on both sides at '+s);
  sides[dx*Math.cos(road.yaw)-dz*Math.sin(road.yaw)>0?1:0]++;
 }
 assert(sides.every(n=>n>=track.length/3));
 assert.equal(track.width,6.2);
 for(const low of [true,false]){
  const film=buildWaterField(track,{low});
  function flow(x){
   let sum=0,n=0;
   for(let s=0;s<track.length;s+=3)for(const side of [-1,1]){
    sum+=film.sample(s,side*x,[])[3];n++;
   }
   return sum/n;
  }
  const margin=Math.max(flow(1.8),flow(3.78),flow(4.03));
  assert(Math.min(flow(1.1),flow(2.66))>margin+.22,'rain runoff should follow the two wheel paths within each lane');
 }
}
const plates=new URL('../../../assets/lighting/sky/',import.meta.url);
const {ginestre:sky}=JSON.parse(await readFile(new URL('CELESTIAL.json',plates)));
assert(celestialDirection('ginestre')[1]>.45);
for(const plate of [sky,sky.low]){
 const bytes=await readFile(new URL(plate.file,plates));
 assert.equal(bytes.toString('ascii',12,16),'VP8L','retain independent RGB samples in the coastal sky probe');
}
console.log('Corniche driving lanes, paved safety margins and marine lighting verified');
