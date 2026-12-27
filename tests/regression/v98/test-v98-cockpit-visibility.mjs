import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {loadCabin} from '../../../src/vehicles/cabin-fit.mjs';
import {createCockpit} from '../../../src/render/cockpit.mjs';
import {cornerGlance} from '../../../src/render/race-seat.mjs';

// Under grip look into the turn. During opposite lock the driver should
// still see the path of travel rather than rotating with the spinning car.
for(const sign of [-1,1]){
 const state={speed:24,yawRate:.7*sign,driftAngle:.02*sign};
 assert.ok(cornerGlance(state,-.72*sign)*sign>.085);
 state.driftAngle=.37*sign;
 assert.ok(cornerGlance(state,.72*sign)*sign<-.085);
 state.driftAngle=Math.PI*sign;
 assert.ok(!cornerGlance(state,.72*sign),'a spin cannot snap the gaze across the angle wrap');
 state.driftAngle=0;
 state.speed=-8;
 assert.ok(!cornerGlance(state,.72*sign));
}

const camera=new T.PerspectiveCamera(57,16/9,.12,4000);
for(const model of ['930','f40','gt3','gtr','svj','chiron','r8','amggt']){
 const world=new T.Scene(),car=await createCar(T,world,{model});
 await car.visualsReady;
 const fitting=await loadCabin(model),skin=car.root.getObjectByName(model+' | coachwork');
 const pane=skin.getObjectByName(fitting.config.glass),originals=new Map();
 const initial=()=>[pane.material.side,pane.material.envMapIntensity,pane.material.specularIntensity,pane.material.opacity];
 const exterior=initial();
 const parked=skin.getObjectByName('driver-speedometer-needle');
 const restingAngle=parked?.rotation.z;
 skin.traverse(o=>{if(o.isMesh)originals.set(o,[o.geometry,o.material]);});
 const state={x:0,y:0,z:0,yaw:0,steer:0,speed:20,rpm:3900,redline:8000,
  gear:3,normalLoad:1,roadPitch:0,longitudinalAccel:7.7,lateralAccel:0,precipitation:0};
 const view=createCockpit(T,car,camera,true,true,true,fitting);
 await view.prepare(null,world,null);
 car.update(state,0);
 const step=()=>view.update(state,1/60,true,false);
 step();
 car.root.updateMatrixWorld(true);
 const parts=[];
 skin.traverseVisible(o=>{if(o===pane||o.isMesh&&!o.material.transparent)parts.push(o);});
 // A high instrument hood used to obscure the 12-20 m braking corridor
 // on the R8, and masked the 10 m sample on the AMG and Aventador.
 const sight=new T.Raycaster();
 for(const z of [10,12,15,20,30]){
  sight.set(camera.position,new T.Vector3(0,.02,z).sub(camera.position).normalize());
  const nearest=sight.intersectObjects(parts,false)[0];
  assert.ok(nearest?.object===pane,model+' road at '+z+' m blocked by '+nearest?.object.name);
 }
 if(model==='r8'){
  const inside=(origin,axis)=>{
   sight.set(skin.localToWorld(origin),axis.transformDirection(skin.matrixWorld));
   return sight.intersectObjects(parts,false)[0]?.object.material.name;
  };
  assert.equal(inside(new T.Vector3(.312,.914,.68),new T.Vector3(0,0,1)),
   'Recessed instrument and vent barrels','the cowl cannot show between the dials');
  assert.equal(inside(new T.Vector3(.312,1.09,.37),new T.Vector3(0,1,0)),
   'Graphite textile pillar and header liner','no body paint on the roof interior');
 }
 const display=skin.getObjectByName('Driver / speed, gear and shift lights');
 if(['amggt','r8','chiron'].includes(model)){
  assert.ok(display?.visible);
  const g=display.geometry;
  // Check the actual printed strokes in the stock driving position. A
  // correct buffer behind the rim or outside the image is not a readout.
  const target=new T.Vector3(),point=new T.Vector3();
  for(let i=0;i<g.drawRange.count;i+=6){
   target.set(0,0,0);
   for(let k=0;k<3;k++)target.add(point.fromBufferAttribute(g.attributes.position,g.index.getX(i+k)));
   target.multiplyScalar(1/3).applyMatrix4(display.matrixWorld);
   point.copy(target).project(camera);
   assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1,model+' cluster outside lens');
   sight.set(camera.position,target.sub(camera.position).normalize());
   const first=sight.intersectObjects(parts,false)[0]?.object;
   assert.ok(first===display,model+' readout blocked by '+first?.name);
  }
  const active=()=>g.index.array.slice(0,g.drawRange.count),version=g.index.version;
  step();
  assert.equal(g.index.version,version,'stationary readout must not re-upload');
  const partial=active();
  state.rpm=state.redline;
  step();
  assert.ok(g.drawRange.count>partial.length);
  const high=active();
  state.speed=-state.speed;step();
  assert.deepEqual(active(),high,'road speed is absolute');
  state.gear=-1;step();
  const reverse=active();
  state.gear=0;step();
  assert.notDeepEqual(active(),reverse,'R is distinct from neutral');
  state.gear=7;step();
  const seventh=active();
  state.gear=8;step();
  assert.notDeepEqual(active(),seventh,'a fitted eighth gear is not seventh');
  const fast=active();
  state.speed=4;step();
  assert.notDeepEqual(active(),fast);
  view.syncInstruments(state);
  const digits=active(),needle=view.snapshot().speedNeedle;
  state.speed=19;state.gear=2;state.steer=.1;step();
  assert.deepEqual(active(),digits,'digital speed and gear wait for the next HUD sample');
  assert.ok(view.snapshot().turn>.1&&view.snapshot().speedNeedle>needle,'steering and needles retain render cadence');
  view.syncInstruments(state);
  assert.notDeepEqual(active(),digits,'latched digits change on the HUD frame itself');
  view.hide();
  assert.equal(display.visible,false);
  step();
 }
 const added=[];
 const led=skin.getObjectByName('SVJ / RPM light segments');
 if(led)added.push(led);
 if(display)added.push(display.geometry,display.material);
 const blade=skin.getObjectByName('Rain | articulated wiper');
 added.push(blade.geometry,blade.material);
 const freed=new Map();
 for(const resource of added)resource.addEventListener('dispose',()=>freed.set(resource,(freed.get(resource)||0)+1));
 state.precipitation=.85;step();
 assert.ok(view.snapshot().wiper);
 view.dispose();view.dispose();step();
 assert.equal(view.snapshot(),null,'stale callbacks cannot reactivate a replaced cockpit');
 assert.equal(camera.near,.12);
 assert.equal(camera.fov,57);
 assert.equal(parked?.rotation.z,restingAngle);
 assert.deepEqual(initial(),exterior);
 for(const item of added)assert.equal(freed.get(item),1,model+' releases each private buffer once');
 const remaining=new Set();
 skin.traverse(o=>{if(o.isMesh)remaining.add(o);});
 assert.equal(remaining.size,originals.size);
 for(const [o,[geometry,material]] of originals){
  assert.ok(remaining.has(o)&&o.geometry===geometry&&o.material===material,model+' restores '+o.name);
 }
 // Retire the rig before the glove and mirror imports settle.
 const pending=createCockpit(T,car,camera,true,true,false,fitting);
 const ready=pending.prepare(null,world,null);
 pending.dispose();
 assert.equal(await ready,undefined);
 assert.equal(skin.getObjectByName('driver-gloves'),undefined);
 assert.equal(skin.getObjectByName('Driver mirror / door'),undefined);
}
console.log('Eight fitted windscreens, signed drift gaze, live TFTs and cockpit retirement passed');
