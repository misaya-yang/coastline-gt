import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG} from '../../../src/catalog/game-catalog.mjs';
import {createCar} from '../../../src/vehicles/car.mjs';
import {createWheels} from '../../../src/workshop/wheels.mjs';

const flat={project:()=>({s:3,lateral:0}),surfaceY:()=>0,width:6.2};
const track={rims:'track',tires:'track',brakes:'race'};
const offsets=(position)=>Array.from({length:position.count},(_,i)=>
  Math.hypot(position.getY(i),position.getZ(i)));

async function inspect(model,low=false){
  const car=await createCar(T,new T.Scene(),{model,track:flat});
  await car.visualsReady;
  const spins=car.roadPlane.children.filter(o=>o.name.endsWith(' steering pivot'))
    .map(pivot=>pivot.children[0].children[0]);
  const original=spins.map(spin=>spin.children.map(part=>[part,part.visible]));
  const installer=await createWheels(T,car,model,{low});
  installer.update(track);
  const locking=model==='gt3'||model==='f40';
  const faces=spins.map(spin=>{
    const rim=spin.children.filter(part=>part.userData.workshopPart==='rim');
    const face=rim.find(part=>part.name==='track / face');
    const nut=rim.find(part=>part.name===`track / ${locking?'centre-lock nut':'bolts'}`);
    assert.ok(face&&nut,`${model} has its complete fastening assembly`);
    assert.equal(rim.length,4);
    assert.equal(face.userData.workshopPaint,'wheels');
    const radii=offsets(nut.geometry.getAttribute('position'));
    assert.ok(radii.some(r=>r>.85),'A valve remains on the wheel perimeter');
    assert.equal(radii.some(r=>r>.135&&r<.8),!locking,`${model} fastening pattern`);
    if(locking)assert.ok(radii.some(r=>r<.125),'The central nut is an actual mesh');
    return face.geometry;
  });
  assert.ok(faces.every(face=>face===faces[0]),'The four wheels share the assembled face');
  installer.update({});
  assert.deepEqual(spins.map(spin=>spin.children.map(part=>[part,part.visible])),original);
  installer.dispose();
  return faces[0].getAttribute('position').array;
}

const faces=[];
for(const {id} of GAME_CATALOG.cars)faces.push(await inspect(id));
assert.equal(faces.length,8);
for(const [i,face] of faces.entries()){
  for(const other of faces.slice(i+1))assert.notDeepEqual(face,other,'Track spoke geometry differs across the fleet');
}
await inspect('gt3',true);
console.log('Eight distinct track faces, with factory-pattern GT3 and F40 fastening and preserved stock assemblies.');
