import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {bayinRiverFrame} from '../../../assets/track/routes.mjs';
import {bayinAlluvium,bayinPools,bayinPoolSpan} from '../../../assets/terrain/bayin-alluvium.mjs';
import {planBayinFlock} from '../../../assets/terrain/bayin-flock.mjs';
import {decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';

function asset(file){
 const bytes=gunzipSync(readFileSync(new URL('../../../assets/terrain/bayin/'+file,import.meta.url)));
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
}

for(const low of [false,true]){
 const suffix=low?'-lo':'';
 const graze=decodeCoastalGeometry(T,asset(`sheep-graze${suffix}.geo.gz`));
 const watch=decodeCoastalGeometry(T,asset(`sheep-watch${suffix}.geo.gz`));
 assert(graze.boundingBox.min.y<.003&&graze.boundingBox.min.y>=0);
 assert(watch.boundingBox.max.y>graze.boundingBox.max.y+.13);
 assert(graze.boundingBox.max.z>watch.boundingBox.max.z+.095);
 assert(graze.index.count/3< (low?1250:1900));
 assert(watch.index.count/3< (low?1250:1900));
}

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'bayin',quickArt:true,layout:'grand'});
const terrain=createTerrain(T,scene,track);
const ground=terrain.renderedGroundY;
const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
const field=decodeBayinField(asset('tianshan-field.bin.gz'));
field.measuredDrainage=true;
field.alluvium=bayinAlluvium(track,field);
terrain.groundY.setSurvey(field);
const flock=planBayinFlock(T,track,datum,ground);
const low=planBayinFlock(T,track,datum,ground,{low:true});
assert(flock.length>25&&flock.length<50,`expected a multi-group flock, saw ${flock.length} animals`);
assert(low.length>=15&&low.length<flock.length);
assert(low.every(p=>flock.some(q=>p.matrix.equals(q.matrix))),
 'low quality retains a subset of the high quality flock in identical positions');
assert(new Set(flock.map(p=>p.pose)).size===2);
assert(new Set(flock.map(p=>p.tint)).size>=4&&flock.some(p=>p.size<.78));
assert(flock.every(p=>p.s>2300&&p.s<2650),'the main flock lives at the long-line east bends');
assert(flock.filter(p=>p.offset<0&&p.s>2520).length>=6,
 'the outer grassland remains visible from the hood after the first flock passes the window');
const river=bayinRiverFrame(track);
for(const sheep of flock){
 for(const [x,z] of [[-.161,.378],[.155,.423],[-.168,-.448],[.172,-.462]]){
  const hoof=new T.Vector3(x,.002,z).applyMatrix4(sheep.matrix);
  const gap=hoof.y-ground(hoof.x,hoof.z);
  assert(gap>=-.044&&gap<.010,'each hoof rests on the rendered grass');
  assert(datum.near(hoof.x,hoof.z).d>track.width+7);
  const water=river.at(hoof.x,hoof.z);
  assert(Math.abs(water.u)>713||Math.abs(water.d)>water.width+4);
  assert(!bayinPools.some(pool=>bayinPoolSpan(pool,hoof.x,hoof.z)<1.14&&hoof.y<pool.y+.40));
 }
}
assert.deepEqual(planBayinFlock(T,{layout:'classic'},datum,ground),[]);
await terrain.scansReady;
console.log(`Bayin grand / ${flock.length} sheep with terrain contact, ${low.length} low-grade instances, no classic placements.`);
