import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';

for(const model of ['930','svj','f40','gt3','chiron','r8','amggt','gtr']){
 const car=await createCar(T,new T.Scene(),{model});
 const shell=car.root.getObjectByName(model+' | coachwork');
 const wheels=car.roadPlane.children.filter(obj=>obj.name.endsWith('steering pivot'));
 assert.equal(wheels.length,4);
 for(const wheel of wheels){
  const c=wheel.position,side=Math.sign(c.x);
  for(const body of shell.children){
   const positions=body.geometry?.attributes.position;
   if(!positions)continue;
   // The outboard wheel face should never belong to the coachwork. The inner
   // third of the hub and the surrounding fender lie outside this volume.
   let inFace=0;
   for(let i=0;i<positions.count;i++){
    const axial=(positions.getX(i)-c.x)*side;
    const radial=Math.hypot(positions.getY(i)-c.y,positions.getZ(i)-c.z);
    if(axial>.082&&axial<.21&&radial<c.y*.78)inFace++;
   }
   assert.ok(inFace<=4,`${model} ${wheel.name}: ${inFace} vertices of ${body.name} on the wheel face`);
  }
 }
 const speed=140/3.6,dt=1/120;
 car.update({x:0,y:0,z:0,yaw:0,speed},0);
 const spinning=wheels.map(wheel=>wheel.getObjectByName(wheel.name.split(' | ')[0]+' | spin'));
 car.update({x:0,y:0,z:speed*dt,yaw:0,speed},dt);
 for(const [i,wheel] of wheels.entries()){
  const period=spinning[i].rotation.x;
  assert.ok(Math.abs(period-speed*dt/wheel.position.y)<1e-5);
 }
 if(model==='amggt'){
  for(const spin of spinning){
   const spokes=spin.children.find(mesh=>mesh.material?.name==='amggt / alloy');
   const p=spokes.geometry.attributes.position;
   const faces=spokes.geometry.index.count/3;
   assert.ok(faces>2400,'the authored wheel face and rim barrel both rotate');
   assert.ok(p.count>2000,'the complete spoke mesh is present');
  }
 }
}
console.log('PASS wheel binding: eight bodies clear all four outboard wheel faces, AMG spokes follow rolling hubs');
