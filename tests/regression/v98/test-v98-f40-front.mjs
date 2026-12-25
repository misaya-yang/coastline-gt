import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadF40} from '../../../assets/cars/f40/loader.mjs';

const kit=await loadF40(T),body=new T.Group();
kit.mount('body',body);
body.updateMatrixWorld(true);
const front=body.getObjectByName('F40 / recessed bumper illumination and brake cooling');
const cover=body.getObjectByName('F40 / F40_Headlights');
assert.ok(front&&cover);
const ray=new T.Raycaster();
const object=name=>front.getObjectByName('F40 / '+name);
function forward(x,y){
  ray.set(new T.Vector3(x,y,3),new T.Vector3(0,0,-1));
  return ray.intersectObjects([front,cover],true);
}
function distance(hits,part,near){
  const z=hits.find(hit=>hit.object===part)?.point.z;
  assert.ok(Math.abs(z-near)<.004,`${part.name}: expected z near ${near}, saw ${z}`);
  return z;
}

for(const sign of [-1,1]){
  const nickel=object('nickel / bulb and retaining clips');
  const seat=object('black epoxy / lamp housings');
  const clear=forward(sign*.607,.473);
  const clearCover=distance(clear,cover,2.1245);
  const clearLens=distance(clear,object('moulded clear auxiliary glass'),2.0732);
  distance(clear,nickel,2.029);
  distance(clear,object('spun aluminium / clear reflector bowl'),2.015);
  distance(clear,seat,1.9285);
  assert.ok(clearCover-clearLens>.047);
  const amber=forward(sign*.726,.46);
  const amberCover=distance(amber,cover,2.0995);
  const amberLens=distance(amber,object('amber fluted indicator glass'),2.025);
  distance(amber,nickel,1.989);
  distance(amber,object('amber lamp / warm reflector'),1.975);
  distance(amber,seat,1.9104);
  assert.ok(amberCover-amberLens>.070);
}

const camera=new T.PerspectiveCamera(28,16/9,.05,100);
camera.position.set(1.18,.87,2.96);
camera.lookAt(.606,.463,2.065);
camera.updateMatrixWorld();
for(const [x,y] of [[1262,545],[1292,574]]){
  ray.setFromCamera(new T.Vector2(x/960-1,1-y/540),camera);
  const hits=ray.intersectObject(body,true);
  assert.equal(hits[0].object,cover);
  assert.equal(hits[1].object,object('amber fluted indicator glass'),'Legacy flat reflector must not cover the outboard lens');
  assert.equal(hits[2].object,object('amber lamp / warm reflector'));
}

const mesh=object('expanded steel / open bumper grille');
const core=object('recessed intake exchanger');
const throughWire=forward(.651,.270);
assert.ok(distance(throughWire,mesh,2.1787)-distance(throughWire,core,2.1163)>.057);
const throughOpening=forward(0,.271);
assert.equal(throughOpening[0].object,core,'Grille openings expose the separate exchanger');
assert.ok(!throughOpening.some(hit=>hit.object===mesh));

const mainHeadlamp=body.getObjectByName('F40 / super_headlight');
assert.ok(body.getObjectByName('F40 / F40_Window.001'));
const popupZ=Array.from(mainHeadlamp.geometry.index.array,i=>mainHeadlamp.geometry.attributes.position.getZ(i));
assert.ok(Math.min(...popupZ)>1.76&&Math.max(...popupZ)<1.92);
assert.equal(cover.renderOrder,2);
for(const lamp of [cover,object('moulded clear auxiliary glass'),object('amber fluted indicator glass')]){
  assert.ok(lamp.material.transparent);
  assert.equal(lamp.material.depthWrite,false);
  assert.equal(lamp.material.userData.coastWorkshopPaint,undefined);
}
const triangles=front.children.reduce((sum,mesh)=>sum+(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3,0);
assert.ok(triangles<6100,'Front fittings remain within the shared quality-tier geometry budget');
console.log('V98 F40 optical depths, clear outboard lens, open grille and original main lights passed.');
