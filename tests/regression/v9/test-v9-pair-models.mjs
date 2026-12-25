import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
const t=process.performance||performance;
for(const id of ['r8','amggt']){
  const {loadCar}=await import('../../../assets/cars/'+id+'/loader.mjs'),{default:meta}=await import('../../../assets/cars/'+id+'/meta.mjs');
  assert.match(meta.source.license,/CC-BY-4\.0/);const a=await loadCar(T,{}),b=await loadCar(T,{progressive:true});
  assert.equal(a.footprint.model,id);assert.equal(a.corners.length,4);assert.equal(a.brakes.length,1);assert.ok(a.reverse[0].emissive);assert.notEqual(a.brakes[0],b.brakes[0]);
  const shell=new T.Group();a.mount('body',shell);const clone=new T.Group();b.mount('body',clone);assert.equal(shell.children[0].geometry,clone.children[0].geometry);
  assert.ok(shell.children.length>=7);const bounds=new T.Box3().setFromObject(shell),dim=bounds.getSize(new T.Vector3());assert.ok(dim.z>4.3&&dim.z<4.65&&dim.y>1&&dim.y<1.36,id+' physical shell scale');
  for(const c of a.corners){
   const wheel=new T.Group(),caliper=new T.Group();a.mount(c.id,wheel);a.mountCaliper(c,caliper);
   assert.ok(wheel.children.length>=2&&caliper.children.length>0);assert.ok(wheel.children.some(m=>m.material.name.endsWith(' / tyre')));assert.ok(caliper.children.some(m=>m.material.name.endsWith(' / caliper')));
   let tire=wheel.children.find(m=>m.material.name.endsWith(' / tyre'));
   let tb=tire.geometry.boundingBox;assert.ok(Math.abs((tb.max.y-tb.min.y)*.5-c.r)<.012);assert.ok(Math.abs(c.xyz[1]-c.r)<.015);assert.ok(Math.abs(c.xyz[2])>1.26);assert.ok(Math.abs(c.xyz[0])>.7&&Math.abs(c.xyz[0])<1); const plain=new T.Box3().setFromObject(wheel);wheel.rotation.x=1.77;const rolled=new T.Box3().setFromObject(wheel);assert.ok(Math.abs(rolled.getCenter(new T.Vector3()).length()-plain.getCenter(new T.Vector3()).length())<.05);assert.equal(caliper.rotation.x,0);
  }
  const mats=new Set(meta.entries.map(q=>q[1]));for(const mat of ['coat','glass','alloy','tyre','caliper','stop','reverse'])assert.ok(mats.has(mat),id+' '+mat);
  const tri=meta.entries.reduce((s,r)=>s+r[5]/3,0);console.log(id,tri+' tri',meta.entries.length+' batches',JSON.stringify(dim),meta.corners);
}
// The direct kits above confirm asset data. The following must pass through the public game rig
// once both dynamic imports are integrated into car.mjs, not just through the builder.
const {createCar}=await import('../../../src/vehicles/car.mjs');
for(const id of ['r8','amggt']){
 const c=await createCar(T,new T.Scene(),{model:id});const visit=f=>{const rows=[];c.root.traverse(o=>{if(f(o))rows.push(o)});return rows;};
 const brake=visit(o=>o.isMesh && o.material.name===id+' / stop')[0],rev=visit(o=>o.isMesh&&o.material.name===id+' / reverse')[0];
 assert.ok(brake&&rev,id+' must use its licensed model, not a placeholder');
 const front=visit(o=>o.name.startsWith('front | ')&&o.name.endsWith('steering pivot')),rear=visit(o=>o.name.startsWith('rear | ')&&o.name.endsWith('steering pivot'));
 const spin=visit(o=>o.name.endsWith(' | spin')),fixed=visit(o=>o.name.endsWith(' | stationary caliper'));assert.equal(spin.length,4);assert.equal(fixed.length,4);
 function tick(i,{steer=.25,brake=0,gear=2}={}){c.update({x:0,y:0,z:i*.20,yaw:0,steer,brake,braking:brake,speed:12,gear,surface:'asphalt'},1/60);}
 for(let i=1;i<=60;i++)tick(i);assert.ok(front.every(o=>Math.abs(o.rotation.y)>.10));assert.ok(rear.every(o=>o.rotation.y===0));assert.ok(spin.every(o=>Math.abs(o.rotation.x)>.05));assert.ok(fixed.every(o=>o.rotation.x===0));const base=brake.material.emissiveIntensity;
 for(let i=61;i<94;i++)tick(i,{brake:1});assert.ok(brake.material.emissiveIntensity>base+1);assert.equal(rev.material.emissiveIntensity,0);
 tick(94,{gear:-1});assert.ok(rev.material.emissiveIntensity>1);tick(95);assert.equal(rev.material.emissiveIntensity,0);
 console.log('PASS: actual '+id+' steering, independent spin, static brake castings, braking and reverse.');
}
