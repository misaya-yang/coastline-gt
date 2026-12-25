import {strict as assert} from 'node:assert';
import * as T from '../../vendor/three/build/three.module.js';
import {createCar} from '../../src/vehicles/car.mjs';
const scene=new T.Scene(),legacy=await createCar(T,scene,{model:'svj'}),a=await createCar(T,scene);
assert.equal(legacy.model,'svj');assert.equal(a.model,'930');assert.equal(a.fallback,false);
const g=a.root,hs=a.roadPlane.children.filter(o=>o.name.includes('pivot'));assert.equal(hs.length,4);
scene.updateMatrixWorld(true);let n=0;for(const h of hs){const tyre=h.getObjectByName('930 / Pirelli summer tread');assert.ok(tyre);const bb=new T.Box3().setFromObject(tyre,true);assert.ok(Math.abs(bb.min.y)<.002);assert.ok(bb.max.y>.62&&bb.max.y<.65);}
// Keep the donor payload invariant separate from two original add-on meshes.
const plates=new Map([['930 / stamped road registration',0],['930 / isolation gasket',0]]);
g.traverse(o=>{
 if(!o.isMesh||!o.name.startsWith('930 / '))return;
 assert.ok(o.geometry.hasAttribute('uv'));
 const count=o.geometry.index.count/3;
 if(plates.has(o.name))plates.set(o.name,plates.get(o.name)+count);
 else n+=count;
});
assert.deepEqual([...plates.values()],[22,22]);
assert.equal(n+[...plates.values()].reduce((a,b)=>a+b),189003);
assert.equal(n,188959);const brake=g.getObjectByName('930 / Tail lamp cells').material,reverse=g.getObjectByName('930 / Reverse lamp cells').material,jet=g.getObjectByName('930 | period tailpipe boost plume');
const st={x:0,y:0,z:0,yaw:0,gear:1,speed:0,steer:0,throttle:0,brake:0};a.update(st,0);const b0=brake.emissiveIntensity;assert.equal(reverse.emissiveIntensity,0);assert.equal(jet.visible,false);let prev;
for(let i=0;i<80;i++){st.z+=.091;st.speed=11;st.steer=.34;st.boostActive=true;st.brake=.7;a.update(st,1/120);if(i===0)prev=hs[0].getObjectByName('front | spin').rotation.x;}
assert.ok(hs.filter(h=>h.name.includes('front')).every(h=>Math.abs(h.rotation.y)>.02));assert.ok(Math.abs(prev-hs[0].getObjectByName('front | spin').rotation.x)>.03);assert.ok(hs.filter(h=>h.name.includes('rear')).every(h=>h.rotation.y===0));assert.ok(jet.visible);assert.ok(brake.emissiveIntensity>b0);
st.gear=-1;st.boostActive=false;for(let i=0;i<90;i++)a.update(st,1/120);assert.equal(jet.visible,false);assert.ok(reverse.emissiveIntensity>0);
console.log('930/SVJ switch, 188959 UV-mapped faces, 4 ground-contact tyres, front steering, wheel spin, brakes/reverse/single exhaust PASS.');
