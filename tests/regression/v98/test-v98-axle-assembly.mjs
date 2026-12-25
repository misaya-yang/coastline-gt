import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {createRig} from '../../../src/workshop/rig.mjs';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {stockBuild} from '../../../src/workshop/build.mjs';

const state={x:0,y:0,z:0,yaw:0,speed:0,normalLoad:1,gear:1};
const ray=new T.Raycaster();
for(const model of ['930','f40','gtr','chiron','r8','svj','amggt','gt3']){
 const car=await createCar(T,new T.Scene(),{model});
 assert(!car.fallback);
 const links=car.roadPlane.getObjectByName('Chassis / suspension links');
 const body=car.roadPlane.getObjectByName('V3 | sprung chassis CG');
 const skin=body.getObjectByName(model+' | coachwork');
 const pivots=car.roadPlane.children.filter(o=>o.name.endsWith('steering pivot'));
 const liners=skin.getObjectByName('Chassis / return flanges and wheel tubs');
 assert.equal(Boolean(liners),model==='f40'||model==='930');
 assert.equal(pivots.length,4);
 assert.equal(links.parent,car.roadPlane);
 const pos=links.geometry.attributes.position;
 assert(pos.count<600);
 const version=pos.version;
 car.park();
 assert.equal(pos.version,version,'stationary suspension must not trigger a fresh geometry upload');
 const stock=pos.array.slice(),rig=createRig(T,car);
 const road={length:1000,sample:s=>({x:0,y:0,z:s,yaw:0}),project:(x,z)=>({s:z,y:0,yaw:0,lateral:x})};
 const hubHeights=pivots.map(p=>p.position.y);
 for(const [suspension,cm,metres] of [['track',0,-.021],['rally',1,.041],['street',-.5,-.013],['drift',0,-.012]]){
  const build=stockBuild();
  build.suspension=suspension;build.tune.rideHeight=cm;
  await rig.update(build);
  car.park();
  const {rideHeight}=createVehicle(road,{model,build}).state;
  assert(Math.abs(rideHeight-metres)<1e-7);
  assert(Math.abs(skin.matrixWorld.elements[13]-rideHeight)<1e-7,model+' '+suspension+' visual and physical rest height');
  assert.deepEqual(pivots.map(p=>p.position.y),hubHeights,'road contacts must not move with the shell');
 }
 const tune=stockBuild();
 tune.tune.rideHeight=-2;
 await rig.update(tune);
 assert.notDeepEqual(pos.array,stock,'the inner ends move with the tune');
 const centre=(i)=>{const q=new T.Vector3();for(let j=i;j<i+8;j++)q.add(new T.Vector3().fromBufferAttribute(pos,j));return q.multiplyScalar(.125);};
 function checkPose(){
  car.root.updateMatrixWorld(true);
  const first=pivots[0],sign=Math.sign(first.position.x);
  const joint=new T.Vector3(-sign*.092,-.09,0).applyMatrix4(first.matrix);
  assert(centre(8).distanceTo(joint)<1e-6,model+' joint must follow the actual steering pivot');
  for(const pivot of pivots){
   const front=pivot.name.startsWith('front'),axle=car.footprint.axles[front?0:1];
   const point=new T.Vector3(pivot.position.x,axle.r,axle.z).applyMatrix4(skin.matrix).applyMatrix4(body.matrix);
   assert(pivot.position.y-point.y<.045,model+' compression must stay within the measured arch');
  }
 }
 checkPose();
 // Exercise a fixed pose under combined braking and roll. Repeated calls
 // must never accumulate a compensating body lift or displace the hub.
 car.update({...state,speed:31,steer:.37,brake:1,lateralAccel:13,longitudinalAccel:-12},0);
 checkPose();
 for(const hub of pivots.filter(o=>o.position.z>0))assert(Math.abs(hub.rotation.y)>.01);
 assert(Math.abs(body.rotation.z)>.0005);
 const atLimit=body.position.y;
 for(let i=0;i<4;i++)car.updateLinks();
 assert.equal(body.position.y,atLimit);
 await rig.update(stockBuild());
 car.park();checkPose();
 assert.deepEqual(pos.array,stock);
 for(const pivot of pivots){
  const {x,y,z}=pivot.position;
  if(liners){
   ray.set(new T.Vector3(x,y+.2,z),new T.Vector3(0,1,0));ray.far=.26;
   const crown=ray.intersectObject(liners)[0];
   assert(crown&&crown.point.y-2*y>.03&&crown.point.y-2*y<.08,'formed tub covers the tyre crown');
  }
  // The old GTR rear liner intersected the tread ahead of the wheel
  // centre. The Chiron trim used one chord across the whole loaded tyre.
  if(model==='gtr'&&z<0||model==='chiron'&&z>0){
   const a=(model==='gtr'?65:-34)*Math.PI/180;
   const d=new T.Vector3(0,Math.cos(a),Math.sin(a));
   const at=new T.Vector3(Math.sign(x)*(model==='gtr'?.873:.933),y,z);
   const panel=skin.getObjectByName(model==='gtr'?'R35 | exterior satin-black trim':'Chiron / Intake fillet and grille');
   panel.material.side=T.DoubleSide;
   ray.set(at.addScaledVector(d,.19),d);ray.far=.44;
   const hit=ray.intersectObject(panel)[0];
   assert(hit&&hit.distance+.19>y+.015,model+' inner return must clear tread and compression');
  }
 }
 rig.dispose();
}
console.log('PASS swept front pivots, fitted wheel tubs, load stops and independent link motion on eight cars');
