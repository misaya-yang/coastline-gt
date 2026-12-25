import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {decodeGinestreTour} from '../../../assets/terrain/ginestre-tour-mesh.mjs';
import {valloneCascine} from '../../../assets/terrain/ginestre-vallone-plan.mjs';

const assets=new URL('../../../assets/terrain/',import.meta.url);
assert.ok(valloneCascine.reach[1]-valloneCascine.reach[0]>=1100);
assert.deepEqual([...new Set(valloneCascine.houses.map(site=>site[6]))].sort(),
 ['ballatoio','cantina','casale','doppia','intonaco']);
for(const name of ['roof-albedo','roof-normal','roof-rough']){
 const bytes=readFileSync(new URL(`ginestre-vallone/${name}.webp`,assets));
 assert.equal(bytes.toString('ascii',8,12),'WEBP');
}

function read(filename){
 const bytes=Uint8Array.from(gunzipSync(readFileSync(new URL(filename,assets))));
 return decodeGinestreTour(T,bytes.buffer);
}
for(const low of [false,true]){
 const suffix=low?'-low':'';
 const shared=read(`ginestre-tour-shore${suffix}.bin.gz`);
 assert.ok(shared.children.every(mesh=>mesh.userData.ginestreTourSite!=='vallone'));
 const inland=read(`ginestre-tour-inland${suffix}.bin.gz`);
 const sites=inland.children.filter(mesh=>mesh.userData.ginestreTourSite==='vallone');
 for(const surface of ['limewash PBR','scanned roof pans']){
  const meshes=sites.filter(mesh=>mesh.name.endsWith(surface));
  assert.equal(meshes.length,3,`${surface} is drawn in three separate terrain cells`);
  for(const mesh of meshes){
   const {geometry}=mesh,uv=geometry.getAttribute('uv');
   assert.ok(geometry.index.count>300&&uv.count===geometry.getAttribute('position').count);
   assert.ok(uv.array.every(Number.isFinite),'metre-scaled material coordinates');
  }
 }
}
console.log('PASS Ginestre Vallone building families, scanned materials and separate detail batches');
