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
for(const which of ['shore','inland','cala','foce-classic','foce-grand']){
 const expected=ginestreTour.filter(region=>(region.bundle??(region.shared?'shore':'inland'))===which).map(region=>region.id);
 if(which==='inland'||which.startsWith('foce-'))expected.push('foce');
 expected.sort();
 const totals=[];
 for(const low of [false,true]){
  const compressed=readFileSync(new URL(`../../../assets/terrain/ginestre-tour-${which}${low?'-low':''}.bin.gz`,import.meta.url));
  const data=Uint8Array.from(gunzipSync(compressed));
  const assembled=decodeGinestreTour(T,data.buffer);
  assert.deepEqual([...new Set(assembled.children.map(mesh=>mesh.userData.ginestreTourSite))].sort(),expected);
  if(which==='shore'){
   const foce=assembled.children.filter(o=>o.userData.ginestreTourSite==='foce'&&!o.isInstancedMesh);
   const roof=foce.filter(o=>o.name.endsWith('scanned roof pans'));
   const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
   function height(x,z){
    ray.ray.origin.set(x,80,z);
    return ray.intersectObjects(roof,false)[0]?.point.y;
   }
   assert.ok(height(-242,-292)-height(-230,-281)>2.8,
    'the harbour gallery rises one storey above the external-stair house on both layouts');
   const [x,z,w,d,az]=ginestreTour.find(t=>t.id==='foce').houses.find(t=>t[0]===-242&&t[1]===-292);
   const c=Math.cos(az),s=Math.sin(az),v=-d*.5-2;
   ray.ray.direction.set(-s,0,c);
   function front(u){
    ray.ray.origin.set(x+c*u-s*v,7.6,z+s*u+c*v);
    return ray.intersectObjects(foce,false)[0];
   }
   const door=front(.22),pier=front(w/6);
   assert.ok(door.object.name.endsWith('iron and timber')&&pier.object.name.endsWith('limewash PBR'));
   assert.ok(door.distance-pier.distance>1.3,'a walkable recess separates the arcade from its inner doors');
  }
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
