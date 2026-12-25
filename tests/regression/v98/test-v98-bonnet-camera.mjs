import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {bonnetMounts,bonnetPose,hasBonnetView} from '../../../src/render/pursuit-lens.mjs';

const windshield=/laminated glass|tinted glass|window|glazing|windscreen|\/ glass$/i;
const ids=['930','f40','svj','gt3','gtr','chiron','r8','amggt'];
assert.equal(new Set(ids.map(id=>bonnetMounts[id].forward)).size,8);
const camera=new T.PerspectiveCamera(56,1440/810,.12,2200);
const aim=new T.Vector3(),eye=new T.Vector3(),ray=new T.Raycaster();
const forward=new T.Vector3();
const sampleReport={};

for(const id of ids){
 const scene=new T.Scene(),car=await createCar(T,scene,{model:id});
 const skin=car.root.getObjectByName(id+' | coachwork');
 assert(hasBonnetView(car,true)&&!hasBonnetView(car,false));
 assert(!hasBonnetView({...car,fallback:true},true));
 assert(bonnetPose(eye,aim,car,0,()=>.46));
 const expected=new T.Vector3(0,bonnetMounts[id].height,bonnetMounts[id].forward);
 assert(eye.distanceTo(expected)<1e-5,id+' level body mount');
 ray.set(eye,new T.Vector3(0,-1,0));
 const floor=ray.intersectObject(skin,true)[0];
 assert(floor&&floor.distance>.105&&floor.distance<.39,id+' physical gap above the coachwork');
 assert(!ray.intersectObject(skin,true).some(hit=>hit.distance<.12),id+' near plane within the coachwork');
 camera.position.copy(eye);camera.lookAt(aim);camera.updateMatrixWorld(true);
 const mask=[];
 for(let row=0;row<12;row++){
  for(let col=0;col<16;col++){
   ray.setFromCamera({x:(col+.5)/8-1,y:1-(row+.5)/6},camera);
   const body=ray.intersectObject(skin,true)[0];
   if(!body)continue;
   assert(row>=8,id+' airborne hood blocks the road ahead');
   assert(!windshield.test(body.object.material?.name??''),
    id+' windshield visible from bonnet mount: '+body.object.material?.name);
   mask.push(row);
  }
 }
 assert(mask.length>=5&&mask.length<48,id+' identifiable hood with a clear road '+mask.length);
 sampleReport[id]=[mask.length,Math.min(...mask)];

 // Grade, bank and landing travel must move the lens with the real panels.
 car.root.position.set(53,5,-116);car.root.rotation.y=.91;
 car.roadPlane.rotation.set(-.21,0,.125);
 car.roadPlane.position.y=.24;
 skin.parent.rotation.x=.046;
 skin.parent.position.y=.37;
 const raisedFloor=6.08;
 assert(bonnetPose(eye,aim,car,0,()=>raisedFloor));
 assert(eye.y>=raisedFloor+.10-1e-7,id+' crest clearance');
 const local=skin.worldToLocal(eye.clone());
 assert(local.y>=expected.y-.026,id+' floor raised the eye, not the car');
 forward.copy(aim).sub(eye).normalize();
 const relative=forward.clone().transformDirection(skin.matrixWorld.clone().invert());
 assert(relative.z>.985&&relative.y<0,id+' slope does not turn the rig around');
 // The level road correction stays zero. Braking or a hard touchdown can
 // only translate the body-mounted frame, including its pitch and bank.
 assert(bonnetPose(eye,aim,car,0,()=>-25));
 assert(skin.worldToLocal(eye.clone()).distanceTo(expected)<1e-6);
}
console.log('Bonnet mount gridded visible samples and first occupied row',sampleReport);
