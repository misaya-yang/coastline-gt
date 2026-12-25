import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar,EXHAUST_PORTS} from '../../../src/vehicles/car.mjs';
const counts={930:1,svj:2,f40:3,gt3:2,chiron:4,gtr:4,r8:2,amggt:2};
for(const [id,count] of Object.entries(counts)){
 const car=await createCar(T,new T.Scene(),{model:id});assert.equal(car.model,id);
 const jets=[];car.root.traverse(o=>{if(o.userData.exhaustPorts)jets.push(o)});assert.equal(jets.length,1);
 const j=jets[0],p=j.geometry.attributes.position,r=j.geometry.attributes.gasRing;
 assert.equal(j.userData.exhaustPorts.length,count);assert.equal(p.count,count*6*13);assert.equal(j.geometry.index.count,count*5*12*6);
 for(let i=0;i<count;i++){const a=EXHAUST_PORTS[id][i],n=i*6*13;assert(Math.abs(p.getX(n)-a[0])<.0001&&Math.abs(p.getY(n)-a[1])<.0001&&Math.abs(p.getZ(n)-a[2])<.0001);assert(a[2]<-1.9&&a[2]>-2.6);assert(Math.abs(r.getX(n)-a[3])<.0001);assert(a[3]>0&&a[4]>0);}
 const state={speed:24,x:0,y:0,z:0,yaw:0,boostActive:true,boostAmount:1};
 car.update(state,0);for(let k=0;k<8;k++){state.z+=.4;car.update(state,1/60)}assert(j.visible&&j.material.uniforms.flamePower.value>.1);
 state.boostActive=false;for(let k=0;k<90;k++){state.z+=.4;car.update(state,1/60)}assert(!j.visible);
 console.log(id,count,'native mesh-registered outlets, one draw, boost/release OK');
}
