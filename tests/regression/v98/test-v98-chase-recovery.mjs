import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createSolidGrid} from '../../../src/world/solid-grid.mjs';
import {createPursuitGuard,roadPreview} from '../../../src/render/pursuit-lens.mjs';

const camera=new T.PerspectiveCamera(51,16/9,.12,2200),eye=camera.position,aim=new T.Vector3();
const car={x:0,y:0,z:0,yaw:0,roadYaw:0,lateral:0,speed:29};
assert.equal(roadPreview(car,6.2),.29,'retain the original corner lead on pavement');
assert.equal(roadPreview({...car,lateral:2.4,roadWidth:3},6.2),.29);
assert.ok(roadPreview({...car,lateral:5,roadWidth:3},6.2)<.03,'use the occupied branch width');
assert.equal(roadPreview({...car,speed:-4},6.2),0);
assert.equal(roadPreview({...car,yaw:1.57},6.2),0);
// At the warehouse the car is 30 m from the reference road. A constant
// .29 lateral look-ahead placed the car beyond the frame on the left.
car.lateral=30;car.speed=0;
eye.set(0,2.37,-7.35);aim.set(0,.43,7).lerp(new T.Vector3(-38,.62,-4),roadPreview(car,6.2));
camera.lookAt(aim);camera.updateMatrixWorld();
assert.ok(Math.abs(new T.Vector3(0,.64,0).project(camera).x)<.01);

const guard=createPursuitGuard(),track={width:6.2,worldSolids:createSolidGrid()};
function frame(cut=false){
 eye.set(0,2.45,-7.6);aim.set(0,.43,7);
 guard(eye,aim,car,track,1/60,cut);
 camera.lookAt(aim);camera.updateMatrixWorld();
 return -eye.z;
}
track.worldSolids.circle('rock',0,-4,.4,-1,.55);
track.worldSolids.hull('wall',[-2,-5,2,-5,2,-4,-2,-4],3,9);
track.worldSolids.circle('trunk',1.2,-6,.28,-1,15);
assert.equal(frame(true),7.6,'ignore kerb, overhead structure and trees outside the sight line');
track.worldSolids.hull('building',[-2,-5.1,2,-5.1,2,-5,-2,-5],-1,7);
assert.ok(frame()<4.9,'the lens stays on the car side of a thin wall');
track.worldSolids.circle('trunk',0,-2.77,.31,-1,15);
const blocked=frame();
assert.ok(blocked>1.9&&blocked<2.46,'the nearer trunk takes priority');
for(const z of [-2.3,2.3]){
 const edge=new T.Vector3(1,.55,z).project(camera);
 assert.ok(Math.abs(edge.x)<1&&Math.abs(edge.y)<1,'keep both ends of the car visible against a trunk');
}
track.worldSolids=createSolidGrid();
const next=frame();
assert.ok(next>blocked&&next<blocked+.5,'release gradually after steering clear');
for(let i=0;i<100;i++)frame();
assert.equal(frame(),7.6);
// Back towards a stem. The tail used to leave the lower edge halfway
// through retraction even though the final corrected view looked right.
track.worldSolids.circle('trunk',0,-8,.31,-1,15);
for(let step=0;step<=54;step++){
 car.z=-step*.1;
 eye.set(0,2.45,car.z-7.6);aim.set(0,.43,car.z+7);
 guard(eye,aim,car,track,1/30,false);
 camera.lookAt(aim);camera.updateMatrixWorld();
 for(const h of [.14,1.19]){
  const corner=new T.Vector3(1,h,car.z-2.3).project(camera);
  assert.ok(Math.abs(corner.y)<1,'rear quarter cropped at step '+step);
 }
}
let probes=0;
track.worldSolids={query(){probes++;}};
car.lateral=car.z=0;
assert.equal(frame(true),7.6);
assert.equal(probes,0,'a centred boom does not query the contact grid');
