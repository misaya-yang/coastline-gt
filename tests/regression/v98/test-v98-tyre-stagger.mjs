import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {fitTyreStagger} from '../../../assets/cars/axles/stagger.mjs';
import {fitAxleOpenings} from '../../../assets/cars/axles/clearance.mjs';
import {loadCar as loadNissan} from '../../../assets/cars/gtr/loader.mjs';
import {loadCar as loadAudi} from '../../../assets/cars/r8/loader.mjs';
import {loadCar as loadMercedes} from '../../../assets/cars/amggt/loader.mjs';
import {createCar} from '../../../src/vehicles/car.mjs';
import {createWheels} from '../../../src/workshop/wheels.mjs';

const material=new T.MeshBasicMaterial({side:T.DoubleSide});
const width=geometry=>geometry.boundingBox.max.x-geometry.boundingBox.min.x;
const near=(actual,expected,tolerance=.0001)=>assert(Math.abs(actual-expected)<tolerance,`${actual} versus ${expected}`);

function mount(kit,c,root){
 const loc=new T.Group(),carrier=new T.Group(),spin=new T.Group(),fixed=new T.Group();
 loc.name=c.axle+' steering pivot';
 loc.position.fromArray(c.xyz);
 spin.name=c.axle+' steering pivot | spin';
 fixed.name=c.axle+' steering pivot | stationary caliper';
 root.add(loc);loc.add(carrier);carrier.add(spin,fixed);
 kit.mount(c.id,spin);kit.mountCaliper(c,fixed);
 const tyre=spin.children.find(o=>/tyre/i.test(o.name));
 const rim=spin.children.find(o=>/dark forged rims$|\/ alloy$/.test(o.name));
 const rotors=spin.children.filter(o=>o!==tyre&&o!==rim);
 return {c,loc,spin,tyre,rim,fixed,rotors,tyreWidth:width(tyre.geometry)};
}

function visibleTyre(spin){
 return spin.children.find(mesh=>mesh.visible&&mesh.userData.workshopPart==='tyre');
}

function clearance(wheel,body,turn){
 const {c,tyre}=wheel,probe=new T.Mesh(tyre.geometry,material);
 const twist=new T.Matrix4().makeRotationY(turn),wheelPos=new T.Vector3(...c.xyz);
 const b=probe.geometry.boundingBox,center=(b.max.x+b.min.x)*.5;
 let minimum=Infinity,checked=0;
 for(const fraction of [-.47,-.42,-.37,0,.37,.42,.47]){
  const x=center+fraction*width(probe.geometry);
  for(const angle of [-.68,0,.68]){
   const axis=new T.Vector3(0,Math.cos(angle),Math.sin(angle));
   const local=new T.Vector3(x,0,0);
   const section=new T.Raycaster(local,axis,0,c.r+.005).intersectObject(probe).at(-1);
   if(!section)continue;
   const world=local.multiplyScalar(tyre.scale.x).applyMatrix4(twist).add(wheelPos);
   const ray=new T.Raycaster(world,axis.applyMatrix4(twist),c.r*.46,c.r+.21);
   const surface=ray.intersectObjects(body)[0];
   if(!surface)continue;
   minimum=Math.min(minimum,surface.distance-section.distance);
   checked++;
  }
 }
 return {minimum,checked};
}

for(const [id,load,wanted] of [
 ['gtr',loadNissan,{front:.255,rear:.285}],
 ['r8',loadAudi,{front:.235,rear:.295}],
 ['amggt',loadMercedes,{front:.255,rear:.295}],
]){
 const kit=await load(T),root=new T.Group(),skin=new T.Group();
 kit.mount('body',skin);
 fitAxleOpenings(T,id,skin,kit.footprint);
 const body=skin.children.filter(mesh=>mesh.isMesh&&/lacquer base|\/ coat$/.test(mesh.name))
  .map(mesh=>new T.Mesh(mesh.geometry,material));
 const wheels=kit.corners.map(c=>mount(kit,c,root));
 const before=wheels.map(w=>({rubber:w.tyre.geometry,rim:w.rim.geometry,pivot:w.loc.position.toArray(),
  brakes:[...w.fixed.children,...w.rotors].map(mesh=>[mesh.geometry,mesh.position.toArray()])}));
 fitTyreStagger(id,wheels);
 let minimum=Infinity;
 for(const [i,w] of wheels.entries()){
  const old=before[i],g=w.tyre.geometry;
  near(width(g),wanted[w.c.axle]);
  near(w.tyreWidth,wanted[w.c.axle]);
  assert.notEqual(g,old.rubber);
  assert.notEqual(w.rim.geometry,old.rim);
  assert.deepEqual(w.loc.position.toArray(),old.pivot);
  assert.deepEqual([...w.fixed.children,...w.rotors].map(mesh=>[mesh.geometry,mesh.position.toArray()]),old.brakes);
  const bounds=g.boundingBox,prev=old.rubber.boundingBox;
  near(bounds.min.y,prev.min.y,1e-6);near(bounds.max.y,prev.max.y,1e-6);
  near(bounds.min.z,prev.min.z,1e-6);near(bounds.max.z,prev.max.z,1e-6);
  if(wanted[w.c.axle]>width(old.rubber)){
   const out=w.c.sign*Math.sign(w.tyre.scale.x)>0?'max':'min';
   near(bounds[out].x,prev[out].x,1e-6);
  }else near((bounds.min.x+bounds.max.x)*.5,(prev.min.x+prev.max.x)*.5,1e-6);
  const {normal}=g.attributes;
  for(let k=0;k<normal.count;k++)near(Math.hypot(normal.getX(k),normal.getY(k),normal.getZ(k)),1,.0015);
  for(const turn of w.c.axle==='front'?[-.30,0,.30]:[0]){
   const {minimum:gap,checked}=clearance(w,body,turn);
   assert(checked>=2,`${id} ${w.c.id}: expected painted arch samples`);
   minimum=Math.min(minimum,gap);
  }
 }
 assert(minimum>.030,`${id} minimum sampled arch clearance ${minimum}`);
 const firstFit=wheels.map(w=>w.tyre.geometry);
 fitTyreStagger(id,wheels);
 assert.deepEqual(wheels.map(w=>w.tyre.geometry),firstFit,'second installation reuses the fitted tyres');
 // The workbench measures the mounted base wheels; neither size returns to
 // the donor's square geometry when mixing rim, brake and rubber upgrades.
 const expected=Object.fromEntries(wheels.map(w=>[w.loc.uuid,wanted[w.c.axle]]));
 for(const low of [false,true]){
  const workshop=await createWheels(T,{root},id,{low});
  for(const tires of ['street','track','drift','rally']){
   workshop.update({rims:tires,tires,brakes:'sport'});
   for(const w of wheels){
    const tyre=visibleTyre(w.spin);
    assert(tyre&&!w.tyre.visible);
    near(width(tyre.geometry),expected[w.loc.uuid],.016);
    assert(width(tyre.geometry)*.98<expected[w.loc.uuid]);
   }
   const front=wheels.find(w=>w.c.axle==='front');
   const rear=wheels.find(w=>w.c.axle==='rear');
   assert(width(visibleTyre(rear.spin).geometry)>width(visibleTyre(front.spin).geometry)+.020,
    `${id} ${tires}: atelier fits distinct front and rear sections`);
  }
  workshop.update({rims:'stock',tires:'stock',brakes:'stock'});
  assert(wheels.every((w,i)=>w.tyre.visible&&w.tyre.geometry===firstFit[i]));
  workshop.dispose();
 }
 const car=await createCar(T,new T.Scene(),{model:id});
 assert(!car.fallback);
 car.park();
 const runtimeWheels=car.bindContactShadow(null);
 for(const w of runtimeWheels){
  near(w.tyreWidth,wanted[w.c.axle]);
  near(width(w.tyre.geometry),wanted[w.c.axle]);
  assert(w.tyre.geometry.attributes.coastWheelIndex,'the wider casing binds to real tyre flex');
  near(w.c.r+w.tyre.geometry.boundingBox.min.y,0,.003);
 }
 console.log(id,'stock and both workshop detail levels',wanted,'sampled arch clearance',Math.round(minimum*1000),'mm');
}
