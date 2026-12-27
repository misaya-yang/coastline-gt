import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {paintEntryFrame} from '../../../assets/lighting/launch-frame.mjs';

const city={circuitId:'city'},scene=new T.Scene(),district=new T.Group();
district.visible=false;
scene.add(district);
const properties=new WeakMap(),renderer={properties,shadowMap:{enabled:true}};
const g=new T.BoxGeometry(14,2,7),original=g.attributes.position.array.slice();
const bark=new T.MeshStandardMaterial({vertexColors:true}),rail=bark.clone();
const colour=new T.Uint8BufferAttribute(new Uint8Array(g.attributes.position.count*3),3,true);
g.setAttribute('color',colour);
const batch=new T.InstancedMesh(g,bark,16);
batch.setColorAt(0,new T.Color(0x948867));
batch.layers.enable(27);batch.castShadow=true;
const spare=batch.clone();spare.layers.disable(27);
const metal=new T.Mesh(g,rail),twice=new T.Mesh(g,rail);
district.add(batch,spare,metal,twice);
const program={id:37};
for(const m of [bark,rail])properties.set(m,{currentProgram:program});
let sourceDisposed=0;
for(const source of [g,bark,rail,batch,spare])source.addEventListener('dispose',()=>sourceDisposed++);

const untouched=()=>assert.deepEqual(scene.children,[district]);
paintEntryFrame(T,renderer,scene,{circuitId:'akina'},untouched);
paintEntryFrame(T,renderer,scene,{circuitId:'desert',layout:'classic'},untouched);
paintEntryFrame(T,renderer,scene,{circuitId:'alpine',layout:'grand'},untouched);
paintEntryFrame(T,{properties,shadowMap:{enabled:false}},scene,city,untouched);
paintEntryFrame(T,{shadowMap:{enabled:true}},scene,city,untouched);
const forkLayouts=[{circuitId:'desert',layout:'grand',routeChoices:true},{circuitId:'alpine',layout:'classic',routeChoices:true}];
for(const track of [city,{circuitId:'forest'},{circuitId:'akina',layout:'grand'},...forkLayouts])for(const fail of [false,true]){
 let disposed=0,draws=0;
 function paint(){
  draws++;
  const probes=scene.children.at(-1).children;
  assert.equal(probes.length,2,'shared program still needs solid and instanced inputs, only once per layout');
  const tree=probes.find(m=>m.isInstancedMesh);
  assert(tree.castShadow&&tree.layers.isEnabled(27)&&tree.layers.isEnabled(0));
  assert.equal(tree.count,1);
  assert.equal(tree.instanceColor.count,1);
  assert.equal(tree.material,bark);
  assert.notEqual(tree.geometry,g);
  assert.equal(tree.geometry,probes.find(m=>!m.isInstancedMesh).geometry);
  assert.equal(tree.geometry.attributes.color.normalized,true);
  assert(tree.geometry.attributes.color.array instanceof Uint8Array);
  assert(tree.geometry.index.array instanceof g.index.array.constructor);
  assert.equal(tree.geometry.index.count,3);
  assert(tree.geometry.attributes.position.array.every(n=>n===0),'no pixels or depth coverage');
  tree.addEventListener('dispose',()=>disposed++);
  tree.geometry.addEventListener('dispose',()=>disposed++);
  if(fail)throw Error('interrupted paint');
  return 'painted';
 }
 if(fail)assert.throws(()=>paintEntryFrame(T,renderer,scene,track,paint),/interrupted paint/);
 else assert.equal(paintEntryFrame(T,renderer,scene,track,paint),'painted');
 assert.equal(draws,1);
 assert.equal(disposed,2);
 assert.equal(sourceDisposed,0);
 assert(!district.visible);
 assert.deepEqual(g.attributes.position.array,original);
 untouched();
}
console.log('PASS regional forks, port, forest and Haruna traverse first-use pipeline coverage, source ownership and interrupted frame cleanup');
