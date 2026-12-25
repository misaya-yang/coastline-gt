import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {createWheels} from '../../../src/workshop/wheels.mjs';

const flat={
 project:()=>({s:3,lateral:0}),
 surfaceY:()=>0,
 width:6.2
};
const fixtures=['930','svj','f40','gt3','chiron','r8','amggt','gtr'];
const styles=['street','track','drift','rally'];
const parts=(node,id)=>node.children.filter(part=>part.userData.workshopPart===id);

for(const model of fixtures){
 const car=await createCar(T,new T.Scene(),{model,track:flat});
 await car.visualsReady;
 const pivots=car.roadPlane.children.filter(node=>node.name.endsWith('steering pivot'));
 const original=pivots.map(pivot=>{
  const spin=pivot.children[0].children[0];
  const tyre=spin.children.find(node=>node.geometry.getAttribute('coastWheelIndex'));
  return {spin,tyre,children:spin.children.slice()};
 });
 assert(original.every(w=>w.tyre),model+' original running tyre flex');
 const tune=await createWheels(T,car,model);
 for(const style of styles){
  tune.update({rims:style,tires:style,brakes:style==='street'?'sport':'race'});
  for(const [i,pivot] of pivots.entries()){
   const [carrier]=pivot.children,[spin,fixed]=carrier.children;
   assert.equal(spin,original[i].spin);
   assert.equal(parts(spin,'rim').length,4);
   assert.equal(parts(spin,'tyre').length,1);
   assert.equal(parts(spin,'rotor').length,2);
   assert.equal(parts(fixed,'caliper').length,2);
   assert.equal(parts(spin,'caliper').length,0);
   assert.equal(parts(spin,'rim').filter(mesh=>mesh.userData.workshopPaint==='wheels').length,1);
   assert.equal(parts(fixed,'caliper').filter(mesh=>mesh.userData.workshopPaint==='calipers').length,1);
   const [tyre]=parts(spin,'tyre'),stock=original[i].tyre;
   assert(!stock.visible&&tyre.visible);
   assert.equal(tyre.material,stock.material);
   assert.equal(tyre.customDepthMaterial,stock.customDepthMaterial);
   assert(tyre.geometry.getAttribute('coastWheelIndex').array.every(k=>k===i));
   if(model==='930'){
    const {position,uv}=tyre.geometry.attributes;
    assert.equal(uv.count,position.count,'Mapped tread and flank vertices retain flex attributes');
    assert.ok(uv.array.every(q=>Number.isFinite(q)&&q>=0&&q<=1));
    const distances=Array.from({length:uv.count},(_,i)=>Math.hypot(uv.getX(i)-.5,uv.getY(i)-.5));
    assert.ok(distances.some(r=>r<.08)&&distances.some(r=>r>.47),'Crown strip and sidewall annulus both use the original atlas');
    const indices=tyre.geometry.index.array;
    for(let v=0;v<indices.length;v+=3){
     const a=indices[v],b=indices[v+1],c=indices[v+2];
     assert.ok(Math.max(Math.abs(uv.getY(a)-uv.getY(b)),Math.abs(uv.getY(a)-uv.getY(c)))<.10,
      'UV seams split by face rather than interpolating across the atlas');
    }
   }else assert.equal(tyre.geometry.getAttribute('uv'),undefined,'Other fitted tyres retain their existing shader coordinates');
   const width=box=>box.max.x-box.min.x;
   assert(Math.abs(width(tyre.geometry.boundingBox)-width(stock.geometry.boundingBox))<.0003);
   assert(Math.abs(tyre.geometry.boundingBox.min.y-stock.geometry.boundingBox.min.y)<.004);
  }
 }
 const [first]=pivots,[spin,fixed]=first.children[0].children;
 const point=new T.Vector3(0,.13,.08),a=new T.Vector3(),b=new T.Vector3();
 const caliper=parts(fixed,'caliper')[0];
 car.update({x:0,y:0,z:0,yaw:0,speed:0},0);
 const startCaliper=caliper.localToWorld(a.copy(point));
 const startRim=parts(spin,'rim')[0].localToWorld(b.copy(point));
 car.update({x:0,y:0,z:.4,yaw:0,speed:16},1/40);
 const stationary=caliper.localToWorld(point.clone());
 const rotating=parts(spin,'rim')[0].localToWorld(point.clone());
 assert(Math.abs(spin.rotation.x)>.1);
 assert(Math.abs(stationary.y-startCaliper.y)<1e-4);
 assert(Math.abs(stationary.z-startCaliper.z-.4)<1e-4);
 assert(Math.abs(rotating.y-startRim.y)>.002);
 car.update({x:0,y:0,z:.5,yaw:0,speed:16,steer:.3,suspensionTravel:.05},1/40);
 if(first.name.startsWith('front'))assert.notEqual(first.rotation.y,0);
 assert.equal(caliper.parent,fixed);
 assert.equal(fixed.parent.parent,first);
 assert(Number.isFinite(first.position.y));

 const rallyRadius=parts(spin,'rim')[0].scale.y;
 tune.update({rims:'rally',brakes:'stock',tires:'rally'});
 assert.equal(parts(spin,'rim')[0].scale.y,rallyRadius,'Brake grade preserves the fitted rally rim diameter');
 tune.update({rims:'drift',brakes:'stock',tires:'stock'});
 assert.equal(parts(spin,'rim').length,4);
 assert.equal(parts(fixed,'caliper').length,model==='930'?2:0);
 assert.equal(parts(spin,'rotor').length,model==='930'?2:0);
 for(const wheel of original)assert(wheel.tyre.visible);
 tune.update({rims:'stock',brakes:'stock',tires:'rally'});
 assert.equal(parts(fixed,'caliper').length,0);
 assert.equal(parts(spin,'rotor').length,0);
 tune.update({rims:'stock',brakes:'race',tires:'stock'});
 assert.equal(parts(spin,'rim').length,0);
 assert.equal(parts(fixed,'caliper').length,2);
 tune.update({});
 for(const wheel of original)assert.deepEqual(wheel.spin.children,wheel.children);
 tune.dispose();
 for(const wheel of original)assert(wheel.spin.children.every(part=>part.userData.workshopPaint===undefined));
}

const car=await createCar(T,new T.Scene(),{model:'f40',track:flat});
const preview=await createWheels(T,car.root,'f40',{low:true});
preview.update({rims:'track',tires:'track',brakes:'race'});
const low=car.root.getObjectsByProperty('isMesh',true).filter(mesh=>mesh.userData.workshopPart)
  .reduce((sum,mesh)=>sum+mesh.geometry.index.count/3,0);
preview.dispose();
const full=await createWheels(T,car,'f40');
full.update({rims:'track',tires:'track',brakes:'race'});
const high=car.root.getObjectsByProperty('isMesh',true).filter(mesh=>mesh.userData.workshopPart)
  .reduce((sum,mesh)=>sum+mesh.geometry.index.count/3,0);
assert(low<.57*high,'low wheel set reduces triangles');
full.dispose();
const period=await createCar(T,new T.Scene(),{model:'930',track:flat});
const periodCompact=await createWheels(T,period,'930',{low:true});
periodCompact.update({rims:'track',tires:'track',brakes:'race'});
for(const mesh of period.root.getObjectsByProperty('isMesh',true).filter(mesh=>mesh.userData.workshopPart==='tyre')){
 assert.equal(mesh.geometry.getAttribute('uv').count,mesh.geometry.getAttribute('coastWheelIndex').count);
}
periodCompact.dispose();
console.log('Eight measured wheel carriers preserve brake, steering and tyre flex binding; triangle tiers',low,high);
