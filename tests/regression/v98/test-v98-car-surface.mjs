import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadCar as loadR8} from '../../../assets/cars/r8/loader.mjs';
import {createCar} from '../../../src/vehicles/car.mjs';
import {makeContactShadow} from '../../../assets/lighting/automotive-light.mjs';

// Start with a road crown and two independent gradients. Move the car across
// it at a nonzero yaw, then lift its chassis without moving the road.
const track={
 width:6.2,
 project:(x,z)=>({s:z,lateral:x}),
 surfaceY:(s,x)=>3+.07*s-.12*x-.047*x*x
};
const car=await createCar(T,new T.Scene(),{track,model:'f40'});
const shadow=makeContactShadow(T,car);
const state={x:.62,z:.40,yaw:.82,speed:16,y:track.surfaceY(.40,.62)};
const vertices=shadow.geometry.attributes.position;
function verifyGround(){
 car.root.updateMatrixWorld(true);
 for(let i=0;i<vertices.count;i++){
  const p=new T.Vector3().fromBufferAttribute(vertices,i);
  shadow.localToWorld(p);
  assert.ok(Math.abs(p.y-track.surfaceY(p.z,p.x)-.012)<.00002,'all contact shadow vertices follow the rendered ground');
 }
}
car.update(state,0);
assert.equal(shadow.parent,car.root);
assert.equal(shadow.geometry.groups.length,0,'one material slot and one draw');
assert.equal(shadow.material.depthWrite,false);
verifyGround();
car.update({...state,airborne:true,y:state.y+.50,groundClearance:.50},1/60);
verifyGround();
assert.equal(shadow.material.uniforms.clearance.value,.50,'diffuse occlusion fades with vertical separation');
car.update({...state,airborne:true,y:state.y+2,groundClearance:2},1/60);
assert.equal(shadow.visible,false);
car.update({...state,steer:.4},0);
verifyGround();
assert.ok(shadow.visible);
const centres=shadow.material.uniforms.tyreCenters.value;
const pivots=car.roadPlane.children.filter(o=>o.name.endsWith('steering pivot'));
assert.equal(centres.length,4);
for(let i=0;i<4;i++){
 const wheel=pivots[i],centre=centres[i];
 assert.deepEqual([centre.x,centre.y],[wheel.position.x,wheel.position.z]);
 assert.ok(Math.abs(centre.w-Math.sin(wheel.rotation.y))<1e-6);
}
let stop;
car.root.traverse(o=>{if(o.material?.name==='super_brakelight')stop=o.material;});
assert.ok(stop.emissiveIntensity<.2);
car.update({...state,braking:1,brake:1},0);
assert.ok(stop.emissiveIntensity>3);

const gtr=await createCar(T,new T.Scene(),{model:'gtr',track:{...track,circuitId:'akina'}});
const guides=gtr.root.getObjectByName('R35 | paired optic toroids, brake circuit').material;
const tailNight=guides.emissiveIntensity;
assert.ok(tailNight>=.85,'the thin GT-R marker reads at night');
gtr.update({...state,braking:1,brake:1},0);
assert.ok(guides.emissiveIntensity>tailNight*3.5);
assert.ok(Math.abs(guides.emissiveIntensity-3.43)<1e-10,'full stop lamp output is unchanged');
gtr.setTrack(track);
gtr.update(state,0);
assert.ok(guides.emissiveIntensity<.2,'daytime marker output stays subdued');

const shell=new T.Group();
const r8=await loadR8(T);
r8.mount('body',shell);
const paint=shell.children.filter(mesh=>mesh.name==='r8 / body / coat');
assert.ok(paint.length>0);
const triangles=new Set();
for(const batch of paint){
 assert.equal(batch.material.shadowSide,T.BackSide);
 const points=batch.geometry.attributes.position,index=batch.geometry.index;
 const packedPoint=i=>[points.getX(i),points.getY(i),points.getZ(i)].map(v=>Math.round(v*10000)).join(',');
 for(let i=0;i<index.count;i+=3){
  const key=[0,1,2].map(j=>packedPoint(index.getX(i+j))).sort().join(';');
  assert.ok(!triangles.has(key),'coincident paint triangle');
  triangles.add(key);
 }
}
assert.equal(shell.getObjectByName('r8 / body / glass').material.metalness,0);

// Sample cracks found in the rear panel using a fixed 1280×720 projection.
// All of these rays went through the previously simplified shell.
shell.updateMatrixWorld(true);
const camera=new T.PerspectiveCamera(51,16/9,.05,1500);
camera.position.set(0,2.5,-7.82);
camera.lookAt(0,.68,7);
camera.updateMatrixWorld();
const ray=new T.Raycaster();
for(const [x,y] of [[626,457],[639,465],[614,471],[649,476],[599,487],[681,494],[588,509],[673,515],[666,521],[656,532],[646,535],[635,540],[630,545],[693,548]]){
 ray.setFromCamera(new T.Vector2((x+.5)/640-1,1-(y+.5)/360),camera);
 const hit=ray.intersectObjects(shell.children,false)[0];
 assert.ok(paint.includes(hit?.object)&&hit.point.z<-1.5,'painted rear panel must intercept its rear ray');
}
// One front tyre rolls past the raised apron while the other three
// remain on hard ground. A hanging tyre cannot pull down the whole rig.
const apron={width:6.2,project:(x,z)=>({s:z,lateral:x}),surfaceY:()=>0};
const level={x:24,y:3.56,z:0,yaw:0,speed:0,onCourse:false};
for(const model of ['f40','gtr','930','chiron','r8','svj','amggt','gt3']){
 const vehicle=model==='f40'?car:model==='gtr'?gtr:await createCar(T,new T.Scene(),{model});
 assert.equal(vehicle.model,model);
 assert.ok(!vehicle.fallback);
 const wheels=vehicle.bindContactShadow(null);
 vehicle.setTrack(apron);
 for(const corner of wheels){
  const [side,,axle]=corner.c.xyz;
  apron.groundY=(x,z)=>3.56+((x-24)*side>0&&z*axle>0?-1.70:z*axle>0?-.16:.06);
  vehicle.update(level,0);
  vehicle.root.updateMatrixWorld(true);
  for(const w of wheels){
   const centre=w.loc.getWorldPosition(new T.Vector3());
   const clearance=centre.y-w.c.r-apron.groundY(centre.x,centre.z);
   if(w===corner){
    assert.ok(clearance>1,'the hanging wheel stays attached to its suspension');
    assert.ok(w.lastContact<-.1&&w.lastContact>=-.14,'respect the rebound stop');
   }else assert.ok(Math.abs(clearance)<.005,model+' supported wheel clearance '+clearance);
  }
 }
 // A steep plane with a low corner but no unsupported tyre must match
 // the same four-point fit on either side of the course boundary.
 apron.groundY=(x,z)=>level.y+.23*(x-24)-.27*z;
 vehicle.update({...level,onCourse:true},0);
 vehicle.roadPlane.updateMatrix();
 const expected=vehicle.roadPlane.matrix.clone();
 vehicle.update(level,0);
 vehicle.roadPlane.updateMatrix();
 assert.deepEqual(vehicle.roadPlane.matrix.elements,expected.elements);
}
console.log('PASS car surface: wheel footprint, crest, brake lamps, R8 rear cover, unsupported tyre and banked ground across the fleet');
