import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {load930} from '../../../assets/cars/930/loader.mjs';
import {loadCar as loadGT3} from '../../../assets/cars/gt3/loader.mjs';
import {mount,specs} from '../../../assets/cars/cabins/porsche.mjs';
import {cabinIslands} from '../../../assets/cars/cabin-mesh-kit.mjs';
import {panePoint} from '../../../src/render/windscreen.mjs';

for(const [model,load,ranges] of [['930',load930,[300,8000]],['gt3',loadGT3,[350,10000]]]){
 const body=new T.Group();
 (await load(T)).mount('body',body);
 const config=specs[model],glass=body.getObjectByName(config.glass),sourceGlass=glass.geometry;
 const parked=body.getObjectByName(config.parked.mesh);
 const parkedParts=cabinIslands(parked.geometry).islands.filter(config.parked.match);
 assert.equal(parkedParts.length,model==='930'?10:12,'Rain strips only the isolated donor linkage');
 const donor=body.getObjectByName('GT3 / Alcantara cockpit'),original=donor?.geometry;
 const kit=mount(T,body,model),wheel=body.getObjectByName('driver-steering-wheel');
 assert.equal(wheel.parent.parent.visible,false);
 kit.show();body.updateMatrixWorld(true);
 assert.equal(wheel.parent.parent.visible,true);
 if(donor)assert.notEqual(donor.geometry,original);
 const left=wheel.getObjectByName('steering-grip-left');
 const right=wheel.getObjectByName('steering-grip-right');
 assert.equal(left.position.x,wheel.userData.gripRadius);
 assert.equal(right.position.x,-wheel.userData.gripRadius);
 const neutral=left.getWorldPosition(new T.Vector3());
 wheel.rotation.z=.61;
 assert.ok(neutral.distanceTo(left.getWorldPosition(new T.Vector3()))>.09);
 for(const [i,kind] of ['speedometer','tachometer'].entries()){
  const needle=body.getObjectByName(`driver-${kind}-needle`);
  assert.equal(needle.userData.range,ranges[i]);
  assert.equal(needle.userData.sweep,1.38*Math.PI);
  const tip=new T.Vector3().fromBufferAttribute(needle.geometry.attributes.position,2);
  assert.ok(tip.x>0&&tip.y<0,'Zero starts on the lower left for the driver');
  tip.applyAxisAngle(new T.Vector3(0,0,1),needle.userData.sweep);
  assert.ok(tip.x<0&&tip.y<0,'Maximum reads clockwise on the lower right');
 }
 assert.equal(glass.geometry,sourceGlass);
 const twoSided=new T.Mesh(sourceGlass,new T.MeshBasicMaterial({side:T.DoubleSide}));
 const eye=new T.Vector3(...config.eye);
 const first=new T.Raycaster(eye,new T.Vector3(0,0,1)).intersectObject(twoSided)[0]?.point;
 const h=(eye.y-config.pane.base)/config.pane.rise*config.pane.length;
 assert.ok(first?.z>eye.z&&Math.abs(first.z-panePoint(config.pane,eye.x,h))<.025);
 if(model==='930'){
  const dash=body.getObjectByName('930 cockpit / Pebbled black vinyl');
  const cover=new T.Raycaster(new T.Vector3(.59,.747,-.12),new T.Vector3(0,0,1));
  assert.ok(cover.intersectObject(dash).length,'The 930 dash closes the exposed shell');
 }else{
  const screen=body.getObjectByName('GT3 / TFT road speed and gear');
  const unread=screen.geometry.index.array.slice();
  kit.update({speed:26,gear:3});
  assert.notDeepEqual(screen.geometry.index.array,unread);
  assert.ok(screen.geometry.drawRange.count>0&&screen.geometry.drawRange.count<=screen.geometry.index.count);
 }
 kit.hide();assert.equal(wheel.parent.parent.visible,false);
 if(donor)assert.equal(donor.geometry,original);
 kit.show();kit.dispose();
 assert.equal(body.getObjectByName('driver-steering-wheel'),undefined);
 if(donor)assert.equal(donor.geometry,original);
}
console.log('V98 930 and GT3 cockpit mounts, clockwise dials, original glass and restoration passed.');
