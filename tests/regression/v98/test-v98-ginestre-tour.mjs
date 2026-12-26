import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeGinestreTour} from '../../../assets/terrain/ginestre-tour-mesh.mjs';
import {ginestreTour,gradeGinestreTour} from '../../../assets/terrain/ginestre-tour-plan.mjs';

const grand=createTrack(T,null,{layout:'grand',circuitId:'ginestre'});
const classic=createTrack(T,null,{layout:'classic',circuitId:'ginestre'});
const groups={};
for(const which of ['shore','inland','cala']){
 const expected=ginestreTour.filter(region=>(region.bundle??(region.shared?'shore':'inland'))===which).map(region=>region.id);
 if(which==='inland')expected.push('foce');
 expected.sort();
 const totals=[];
 for(const low of [false,true]){
  const compressed=readFileSync(new URL(`../../../assets/terrain/ginestre-tour-${which}${low?'-low':''}.bin.gz`,import.meta.url));
  const data=Uint8Array.from(gunzipSync(compressed));
  const assembled=decodeGinestreTour(T,data.buffer);
  assert.deepEqual([...new Set(assembled.children.map(mesh=>mesh.userData.ginestreTourSite))].sort(),expected);
  let panes=0,painted=0;
  for(const mesh of assembled.children.filter(o=>o.name.endsWith('/ iron and timber'))){
   const {color}=mesh.geometry.attributes;
   for(let i=0;i<color.count;i++){
    const r=color.getW(i)*mesh.material.roughness;
    if(r<.25){assert.ok(r>.12);panes++;}
    else if(r>.65)painted++;
   }
   const shader={...T.ShaderLib.standard};
   mesh.material.onBeforeCompile(shader);
   assert.match(shader.fragmentShader,/roughnessFactor\s*\*=\s*vColor\.a/);
   assert.equal(mesh.material.transparent,false,'glass and timber stay in the opaque district pass');
  }
  assert.ok(panes>200&&painted>panes,'both LOD streams retain inset glazing and matte fittings');
  const instance=new T.Matrix4(),pose=new T.Vector3();
  let triangles=0,count=0,clearance=Infinity;
  for(const mesh of assembled.children){
   const {geometry}=mesh,p=geometry.getAttribute('position'),n=geometry.getAttribute('normal');
   assert.equal(p.count,n.count);
   assert.equal(n.count,geometry.getAttribute('uv').count);
   assert.ok(geometry.boundingSphere.radius>0&&Number.isFinite(geometry.boundingSphere.radius));
   triangles+=geometry.index.count/3*(mesh.isInstancedMesh?mesh.count:1);
   if(mesh.isInstancedMesh){
    count+=mesh.count;
    for(let i=0;i<mesh.count;i++){
     mesh.getMatrixAt(i,instance);pose.setFromMatrixPosition(instance);
     assert.ok(Number.isFinite(pose.x+pose.y+pose.z));
     clearance=Math.min(clearance,Math.abs(grand.project(pose.x,pose.z).lateral)-grand.width);
     if(which!=='inland')clearance=Math.min(clearance,Math.abs(classic.project(pose.x,pose.z).lateral)-classic.width);
    }
   }else{
    for(let i=0;i<p.count;i+=11){
     pose.fromBufferAttribute(p,i);
     assert.ok(Number.isFinite(pose.x+pose.y+pose.z));
     clearance=Math.min(clearance,Math.abs(grand.project(pose.x,pose.z).lateral)-grand.width);
     if(which!=='inland')clearance=Math.min(clearance,Math.abs(classic.project(pose.x,pose.z).lateral)-classic.width);
    }
   }
  }
  assert.ok(count>80,'orchard and canopy prototypes have live instances');
  assert.ok(clearance>=3.2,`${which} meshes intrude into the maintainable shoulder: ${clearance}`);
  totals.push({triangles,logical:compressed.byteLength,clearance,count});
 }
 assert.ok(totals[1].triangles<totals[0].triangles*.77&&totals[1].logical<totals[0].logical*.74);
 groups[which]=totals;
}
for(let station=65;station<grand.length;station+=48){
 const p=grand.sample(station);
 for(const shared of [false,true])assert.equal(gradeGinestreTour(p.x,p.z,p.y,grand.width+3,grand.width,shared),p.y);
}
console.log('PASS coastal districts, both layouts, geometry/road clearance and low LOD',groups);
