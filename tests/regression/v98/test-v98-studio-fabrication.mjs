import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {decodeFabrication} from '../../../assets/lighting/studio/fabrication.mjs';

async function load(tier){
  const url=new URL(`../../../assets/lighting/studio/fabrication${tier}.bin.gz`,import.meta.url);
  const packed=await readFile(url),data=gunzipSync(packed);
  return {size:packed.byteLength,data:data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)};
}

const full=await load(''),compact=await load('-low');
const tests=[[full,115000],[compact,68000]];
const counts=[];
for(const [{size,data},budget] of tests){
  assert.ok(size<budget,'The optional hall stays within the existing showroom transfer budget');
  assert.throws(()=>decodeFabrication(T,data.slice(0,-1)),/Invalid studio batch counts/);
  const hall=decodeFabrication(T,data);
  assert.equal(hall.children.length,4);
  assert.equal(hall.rotation.y,.27);
  const shadow=hall.children.find(item=>item.material.name==='Footprint occlusion');
  assert.ok(shadow.material.transparent&&!shadow.material.depthWrite);
  const alpha=shadow.geometry.getAttribute('color');
  assert.equal(alpha.itemSize,4);
  assert.ok(alpha.array.some((value,i)=>i%4===3&&value>80));
  assert.ok(alpha.array.some((value,i)=>i%4===3&&value===0));
  let triangles=0;
  for(const {geometry} of hall.children){
    triangles+=geometry.index.count/3;
    const pos=geometry.getAttribute('position');
    assert.equal(pos.count,geometry.getAttribute('normal').count);
    for(let v=0;v<pos.count;v++){
      const x=pos.getX(v),y=pos.getY(v),z=pos.getZ(v);
      assert.ok(Math.abs(x)<15.7&&Math.abs(z)<16.5&&y>=-.09&&y<8.4);
      assert.ok(y>6.6||Math.max(Math.abs(x),Math.abs(z))>12.8,
        'Fixed fixtures stay outside the camera orbit and car placement');
    }
  }
  assert.ok(triangles>3800&&triangles<11_000);
  counts.push(triangles);
}
assert.ok(counts[1]<.7*counts[0],'The compact tier has materially fewer triangles');
console.log('Four batched finishes, grounded peripheral fixtures and reduced mobile fabrication.',counts);
