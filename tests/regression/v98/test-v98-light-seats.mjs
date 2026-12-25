import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {GAME_CATALOG} from '../../../src/catalog/game-catalog.mjs';
import assert from 'node:assert/strict';

for(const {id:model} of GAME_CATALOG.cars){
 const car=await createCar(T,new T.Scene(),{model});
 const guides=car.root.getObjectByName('Rear optics / seated prismatic guides');
 const q={x:0,y:0,z:0,yaw:0,speed:0,gear:1};
 car.update(q,0);
 const atRest=guides.material.emissiveIntensity;
 car.update({...q,brake:1},0);
 assert.ok(guides.material.emissiveIntensity>atRest+2);
 assert.ok(guides.geometry.attributes.position.array.every(Number.isFinite));
 if(model!=='r8')continue;
 const back=car.root.getObjectByName('r8 / body / reverse');
 const stop=car.root.getObjectByName('r8 / body / stop');
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,1));
 const p=back.geometry.attributes.position;
 car.update(q,0);car.root.updateMatrixWorld(true);
 for(let j=0;j<p.count;j++){
  ray.ray.origin.set(p.getX(j),p.getY(j),-3);
  const ref=ray.intersectObject(stop,false)[0];
  assert.ok(ref&&Math.abs(ref.point.z-p.getZ(j))<.0035,'R8 lamp does not follow lens');
 }
 assert.equal(back.material.emissiveIntensity,0);
 car.update({...q,gear:-1},0);assert.ok(back.material.emissiveIntensity>1);
 car.update(q,0);assert.equal(back.material.emissiveIntensity,0);
}
console.log('PASS all stop guides, R8 reverse lens register and circuit');
