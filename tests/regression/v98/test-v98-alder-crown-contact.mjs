import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {alderClassicRelief,alderClassicField,growAlderClassicRegrowth} from '../../../assets/terrain/alder-classic-regrowth.mjs';
import {decodeAlderHemlocks} from '../../../assets/terrain/woodland-v98/alder-hemlocks.mjs';
import {decodeVineMaple} from '../../../assets/terrain/woodland-v98/vine-maple.mjs';
import {alderSkirtSites} from '../../../assets/terrain/woodland-v98/forest-skirts.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';

async function mesh(name){
 const b=gunzipSync(await readFile(new URL('../../../assets/terrain/woodland-v98/'+name+'.bin.gz',import.meta.url)));
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
for(const tier of ['near','mid','far']){
 const forms=decodeAlderHemlocks(T,await mesh('east-fork-conifers-'+tier));
 for(const [wood,leaf] of forms){
  const p=wood.attributes.position;
  for(let i=0;i<p.count;i++)if(p.getY(i)<.096){
   assert.ok(Math.hypot(p.getX(i),p.getZ(i))<.058,'no stilt roots protruding past the continuous trunk flare');
  }
  const uv=leaf.attributes.uv,idx=leaf.index.array;
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],c=idx[i+2];
   const area=(uv.getX(a)-uv.getX(b))*(uv.getY(c)-uv.getY(b))-
    (uv.getX(c)-uv.getX(b))*(uv.getY(a)-uv.getY(b));
   assert.ok(Math.abs(area)>.0001,'a solid bough may not sample one green pixel');
  }
 }
}
for(const name of ['cedar-creek-maple','vine-maple'])for(const tier of ['high','low']){
 const [,leaf]=decodeVineMaple(T,await mesh(name+'-'+tier));
 const {uv}=leaf.attributes;
 assert.equal(new Set(Array.from({length:uv.count},(_,i)=>Math.floor(uv.getX(i)*4))).size,4);
}
const track=createTrack(T,null,{circuitId:'forest',layout:'classic',quickArt:true});
const ground=createTerrain(T,new T.Scene(),track,{quickArt:true}).renderedGroundY;
const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
assert.equal(alderClassicRelief(124,-295,24),0);
assert.ok(alderClassicRelief(124,-295,55)>5);
assert.ok(alderClassicField(154,-312).wash>.85&&alderClassicRelief(154,-312,55)===0);
for(const low of [false,true]){
 const trees={conifers:[],riparian:[],ridge:[]};
 growAlderClassicRegrowth(track,trees,ground,low);
 const stems=Object.values(trees).flat();
 assert.ok(stems.some(p=>p.height>24)&&stems.some(p=>p.height<8));
 assert.ok(stems.every(p=>p.y<ground(p.x,p.z)&&Math.abs(p.lateral)>track.width+6));
 const beds=alderSkirtSites(track,ground,datum,null,stems,low);
 for(const plants of Object.values(beds)){
  assert.ok(plants.length>0);
  assert.ok(plants.every(p=>p.d>track.width+3.5+p.scale&&p.y<ground(p.x,p.z)));
 }
}
console.log('Alder tiered stem contact, crown atlas area and classic shoulder clearance PASS.');
