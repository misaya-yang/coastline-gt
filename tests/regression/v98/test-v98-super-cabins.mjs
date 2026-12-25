import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {fitWindscreen,panePoint} from '../../../src/render/windscreen.mjs';
import {cabinIslands,cabinSubset} from '../../../assets/cars/cabin-mesh-kit.mjs';
import {mount,specs} from '../../../assets/cars/cabins/super.mjs';

for(const [model,config] of Object.entries(specs)){
 const car=await createCar(T,new T.Scene(),{model}),skin=car.root.getObjectByName(model+' | coachwork');
 const glass=skin.getObjectByName(config.glass),supplier=glass.geometry;
 const front=cabinIslands(supplier).islands.find(({min,max})=>min[0]<-.65&&max[0]>.65&&min[2]>0&&max[2]>.8);
 assert.ok(front,'a measured windshield exists in the licensed geometry');
 const gaugeGlass=new T.Mesh(cabinSubset(T,supplier,front.triangles),new T.MeshBasicMaterial({side:T.DoubleSide}));
 const ray=new T.Raycaster(undefined,new T.Vector3(0,0,-1),0,3),p=config.pane;
 for(let j=0;j<=12;j++){
  const h=j/12,y=p.base+h*p.rise;
  for(let i=0;i<=20;i++){
   const x=(i/10-1)*(p.half-p.taper*h*h);
   ray.ray.origin.set(x,y,2.7);
   const [hit]=ray.intersectObject(gaugeGlass);
   assert.ok(hit,'film stays in the original front glass opening');
   const gap=hit.point.z-(panePoint(p,x,h*p.length)-.006);
   assert.ok(gap>=-.0003&&gap<.032,'film follows the cabin side of the original glass');
  }
 }
 gaugeGlass.geometry.dispose();gaugeGlass.material.dispose();
 const prior=skin.children.map(mesh=>[mesh,mesh.visible,mesh.geometry]);
 const wipers=skin.getObjectByName(config.parked.mesh);
 const countParked=()=>cabinIslands(wipers.geometry).islands.filter(config.parked.match).length;
 assert.equal(countParked(),model==='gtr'?3:4);
 const fit=mount(T,skin,model);
 const local=skin.getObjectByName(model+' | driving cockpit');
 const wheel=local.getObjectByName('driver-steering-wheel');
 assert.ok(wheel.userData.gripRadius>=.15);
 const rim=wheel.children.find(o=>o.material?.name==='Leather rim and horn skin');
 const handRay=new T.Raycaster(undefined,new T.Vector3(0,0,1),0,.20);
 for(const [side,sign] of [['left',1],['right',-1]]){
  const grip=wheel.getObjectByName('steering-grip-'+side);
  assert.ok(grip.position.x*sign>0);
  for(const dy of [-.032,0,.032]){
   handRay.ray.origin.set(grip.position.x,dy,-.075);
   const [near,far]=handRay.intersectObject(rim);
   assert.ok(near?.point.z<-.010&&far?.point.z>.010,'grip marker lies inside the wheel rim at finger locations');
  }
 }
 assert.ok(local.getObjectByName('driver-speedometer-needle').userData.range>250);
 assert.ok(local.getObjectByName('driver-tachometer-needle').userData.range>=8000);
 assert.equal(local.visible,false);
 fit.show();
 assert.ok(local.visible);
 assert.equal(countParked(),model==='gtr'?3:4,'the dry cockpit preserves the donor wipers');
 const dryWipers=wipers.geometry;
 const visor=fitWindscreen(T,skin,model,config.pane,config.parked);
 visor.update(1/60,27,false);
 assert.equal(visor.snapshot().blades,model==='gtr'?2:1);
 assert.equal(countParked(),0,'the moving wipers replace the stationary donor in rain');
 if(model==='gtr'){
  const angles=[];
  for(let i=0;i<90;i++){
   visor.update(1/60,27,false);
   angles.push(visor.snapshot().angle);
  }
  assert.ok(Math.min(...angles)<-1.48&&Math.max(...angles)>.20,'parallel blades use the R35 park and sweep limits');
 }
 visor.hide();
 assert.equal(wipers.geometry,dryWipers,'rain cleanup restores the active dry cabin before external geometry');
 visor.dispose();
 assert.equal(glass.geometry,supplier);
 assert.ok(prior.some(([mesh,visible,geometry])=>mesh.visible!==visible||mesh.geometry!==geometry));
 fit.update({speed:27,rpm:5200,gear:3},1/60);
 if(model==='svj'){
  const leds=local.getObjectByName('SVJ / RPM light segments');
  assert.equal(leds.count,16,'TFT bar reports live RPM');
  const digits=local.getObjectByName('driver-speedometer-needle').children[0].geometry;
  const fast=digits.index.array.slice(0,digits.drawRange.count);
  fit.update({speed:4,rpm:1700,gear:-1},1/60);
  assert.ok(leds.count<8,'TFT bar falls with RPM');
  assert.notDeepEqual(digits.index.array.slice(0,digits.drawRange.count),fast,'speed digits respond to the car');
  fit.update({speed:68/3.6,rpm:4476,gear:2},1/60);
  const eye=new T.Vector3(...config.eye),view=new T.Raycaster();
  const dash=local.children.find(o=>o.name==='svj cockpit / Microfibre retrim');
  const obstacles=[...wheel.children.filter(o=>o.isMesh),dash];
  for(const turn of [-1.10,0,1.10]){
   wheel.rotation.z=turn;skin.updateWorldMatrix(true,true);
   for(const name of ['driver-speedometer-needle','SVJ / selected gear']){
    const mesh=local.getObjectByName(name).children[0],g=mesh.geometry;
    for(let i=0;i<g.drawRange.count;i+=6){
     const target=new T.Vector3();
     for(let j=0;j<6;j++)target.add(new T.Vector3().fromBufferAttribute(g.attributes.position,g.index.getX(i+j)));
     mesh.localToWorld(target.multiplyScalar(1/6));
     view.far=eye.distanceTo(target)-.0005;
     view.set(eye,target.sub(eye).normalize());
     assert.equal(view.intersectObjects(obstacles).length,0,'steering and fascia clear the central digital readout');
    }
   }
  }
 }
 fit.hide();
 for(const [mesh,visible,geometry] of prior){
  assert.equal(mesh.visible,visible);
  assert.equal(mesh.geometry,geometry);
 }
 fit.show();
 fit.dispose();
 assert.ok(!skin.getObjectByName(model+' | driving cockpit'));
 for(const [mesh,visible,geometry] of prior){
  assert.equal(mesh.visible,visible);
  assert.equal(mesh.geometry,geometry);
 }
}
console.log('PASS GT-R and SVJ measured windshields, distinct live controls and restored exterior donors.');
