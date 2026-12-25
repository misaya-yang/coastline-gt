import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {createTyreFlex,tyreDeflection} from '../../../src/vehicles/tyre-flex.mjs';

const rated={normalLoad:1,frontLoad:.5,lateralAccel:0};
const braking={...rated,frontLoad:.65};
const corner={...braking,lateralAccel:8};
const deflect=(s,front,side)=>tyreDeflection(s,front,side,2.6,1.64,.33);
assert.ok(deflect(braking,true,1)>deflect(rated,true,1));
assert.ok(deflect(braking,false,-1)<deflect(rated,false,-1));
assert.ok(deflect(corner,true,-1)-deflect(corner,true,1)>.012);
assert.equal(deflect({...corner,airborne:true},true,-1),0);
assert.equal(deflect({...corner,normalLoad:0},true,-1),0);
assert.ok(deflect({...corner,normalLoad:2.5},true,-1)<.030);
assert.ok(deflect({normalLoad:1,longitudinalAccel:-9},true,1)>deflect(rated,true,1));

const material=new T.MeshStandardMaterial();
material.onBeforeCompile=shader=>{shader.uniforms.priorHook={value:true};};
material.customProgramCacheKey=()=>'prior-material-key';
const source=new T.BoxGeometry(.25,.64,.64);
source.computeBoundingSphere();
const sample=new T.Mesh(source,material);
sample.castShadow=true;
const bound=createTyreFlex(T).bind(sample,0,.32,[]);
assert.equal(material.customProgramCacheKey(),'prior-material-key|coastTyreFlex');
assert.equal(sample.geometry.attributes.position,source.attributes.position);
assert.equal(sample.geometry.index,source.index);
assert.notEqual(sample.geometry,source);
const standard={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader};
const depth={uniforms:{},vertexShader:T.ShaderLib.depth.vertexShader};
material.onBeforeCompile(standard);
sample.customDepthMaterial.onBeforeCompile(depth);
assert.ok(standard.uniforms.priorHook.value);
assert.equal(standard.uniforms.coastWheelFlex,depth.uniforms.coastWheelFlex);
assert.equal(standard.uniforms.coastWheelFlex.value[0],bound);
assert.match(standard.vertexShader,/objectNormal=normalize\(mix/);
for(const shader of [standard,depth]){
 assert.match(shader.vertexShader,/coastRoundedContact\(coastContactFloor,coastTyreHeight\.y,coastLoad\)/);
 assert.match(shader.vertexShader,/junction\*\(2\.-junction\)/);
 assert.match(shader.vertexShader,/max\(foot,height\)-foot/);
}
assert.match(standard.vertexShader,/coastFloor\*coastTreadNormal/);

const flat={project:()=>({s:0,lateral:0}),surfaceY:()=>0};
const state={x:0,y:0,z:0,yaw:0,speed:18,...corner};
for(const model of ['930','svj','f40','gt3','chiron','r8','amggt','gtr']){
 const road=await createCar(T,new T.Scene(),{model,track:flat});
 const parked=await createCar(T,new T.Scene(),{model});
 function rubber(car){
  const tyres=[];
  car.root.traverse(mesh=>{if(mesh.geometry?.attributes.coastWheelIndex)tyres.push(mesh);});
  return tyres;
 }
 const tyres=rubber(road);
 assert.equal(tyres.length,4);
 assert.equal(rubber(parked).length,0,'the garage keeps the stock shader');
 const flexData={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
 tyres[0].material.onBeforeCompile(flexData);
 const data=flexData.uniforms.coastWheelFlex.value;
 const loaded=[];
 for(const [i,mesh] of tyres.entries()){
  const slot=mesh.geometry.attributes.coastWheelIndex;
  assert.equal(slot.getX(0),i);
  const hub=mesh.parent.parent.parent;
  assert.equal(data[i].z,hub.position.y);
  const branch=hub.children[0].children;
  assert.ok(branch.flatMap(group=>group.children).filter(other=>other!==mesh).every(other=>!other.geometry.attributes.coastWheelIndex));
  if(hub.name.startsWith('front'))loaded.push([Math.sign(hub.position.x),i]);
 }
 road.update(state,0);
 const left=loaded.find(([side])=>side<0)[1],right=loaded.find(([side])=>side>0)[1];
 assert.ok(data[left].w>data[right].w+.01);
 road.update({...state,z:.6},1/30);
 assert.ok(Math.abs(data[left].x*data[left].x+data[left].y*data[left].y-1)<1e-10);
 assert.ok(Math.abs(data[left].x-1)>.2,'the ground vector counter-rotates with the rolling tyre');
 road.update({...state,z:1.2,airborne:true},1/30);
 assert.ok(data.every(v=>v.w===0));
}
console.log('PASS tyre flex: 8 kits, axle and side load transfer, rolling frame, airborne release, shared shadow deformation');
