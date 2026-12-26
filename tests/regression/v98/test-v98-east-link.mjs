import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {buildWaterField} from '../../../src/weather/water-film.mjs';
import {decodeMeridianWorks} from '../../../assets/terrain/port-industrial/works.mjs';

for(const layout of ['classic','grand']){
 const t=createTrack(T,new T.Scene(),{circuitId:'city',layout,quickArt:true});
 assert.equal(t.width,6.2);
 const {uv}=t.root.getObjectByName('Reflective gypsum-white paint and dotted grit').geometry.attributes;
 assert(Math.abs(Math.abs(uv.getX(2)+uv.getX(3))/3-4.03)<.01,'4.03 m freight lanes with a sealed recovery margin');
 const curb=t.root.getObjectByName('Meridian / freight viaduct edge beams');
 const p=curb.geometry.attributes.position;
 for(let i=0;i<p.count;i+=9){
  const q=t.project(p.getX(i),p.getZ(i));
  assert(t.hasRail(q.s,Math.sign(q.lateral))&&Math.abs(q.lateral)>7.81,'behind the folded steel contact face');
 }
 for(const low of [true,false]){
  const water=buildWaterField(t,{low}),wet=d=>{
   let a=0,n=0;
   for(let s=0;s<t.length;s+=4)for(const sign of [-1,1]){a+=water.sample(s,d*sign,[])[3];n++;}
   return a/n;
  };
  assert(Math.min(wet(1.13),wet(2.91))>wet(4.13)+.17,'rain water follows the corrected wheel tracks');
 }
 if(layout!=='grand')continue;
 const lights=t.root.getObjectByName('Meridian / cantilever luminaires on the tidal cut').geometry.attributes.position;
 for(let i=0;i<lights.count;i+=88){
  const q=t.project(lights.getX(i),lights.getZ(i));
  assert(t.hasRail(q.s,Math.sign(q.lateral))&&Math.abs(q.lateral)>8,'mast on a raised concrete section');
 }
 for(const detail of ['near','far'])for(const sign of [-1,1]){
  const name='works-east-link-'+(sign>0?'north':'south')+'-'+detail+'.bin.gz';
  const raw=gunzipSync(readFileSync(new URL('../../../assets/terrain/port-industrial/'+name,import.meta.url)));
  const parts=decodeMeridianWorks(T,Uint8Array.from(raw).buffer);
  let min=30,max=-30;
  for(const {g} of parts){
   const p=g.attributes.position;
   const check=v=>{
    const q=t.project(v.x,v.z);
    if(Math.abs(q.lateral)<8){
     const clear=v.y-q.y;
     assert(clear>6.5||clear<-.29,JSON.stringify({name,clear,s:q.s,d:q.lateral}));
    }
    min=Math.min(min,v.y);max=Math.max(max,v.y);
   };
   const a=new T.Vector3(),b=a.clone(),c=a.clone(),origin=new T.Vector3(843+sign*4.4,16,158+sign*20);
   for(let j=0;j<g.index.count;j+=3){
    for(const [i,v] of [a,b,c].entries())v.fromBufferAttribute(p,g.index.getX(j+i)).add(origin);
    check(a);check(b);check(c);check(a.add(b).add(c).multiplyScalar(1/3));
   }
  }
  assert(min<-2&&max>36,'footing below grade, tied crown above the deck');
 }
}
console.log('Both Meridian layouts, arches, safety envelopes and wet wheel paths verified');
