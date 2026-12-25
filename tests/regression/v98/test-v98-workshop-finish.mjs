import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG,GAME_PROVIDERS} from '../../../src/catalog/game-catalog.mjs';
import {createFinish,COAT_FINISHES} from '../../../src/workshop/finish.mjs';
import {finishRole} from '../../../src/workshop/finish-zones.mjs';
import {finishDecals} from '../../../src/workshop/finish-decals.mjs';
import {loadPanels} from '../../../assets/cars/f40/coachwork.mjs';

const paint={
 body:{color:'#b24a64',finish:'pearl'},hood:{color:'#f4cea9',finish:'satin'},
 mirrors:{color:'#30363f',finish:'gloss'},wing:{color:'#695a50',finish:'matte'},
 rims:{color:'#babbaf',finish:'metallic'},calipers:{color:'#e3763a',finish:'gloss'}
};
assert(COAT_FINISHES.gloss[2]>COAT_FINISHES.satin[2]&&COAT_FINISHES.matte[0]>COAT_FINISHES.satin[0]);
assert(COAT_FINISHES.pearl[5]>0&&COAT_FINISHES.metallic[1]>COAT_FINISHES.gloss[1]);
const layer={shape:'number',zone:'left',color:'#f5d6ab',text:'073',scale:9,x:-9,angle:435,mirror:true};
const normalized=finishDecals(Array.from({length:12},()=>layer));
assert.equal(normalized.length,8);
assert.deepEqual(normalized[0],{...layer,x:-1,y:0,angle:75,scale:3});
assert.deepEqual(finishDecals([{...layer,color:'#f0f'},{...layer,zone:'brake'}]),[]);

const cabinGlass={
 930:'Green laminated glass',f40:'F40_Window',gt3:'Tinted cabin glazing',
 r8:'r8 / glass',amggt:'amggt / glass',gtr:'green-grey bonded glazing',
 svj:'bonded graphite glazing',chiron:'Blue-tinted glass',
};

for(const {id} of GAME_CATALOG.cars){
 const car=await GAME_PROVIDERS.createCar(T,new T.Scene(),{carId:id});
 assert.equal(car.model,id);
 assert(!car.fallback);
 if(id==='f40'){
  const install=await loadPanels(T);
  install(car);
  const skin=car.root.getObjectByName('f40 | coachwork');
  const sealName='F40 / formed windshield and quarter glass seals';
  const seals=skin.getObjectByName(sealName);
  assert(seals?.isMesh&&seals.geometry.index.count/3<850);
  assert(seals.geometry.boundingBox.min.z<-.90&&seals.geometry.boundingBox.max.z>1.04);
  assert(seals.geometry.boundingBox.min.y>.77,'gaskets follow the cabin glass and stay outside the headlamps');
  install(car);
  assert.equal(skin.children.filter(mesh=>mesh.name===sealName).length,1);
  assert.equal(skin.getObjectByName('F40 / F40_Window.001').material.opacity,.31);
 }
 const original=new Map(),color=new Map();
 car.root.traverse(node=>{if(node.isMesh){original.set(node,node.material);color.set(node,node.material.color?.getHex());}});
 const glassMaterial=[...original.values()].find(material=>material.name.endsWith(cabinGlass[id]));
 assert(glassMaterial?.isMeshPhysicalMaterial&&glassMaterial.transparent&&!glassMaterial.depthWrite&&glassMaterial.forceSinglePass);
 assert(glassMaterial.opacity>0&&glassMaterial.opacity<.30,'window transmission preserves the cabin');
 if(id==='svj'){
  const rear=[...original.keys()].find(mesh=>mesh.material.name.endsWith('rear central optical insert'));
  assert(rear&&!rear.material.transparent);
  assert(rear.geometry.index.array.every(i=>rear.geometry.attributes.position.getZ(i)<-2.05));
  assert(car.root.getObjectByName('svj / Hand-trimmed seat faces')?.isMesh);
 }
 const finish=createFinish(T,car,id);
 finish.update({paint});
 const active=new Set();
 for(const [mesh,stock] of original){
  const role=finishRole(id,mesh,stock);
  if(role)active.add(role);
  if(!role||role==='roof')assert.equal(mesh.material,stock,'nonpainted materials preserve identity');
  else{
   assert.notEqual(mesh.material,stock);
   assert(mesh.material.isMeshPhysicalMaterial);
   const shader={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};
   mesh.material.onBeforeCompile(shader,null);
   assert(shader.fragmentShader.includes('material.clearcoat=mix'));
   assert(shader.vertexShader.includes('workshopPoint=position'));
   assert.equal(shader.uniforms.workshopTint.value[0].w,1);
   if(id==='f40'&&mesh.geometry.attributes.panelAccess){
    assert(shader.fragmentShader.includes('panelOpening.w'));
    assert.equal(shader.fragmentShader.split('varying vec4 panelOpening;').length,2,'aperture optics bind once per material');
   }
   assert.equal(stock.color?.getHex(),color.get(mesh),'the donor pigment was untouched');
  }
 }
 assert(active.has('shell')&&active.has('rims'));
 if(id!=='930')assert(active.has('calipers'));
 // A replacement component may mount after the first workshop update.
 const part=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0x616668}));
 part.material.userData.coastWorkshopPaint='aero';
 const donorPart=part.material;
 car.root.add(part);
 finish.update({paint});
 assert.notEqual(part.material,donorPart);
 let cloneDisposed=false;
 part.material.addEventListener('dispose',()=>{cloneDisposed=true;});
 part.removeFromParent();
 finish.update({paint:{body:paint.body}});
 assert(cloneDisposed&&part.material===donorPart,'detached finishes release their own materials');
 finish.update({});
 assert([...original].every(([mesh,stock])=>mesh.material===stock));
 if(['amggt','r8','chiron'].includes(id)){
  finish.update({paint:{wing:paint.wing}});
  assert([...original].every(([mesh,stock])=>mesh.material===stock),
   'Wing colour leaves the integrated deck and stowed spoiler in factory paint');
 }
 finish.update({paint:{hood:paint.hood}});
 const pane=[...original.keys()].find(mesh=>finishRole(id,mesh,original.get(mesh))==='shell');
 const activeHood=pane.material;
 finish.update({paint:{hood:{color:'#ca5e77',finish:'pearl'}}});
 assert.equal(pane.material,activeHood,'A colour and finish slider reuses the compiled material');
 finish.dispose();
 assert([...original].every(([mesh,stock])=>mesh.material===stock));
}
console.log('Eight factory kits keep authored paint shaders, isolated chassis hardware and material restoration.');
