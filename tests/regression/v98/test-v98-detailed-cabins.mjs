import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadF40} from '../../../assets/cars/f40/loader.mjs';
import {loadCar as loadChiron} from '../../../assets/cars/chiron/loader.mjs';

for(const [load,radius,eye,windshieldZ] of [
 [loadF40,.172,[.332,.924,.028],.7385],
 [loadChiron,.151,[.39,.986,-.02],.8566]
]){
 const car=await load(T),body=new T.Group();
 car.mount('body',body);body.updateMatrixWorld(true);
 const wheel=body.getObjectByName('driver-steering-wheel');
 assert.equal(wheel.rotation.z,0);
 assert.equal(wheel.userData.gripRadius,radius);
 assert.ok(wheel.children.filter(o=>o.isMesh).length>=3,'Rim, hub and detail move together');
 const left=wheel.getObjectByName('steering-grip-left');
 const right=wheel.getObjectByName('steering-grip-right');
 assert.equal(left.position.x,radius);
 assert.equal(right.position.x,-radius);
 const position=new T.Vector3();
 const neutral=left.getWorldPosition(position).clone();
 const hub=wheel.getWorldPosition(position).clone();
 wheel.rotation.z=-Math.PI/3;
 assert.ok(left.getWorldPosition(position).distanceTo(neutral)>.9*radius);
 assert.ok(wheel.getWorldPosition(position).distanceTo(hub)<1e-7);

 const glass=new T.Raycaster(new T.Vector3(...eye),new T.Vector3(0,0,1));
 const firstGlass=glass.intersectObject(body,true).find(({object})=>object.material.transparent);
 assert.ok(Math.abs(firstGlass?.point.z-windshieldZ)<.002,'Driver remains inside the original windshield');
 assert.ok(body.children.some(o=>o.material?.name==='Flocked glass inner channels'));
 function checkNeedle(name,range){
  const needle=body.getObjectByName('driver-'+name+'-needle');
  assert.ok(needle.position.z>hub.z);
  assert.equal(needle.userData.range,range);
  assert.equal(needle.userData.sweep,1.38*Math.PI);
  const tip=new T.Vector3().fromBufferAttribute(needle.geometry.attributes.position,2);
  assert.ok(Math.abs(Math.atan2(tip.y,tip.x)+.19*Math.PI)<1e-7);
  tip.applyAxisAngle(new T.Vector3(0,0,1),needle.userData.sweep);
  assert.ok(tip.x<0&&tip.y<0,'Maximum reading ends in the lower right from the driver eye');
 }
 checkNeedle('speedometer',load===loadF40?360:500);
 if(load===loadF40){
  checkNeedle('tachometer',10000);
  const trim=body.getObjectByName('F40 / F40_Cockpit').material;
  assert.ok(trim.roughness>.75&&trim.specularIntensity<.4,'The dash uses non-glare cockpit vinyl');
  const seats=body.children.filter(o=>/Crimson|Thin composite seat shells|Recessed black seat ferrules/.test(o.material?.name));
  function through(x){
   const ray=new T.Raycaster(new T.Vector3(x,.784,.20),new T.Vector3(0,0,-1),0,.5);
   return ray.intersectObjects(seats);
  }
  for(const sign of [-1,1]){
   assert.equal(through(sign*.26).length,0,'The harness opening clears both upholstery and shell');
   assert.equal(through(sign*.407).length,0,'Both ferrules open through the shell');
   assert.equal(through(sign*.332).length,2,'The centre cushion and shell have separate depth');
  }
 }else{
  const cover=body.getObjectByName('Chiron / Saddle console leather');
  const ray=new T.Raycaster(new T.Vector3(0,1.1,.652),new T.Vector3(0,-1,0));
  const hit=ray.intersectObject(cover)[0];
  assert.ok(hit?.point.y>.65&&hit.point.y<.70,'The new console skin bridges the recessed tunnel');
 }
}
console.log('V98 F40 and Chiron seat hardpoints, original windshield, rotating grip points and instrument mounts passed.');
