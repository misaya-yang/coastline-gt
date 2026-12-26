import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {buildWaterField} from '../../../src/weather/water-film.mjs';
import {swaleMesh,bankPlants} from '../../../assets/track/asphalt/swale.mjs';

const bytes=Uint8Array.from(readFileSync(new URL('../../../assets/track/asphalt/alder-swale.bin',import.meta.url))).buffer;
const g=swaleMesh(T,bytes);
g.computeBoundingBox();
assert(g.boundingBox.min.y<-.02&&g.boundingBox.max.y>.23&&g.boundingBox.max.y<.65);
assert.throws(()=>swaleMesh(T,bytes.slice(0,-1)),/Invalid Alder/);
const oldFetch=globalThis.fetch;
try{
 globalThis.fetch=async()=>new Response(bytes);
 for(const layout of ['classic','grand']){
  const t=createTrack(T,new T.Scene(),{circuitId:'forest',layout,quickArt:true});
  assert.equal(t.width,6.2);
  const water=buildWaterField(t,{low:false});
  function flow(x){
   let sum=0,n=0;
   for(let s=0;s<t.length;s+=4)for(const side of [-1,1]){
    sum+=water.sample(s,x*side,[])[3];n++;
   }
   return sum/n;
  }
  assert(Math.min(flow(.97),flow(2.57))>flow(4.13)+.17);
  const bank=await bankPlants(T,t);
  const root=new T.Group();
  let n=0;
  for(let s=0;s<t.length;s+=60){
   bank(root,s,Math.min(s+60,t.length),t.sample(s+30),(u,side,x,z)=>{
    const q=t.project(x,z);
    assert(Math.sign(q.lateral)===side&&Math.abs(q.lateral)>t.width+.72);
    if(layout==='grand')assert(Math.abs(q.s-4384)>48.5,'no sprouting on the truss deck');
    n++;
    return t.surfaceY(q.s,q.lateral);
   });
  }
  assert(n>t.length*.5&&n<t.length*2.5);
  assert(root.children.every(l=>l.isLOD&&l.levels[0].object.geometry===root.children[0].levels[0].object.geometry));
 }
}finally{globalThis.fetch=oldFetch;}
console.log('Alder / bank-only vegetation, recovery margin, bridge openings and tyre-water alignment pass.');
