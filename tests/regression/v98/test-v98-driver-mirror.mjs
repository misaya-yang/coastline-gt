import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {fitMirror} from '../../../src/render/driver-mirror.mjs';

// Use the production glass, including the Porsche and Nissan mirrors that
// share geometry with other parts. A missing or misplaced pane cannot pass
// with a replacement rectangle in the cockpit.
const hosts={
 '930':[.794,.947,.87,1.118],
 gt3:[.837,.976,.928,1.144],
 amggt:[.873,1.028,.957,null],
 r8:[.855,1.011,.884,null],
 gtr:[.842,1.021,.984,1.211],
 svj:[.903,1.107,.837,null],
 f40:[.89,1.04,.823,null],
 chiron:[.941,1.12,.916,1.046]
};
const localFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>new URL(url).protocol==='file:'
 ?new Response(await readFile(new URL(url))):localFetch(url,options);

const rigs=new Map();
try{
 for(const [model,[xMin,xMax,doorHeight,cabinHeight]] of Object.entries(hosts)){
  const {loadCar,load930,loadF40}=await import(`../../../assets/cars/${model}/loader.mjs`);
  const kit=await (loadCar??load930??loadF40)(T);
  const scene=new T.Scene(),root=new T.Group(),skin=new T.Group();
  scene.add(root);root.add(skin);
  kit.mount('body',skin);
  const mirror=fitMirror(T,skin,model);
  const door=skin.getObjectByName('Driver mirror / door');
  const cabin=skin.getObjectByName('Driver mirror / cabin');
  assert(door,`${model} has fused driver-side glass`);
  door.geometry.computeBoundingBox();
  const bounds=door.geometry.boundingBox,centre=bounds.getCenter(new T.Vector3());
  assert(bounds.min.x>=xMin-.003&&bounds.max.x<=xMax+.003,`${model} uses the driver-side glass bounds`);
  assert(Math.abs(centre.y-doorHeight)<.025,`${model} reflects on its actual side glass`);
  if(cabinHeight!==null){
   assert(cabin,`${model} keeps its production inner glass`);
   cabin.geometry.computeBoundingBox();
   assert(Math.abs(cabin.geometry.boundingBox.getCenter(new T.Vector3()).y-cabinHeight)<.014);
  }
  assert(!door.visible&&(!cabin||!cabin.visible));
  rigs.set(model,{scene,root,skin,mirror});
 }
}finally{globalThis.fetch=localFetch;}

// Crew-authored cabin glass may sit in a rotated or translated mounting
// group and can arrive without an index buffer.
const newCabin=rigs.get('r8');
newCabin.mirror.dispose();
const mount=new T.Group();
mount.position.set(0,1.055,.59);
mount.rotation.y=Math.PI;
newCabin.skin.add(mount);
const clearGlass=new T.Mesh(new T.PlaneGeometry(.168,.048).toNonIndexed(),new T.MeshBasicMaterial());
clearGlass.name='driver-rear-mirror-glass';
mount.add(clearGlass);
const fitted=fitMirror(T,newCabin.skin,'r8',[.322,.983,.132]);
const cabin=newCabin.skin.getObjectByName('Driver mirror / cabin');
cabin.geometry.computeBoundingBox();
assert(cabin.geometry.boundingBox.min.z>.588&&cabin.geometry.boundingBox.max.z<.591);
assert(cabin.geometry.boundingBox.getSize(new T.Vector3()).x<.17);
fitted.dispose();
assert(clearGlass.parent===mount&&clearGlass.visible);

const fixture=rigs.get('chiron');
const road=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
road.layers.enable(27);
fixture.scene.add(road);
const opponents=new T.Group(),rival=new T.Mesh(road.geometry,road.material);
opponents.name='Opponents | exterior';
fixture.scene.add(opponents);opponents.add(rival);
const previous=new T.WebGLRenderTarget(20,10);
let target=previous,face=3,mip=2,fail=false,passes=0;
const renderer={
 autoClear:false,
 extensions:{has:()=>true},
 shadowMap:{autoUpdate:true,needsUpdate:true},
 getRenderTarget:()=>target,
 getActiveCubeFace:()=>face,
 getActiveMipmapLevel:()=>mip,
 setRenderTarget(destination,cubeFace=0,mipLevel=0){target=destination;face=cubeFace;mip=mipLevel;},
 render(scene,camera){
  assert.equal(scene,fixture.scene);
  assert(!fixture.root.visible&&!this.shadowMap.autoUpdate&&!this.shadowMap.needsUpdate);
  assert(this.autoClear&&camera.layers.mask===1<<27&&camera.far<=72);
  assert(target.width<=256&&target.height===72);
  assert(rival.layers.test(camera.layers));
  passes++;
  if(fail)throw new Error('offscreen render failed');
 }
};
for(let i=0;i<60;i++)fixture.mirror.update(renderer,fixture.scene,1/60);
assert(passes>=7&&passes<=10);
assert.deepEqual(fixture.mirror.snapshot().visible,['door','cabin']);
const successful=passes;
fail=true;
for(let i=0;i<60;i++)fixture.mirror.update(renderer,fixture.scene,1/60);
assert.equal(passes,successful+1,'failed reflections fall back instead of retrying continuously');
assert.deepEqual(fixture.mirror.snapshot(),{drawn:successful,visible:[]});
assert(fixture.root.visible&&renderer.shadowMap.autoUpdate&&renderer.shadowMap.needsUpdate);
assert(!renderer.autoClear&&!rival.layers.isEnabled(27));
assert.deepEqual([target,face,mip],[previous,3,2]);
assert(road.visible&&opponents.visible,'fallback keeps the original scene');

for(const {mirror} of rigs.values())mirror.dispose();
previous.dispose();
console.log('PASS fitted production mirrors, rear-view budget, and exceptional renderer state recovery');
