import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {decodeWatershed,buildWatershed} from '../../../assets/terrain/bayin-outer-range.mjs';

const packed=gunzipSync(readFileSync(new URL('../../../assets/terrain/bayin/outer-range.bin.gz',import.meta.url)));
const bytes=packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength);
const field=decodeWatershed(bytes);
assert.throws(()=>decodeWatershed(bytes.slice(0,-4)));
const high=buildWatershed(T,field,false),eco=buildWatershed(T,field,true);
assert.equal(high.children.length,12);
let highFaces=0,ecoFaces=0;
for(const [i,mesh] of high.children.entries()){
  const g=mesh.geometry;
  highFaces+=g.index.count/3;
  ecoFaces+=eco.children[i].geometry.index.count/3;
  const q=new T.Vector3();
  for(const k of g.index.array){
    q.fromBufferAttribute(g.attributes.position,k);
    assert(g.boundingBox.containsPoint(q));
    assert(g.boundingSphere.containsPoint(q));
    assert(Math.hypot(q.x,q.z)>1359);
    assert(g.attributes.normal.getY(k)>0);
    assert(Math.abs(q.y)<430);
  }
}
assert.equal(ecoFaces*4,highFaces);
// From the floodplain crest, an open pass must separate the two drainage
// divides. A uniform wall, folded seam or inverted winding fails this check.
for(const group of [high,eco]){
  group.updateMatrixWorld();
  // At the southern pass, the broad radial mesh used to occlude the
  // detailed local hills well before the end of the measured catchment.
  const camera=new T.Vector3(-185.54,74.39,-777.99);
  const nearDivide=new T.Vector3(-1064,145,-1667).sub(camera);
  const clear=new T.Raycaster(camera,nearDivide.clone().normalize(),0,nearDivide.length()*.84);
  assert.equal(clear.intersectObject(group,true).length,0,'Keep the near survey in front of the coarse extension');
  const ridge=angle=>{
    const q=angle*Math.PI/180;
    for(let h=.21;h>=.001;h-=.002){
      const ray=new T.Raycaster(new T.Vector3(368,40,844),new T.Vector3(Math.sin(q),h,Math.cos(q)).normalize());
      if(ray.intersectObject(group,true).length)return h;
    }
    return 0;
  };
  const section=[46,53,64,79,98,109].map(ridge);
  assert(Math.max(...section)>.025);
  assert(Math.max(...section)-Math.min(...section)>.023);
}
console.log('Continuous outer watershed with twelve independent bounds and matched tiers',highFaces,ecoFaces);
