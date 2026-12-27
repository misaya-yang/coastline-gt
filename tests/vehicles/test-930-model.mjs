import {strict as assert} from 'node:assert';
import * as T from '../../vendor/three/build/three.module.js';
import donor from '../../assets/cars/930/meta.mjs';
import {createCar} from '../../src/vehicles/car.mjs';
const scene=new T.Scene(),legacy=await createCar(T,scene,{model:'svj'}),a=await createCar(T,scene);
assert.equal(legacy.model,'svj');assert.equal(a.model,'930');assert.equal(a.fallback,false);
const g=a.root,hs=a.roadPlane.children.filter(o=>o.name.includes('pivot'));assert.equal(hs.length,4);
scene.updateMatrixWorld(true);let n=0;for(const h of hs){const tyre=h.getObjectByName('930 / Pirelli summer tread');assert.ok(tyre);const bb=new T.Box3().setFromObject(tyre,true);assert.ok(Math.abs(bb.min.y)<.002);assert.ok(bb.max.y>.62&&bb.max.y<.65);}
// The bundled donor stays intact. The assembled vehicle replaces exactly
// 1,232 opaque lamp faces while retaining the original 832-face cover.
// The aerial, socket and cap are separate from the right-wing enamel.
const aerial=912+108;
assert.equal(donor.groups.reduce((sum,g)=>sum+g.l/3,0),188959);
const lamps=g.getObjectByName('930 / recessed round headlamp optics');
let newFaces=0;
const plates=new Map([['930 / stamped road registration',0],['930 / isolation gasket',0]]);
g.traverse(o=>{
 if(!o.isMesh||!o.name.startsWith('930 / '))return;
 assert.ok(o.geometry.hasAttribute('uv'));
 const count=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
 assert.equal(o.geometry.attributes.uv.count,o.geometry.attributes.position.count);
 if(o.parent===lamps&&o.name!=='930 / raked clear headlamp cover'){
  newFaces+=count;
  const uv=o.geometry.attributes.uv;
  for(let i=0;i<uv.count;i+=3){
   const u=uv.getX(i),v=uv.getY(i);
   assert.ok(Math.abs((uv.getX(i+1)-u)*(uv.getY(i+2)-v)-(uv.getX(i+2)-u)*(uv.getY(i+1)-v))>1e-9);
  }
  return;
 }
 if(plates.has(o.name))plates.set(o.name,plates.get(o.name)+count);
 else n+=count;
});
assert.deepEqual([...plates.values()],[22,22]);
assert.equal(n+1232+aerial,188959);
const shell=g.getObjectByName('930 | coachwork');
assert.ok(Math.abs(new T.Box3().setFromObject(shell,true).max.y-1.2777)<.0001,'roof sets the body height');
for(const [m,name,skippedVertices,skippedFaces] of [
 [1,'Buffed chrome and stainless',727,912],[6,'Satin rubber / grille / cockpit',92,108]
]){
 const source=donor.groups.find(b=>b.g==='body'&&b.m===m);
 const geometry=g.getObjectByName('930 / '+name).geometry;
 assert.equal(geometry.attributes.position.count+skippedVertices,source.n);
 assert.equal(geometry.index.count+3*skippedFaces,source.l);
 assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count));
}
assert.equal(newFaces,5116);
assert.equal(lamps.getObjectByName('930 / raked clear headlamp cover').geometry.index.count/3,832);
assert.equal(n+newFaces+[...plates.values()].reduce((a,b)=>a+b),191867);
const brake=g.getObjectByName('930 / Tail lamp cells').material,reverse=g.getObjectByName('930 / Reverse lamp cells').material,jet=g.getObjectByName('930 | period tailpipe boost plume');
const st={x:0,y:0,z:0,yaw:0,gear:1,speed:0,steer:0,throttle:0,brake:0};a.update(st,0);const b0=brake.emissiveIntensity;assert.equal(reverse.emissiveIntensity,0);assert.equal(jet.visible,false);let prev;
for(let i=0;i<80;i++){st.z+=.091;st.speed=11;st.steer=.34;st.boostActive=true;st.brake=.7;a.update(st,1/120);if(i===0)prev=hs[0].getObjectByName('front | spin').rotation.x;}
assert.ok(hs.filter(h=>h.name.includes('front')).every(h=>Math.abs(h.rotation.y)>.02));assert.ok(Math.abs(prev-hs[0].getObjectByName('front | spin').rotation.x)>.03);assert.ok(hs.filter(h=>h.name.includes('rear')).every(h=>h.rotation.y===0));assert.ok(jet.visible);assert.ok(brake.emissiveIntensity>b0);
st.gear=-1;st.boostActive=false;for(let i=0;i<90;i++)a.update(st,1/120);assert.equal(jet.visible,false);assert.ok(reverse.emissiveIntensity>0);
console.log('930/SVJ switch, 188959 donor faces, 191867 UV-mapped after aerial removal, headlamp and road plate assembly, 4 ground-contact tyres, front steering, wheel spin, brakes/reverse/single exhaust PASS.');
