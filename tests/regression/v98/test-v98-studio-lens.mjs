import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createStudioCamera} from '../../../src/presentation/studio-camera.mjs';
globalThis.matchMedia=()=>({matches:false});
const root=new T.Group();
root.userData.showroomBounds=new T.Box3(new T.Vector3(-1.07,0,-2.45),new T.Vector3(1.07,1.36,2.45));
const subject=()=>({root,footprint:{axles:[{halfTrack:.84,r:.34,z:1.32}]}});
for(const [w,h,fraction] of [[1920,1080,.59],[844,390,.48],[390,844,.44],[3800,1080,.36]]){
 const camera=new T.PerspectiveCamera(30,w/h,.1,140);
 camera.position.set(6,1,6);
 const orbit={target:new T.Vector3(0,.6,0),update(){},maxPolarAngle:1.54};
 globalThis.getComputedStyle=()=>({getPropertyValue:key=>({'--photo-bottom':.15+fraction,'--photo-top':.15,'--photo-left':.04,'--photo-right':.64})[key]});
 const lens=createStudioCamera(T,camera,orbit,{canvas:{clientWidth:w,clientHeight:h},stage:{},subject,invalidate(){}});
 for(const name of ['front','hood','rear','sideRight','rim','hood']){
  lens.move(name,true);
  for(let dt=0;dt<=720;dt+=8){
   lens.advance(performance.now()+dt);
   assert.ok(camera.position.y<=6.551&&camera.position.y>=.15,name+' crosses roof or floor');
   assert.ok(Math.max(Math.abs(camera.position.x),Math.abs(camera.position.z))<14.5,name+' crosses wall');
   assert.ok(Number.isFinite(camera.fov)&&camera.fov>8&&camera.fov<100);
  }
 }
 camera.position.set(22,19,-3);
 lens.limitDistance();assert.ok(camera.position.y<=6.551);
}
console.log('Studio camera clears the light rig, floor and walls during automatic moves and orbit.');
