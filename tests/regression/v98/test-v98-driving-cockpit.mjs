import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {tyreDeflection} from '../../../src/vehicles/tyre-flex.mjs';
import {createCockpit} from '../../../src/render/cockpit.mjs';
import {loadCabin} from '../../../src/vehicles/cabin-fit.mjs';
import {sweep} from '../../../src/render/windscreen.mjs';

for(const model of ['f40','chiron']){
 const car=await createCar(T,new T.Scene(),{model});
 await car.visualsReady;
 const camera=new T.PerspectiveCamera(57,16/9,.12,3100);
 const chrome=car.root.getObjectByName(model==='f40'?'F40 / F40_Chrome':'Chiron / Intake fillet and grille');
 const original=chrome.geometry;
 const windowPane=car.root.getObjectByName(model==='f40'?'F40 / F40_Window':'Chiron / Blue-tinted glass');
 const opacity=windowPane.material.opacity;
 const marks=car.root.getObjectByName((model==='f40'?'F40':'Chiron')+' / Instrument graduations').material;
 const parkedLight=marks.emissiveIntensity;
 const view=createCockpit(T,car,camera,true,false,true,await loadCabin(model));
 await view.fitted;
 const state={x:2,y:3,z:12,yaw:.4,speed:25,gear:2,steer:.064,normalLoad:1,rpm:5250,
  wheels:[4000,2350,0,2530].map((normalLoad,i)=>({normalLoad,compression:.045,steerAngle:[-.09,-.11,0,0][i],omega:i*7})),
  longitudinalAccel:1,lateralAccel:2,suspensionTravel:.016};
 car.update(state,0);
 state.z+=.2;car.update(state,.01);
 assert.equal(tyreDeflection(state,false,1,2.7,1.6,.33),0);
 assert.ok(tyreDeflection(state,true,1,2.7,1.6,.33)>tyreDeflection(state,true,-1,2.7,1.6,.33));
 let count=0;
 car.root.traverse(o=>{
  if(!o.name.endsWith(' steering pivot'))return;
  const patch=state.wheels[(o.position.z>0?0:2)+(o.position.x>0?0:1)];
  assert.equal(o.rotation.y,patch.steerAngle);
  const s=o.children[0].children.find(m=>m.name.endsWith(' | spin'));
  assert.ok(Math.abs(s.rotation.x-.01*patch.omega)<1e-6);count++;
 });
 assert.equal(count,4);
 view.update(state,.01,true,false);
 assert.ok(camera.userData.cockpit);
 assert.ok(view.snapshot().driver);
 assert.ok(marks.emissiveIntensity>parkedLight);
 assert.equal(camera.near,.045);
 assert.ok(view.snapshot().turn>0);
 assert.ok(view.snapshot().speedNeedle>0);
 assert.ok(windowPane.material.opacity<opacity);
 assert.equal(original.index.count-chrome.geometry.index.count,model==='f40'?1244*3:134*3);
 const record=view.snapshot();
 view.update(state,0,false,false);
 assert.deepEqual(view.snapshot().wiper,record.wiper,'No rain animation while paused');
 const up=new T.Vector3(0,0,1).applyAxisAngle(new T.Vector3(0,1,0),state.yaw);
 assert.ok(camera.getWorldDirection(new T.Vector3()).dot(up)>.976);
 for(let i=0;i<180;i++){
  view.update(state,.016,false,false);
  const w=view.snapshot().wiper;
  assert.equal(w.blades,model==='f40'?1:2);
  assert.equal(w.angle,sweep(w.phase,w.blades===2));
 }
 const wet=car.root.getObjectByName('Front glass | weather');
 for(const part of wet.children)assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
 for(const sign of [-1,1]){
  view.update({...state,steer:.62*sign},.016,true,false);
  assert.ok(Math.abs(view.snapshot().turn-1.10*sign)<.001);
 }
 view.update(state,.016,false,true);
 assert.equal(view.snapshot().wiper,null);
 assert.equal(chrome.geometry,original);
 view.hide();
 assert.equal(windowPane.material.opacity,opacity);
 assert.equal(camera.near,.12);
 assert.equal(marks.emissiveIntensity,parkedLight);
 assert.equal(view.snapshot(),null);
 view.dispose();
 assert.ok(!wet.parent);
}
