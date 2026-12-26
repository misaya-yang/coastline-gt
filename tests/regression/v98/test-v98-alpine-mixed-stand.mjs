import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {alpineMixedStandSites,decodeAlpineBroadleaves} from '../../../assets/terrain/alpine-mixed-stand.mjs';

const track=createTrack(T,null,{circuitId:'alpine',layout:'grand'});
const floor=(x,z)=>25+.018*x-.021*z+.33*Math.sin(z*.07+x*.017);
const datum={near(x,z){const p=track.project(x,z);return {d:Math.hypot(p.x-x,p.z-z)};}};
const sites=alpineMixedStandSites(track,floor,datum,{},false);
const low=alpineMixedStandSites(track,floor,datum,{},true);
assert(sites.length>75&&low.length>42&&low.length<sites.length);
for(const plan of [sites,low]){
  assert.deepEqual([...new Set(plan.map(s=>s.variation))].sort(),[0,1,2]);
  assert(Math.min(...plan.map(o=>o.height))<3.7&&Math.max(...plan.map(o=>o.height))>6.5);
  assert(plan.some(o=>o.station<6975)&&plan.some(o=>o.station>7350));
  for(const [lo,hi] of [[650,1290],[2870,3690],[4490,4750],[6300,6700]]){
    assert(plan.some(o=>o.station>lo&&o.station<hi),'Sheltered alder extends beyond the return run');
  }
  for(const o of plan){
    assert(o.station<7460&&datum.near(o.x,o.z).d>track.width+11.299);
    assert(Math.abs(floor(o.x,o.z)-o.y-.14-.17*o.grade)<1e-7);
  }
}
assert.equal(alpineMixedStandSites({...track,layout:'classic'},floor,datum,{},false).length,0);
const reserved=sites[0];
assert(!alpineMixedStandSites(track,floor,datum,{rail:{...reserved,radius:5}},false)
  .some(o=>Math.hypot(o.x-reserved.x,o.z-reserved.z)<12));

function unpack(lod){
  const name=new URL(`../../../assets/terrain/alpine-biome/broadleaf-${lod}.geo.gz`,import.meta.url);
  return Uint8Array.from(gunzipSync(readFileSync(name))).buffer;
}
const detailed=decodeAlpineBroadleaves(T,unpack('near'));
const coarse=decodeAlpineBroadleaves(T,unpack('far'));
assert.throws(()=>decodeAlpineBroadleaves(T,unpack('far').slice(0,450)),/Incomplete|Invalid/);
for(let i=0;i<detailed.length;i++){
  const near=detailed[i],far=coarse[i];
  assert(far.index.count<near.index.count*.77);
  assert(far.boundingBox.max.distanceTo(near.boundingBox.max)<.83);
  assert(far.attributes.color.normalized&&near.attributes.normal.normalized);
  if(i%2===0)assert(near.boundingBox.min.y<-.20&&far.boundingBox.min.y<-.20,'The visible stems extend into the ground');
}
assert(new Set(detailed.filter((_,i)=>i%2===1).map(v=>v.index.count)).size===3);
console.log(`Alpine understory: ${sites.length}/${low.length} sheltered broadleaves and three Blender crown LODs`);
