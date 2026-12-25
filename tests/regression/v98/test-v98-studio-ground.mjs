// A parked vehicle has weight on a level slab. Verify the contact model on
// the real render meshes separately from tyre forces during a race.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG,GAME_PROVIDERS} from '../../../src/catalog/game-catalog.mjs';
import {AXLES} from '../../../src/driving/vehicle-specs.mjs';
import {tyreDeflection} from '../../../src/vehicles/tyre-flex.mjs';
import {createShowroomStudio} from '../../../assets/lighting/studio/showroom.mjs';

for(const {id} of GAME_CATALOG.cars){
 const car=await GAME_PROVIDERS.createCar(T,new T.Scene(),{carId:id});
 assert.equal(car.model,id);
 const collect=()=>{
  const wheels=[];
  car.root.traverse(node=>{if(node.name.endsWith(' steering pivot'))wheels.push(node);});
  return wheels;
 };
 const wheels=collect();
 assert.equal(wheels.length,4);
 const axles=wheels.map(n=>n.position.toArray());
 car.park();
 const first=car.root.userData.studioPatches;
 car.park();
 assert.deepEqual(car.root.userData.studioPatches,first);
 assert.deepEqual(wheels.map(n=>n.position.toArray()),axles);
 const keys=new Set();
 for(let i=0;i<4;i++){
  const [x,z,width,halfLength]=first[i];
  const [cx,r,cz]=axles[i];
  const d=tyreDeflection({frontLoad:AXLES[id].frontMass},cz>0,Math.sign(cx),2.6,1.56,r);
  // Axial wheel offset is permitted. The load axis must pass through the
  // actual belt, and the shadow must be centred on the tyre, not the hub.
  assert.ok(Math.abs(cx-x)<width&&Math.abs(cz-z)<.01,id+' off-centre load axis');
  assert.ok(width>.065&&width<.2&&halfLength>.06&&halfLength<.15);
  assert.ok(Math.abs(Math.hypot(r-d,halfLength)-r)<1e-6);
  const spin=wheels[i].getObjectByName((cz>0?'front':'rear')+' | spin');
  const rubber=spin.children.find(o=>o.geometry?.attributes.coastWheelIndex);
  assert.ok(rubber?.material.customProgramCacheKey().includes('coastTyreFlex'),id+' static road load');
  const bound=new T.Box3().setFromObject(rubber,true);
  assert.ok(Math.abs(x-(bound.max.x+bound.min.x)/2)<1e-5&&Math.abs(z-(bound.max.z+bound.min.z)/2)<1e-5,id+' ground patch offset');
  assert.ok(Math.abs((bound.max.x-bound.min.x)*.435-width)<1e-5,id+' ground patch width');
  keys.add(rubber.geometry.attributes.coastWheelIndex.getX(0));
 }
 assert.equal(keys.size,4);
}

const scene=new T.Scene();
const renderer={shadowMap:{},extensions:{has:()=>false}};
const studio=createShowroomStudio(T,renderer,scene,()=>({fromScene:()=>({texture:new T.Texture(),dispose(){}}),dispose(){}}));
const floor=scene.getObjectByName('Showroom / polished concrete and live contact reflection');
floor.geometry.computeBoundingBox();
assert.ok(Math.abs(floor.geometry.boundingBox.min.y)<1e-6&&Math.abs(floor.geometry.boundingBox.max.y)<1e-6,
 'Studio slab and the wheel contact plane must share y=0');
const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
floor.material.onBeforeCompile(shader);
assert.equal(shader.uniforms.studioPatch.value.length,4);
assert.ok(shader.fragmentShader.includes('studioPatch[i]'));
studio.dispose();
console.log('All eight parked rigs load their tyres at the physical hub positions on the reflected slab.');
