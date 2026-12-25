import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {field,source} from '../../../tools/mesa-survey/game-surface.mjs';
import {decodeBeds,mountSouthernBeds} from '../../../src/world/mesa/southern-beds.mjs';
const raw=gunzipSync(readFileSync(new URL('mesa-survey/southern-beds.bin.gz',source)));
const beds=decodeBeds(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
assert.throws(()=>decodeBeds(raw.buffer.slice(0,20)),/Invalid/);
let contacts=0,nearest=Infinity;
for(const points of beds){
 let highest=-Infinity;
 for(let k=0;k<points.length;k+=24){
  let support=Infinity;
  for(let j=0;j<24;j+=3){
   const x=points[k+j],z=points[k+j+2];
   const above=points[k+j+1]-field.ground(x,z);
   highest=Math.max(highest,above);support=Math.min(support,above);
   nearest=Math.min(field.near(x,z)?.d??122,nearest);
  }
  assert(support<=0,'a complete vertical section floats above the apron');
  contacts++;
 }
 assert(highest>0,'buried geometry');
}
assert(nearest>15&&contacts>1000);
const group=new T.Group(),mat=new T.MeshStandardMaterial();
mountSouthernBeds(T,group,mat,field,beds);
for(const mesh of group.children){
 const g=mesh.geometry;
 assert.equal(g.attributes.position.count,g.attributes.mesaLight.count);
 assert.equal(g.attributes.mesaLight.itemSize,3);
 assert.equal(g.attributes.mesaRange.count,g.attributes.normal.count);
 assert(mesh.userData.mesaDetail&&mesh.receiveShadow&&mesh.material===mat);
 assert(g.index.array instanceof Uint16Array);
}
console.log('Supported sandstone sections',contacts,'minimum road offset',nearest);
