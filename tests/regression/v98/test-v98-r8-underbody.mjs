import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadCar} from '../../../assets/cars/r8/loader.mjs';

const originalFetch=globalThis.fetch;
globalThis.fetch=async url=>new Response(await readFile(url));
let kit;
try{kit=await loadCar(T);}finally{globalThis.fetch=originalFetch;}
const body=new T.Group();
kit.mount('body',body);
body.updateMatrixWorld(true);

const floor=body.children.filter(mesh=>/undertray|sill-return/.test(mesh.name));
assert.equal(floor.length,5,'The production body mounts three pressings, two sill returns in one mesh, and rivets');
const ray=new T.Raycaster(),up=new T.Vector3(0,1,0),origin=new T.Vector3();
function underneath(x,z,meshes=body.children){
 ray.set(origin.set(x,-.10,z),up);
 return ray.intersectObjects(meshes,true)[0];
}
for(const z of [-1.80,-1.40,-.98,-.80,-.36,0,.35,.70,.88,1.18,1.46,1.76]){
 for(const x of [-.46,-.25,0,.25,.46]){
  const hit=underneath(x,z);
  assert(hit&&hit.point.y>.11&&hit.point.y<.28,`Factory cavity still exposed at ${x}, ${z}`);
 }
}
for(const z of [-1.4,-.8,.7]){
 for(const x of [0,.25,.46]){
  const hit=underneath(x,z);
  assert(hit?.object.name.endsWith('-undertray'),`The pressing must occlude the former cabin hit at ${x}, ${z}`);
 }
}
for(const z of [-.62,-.34,.04,.34,.60])for(const side of [-1,1]){
 const join=underneath(side*.825,z,floor);
 assert(join&&join.point.y<.245,'The outer pressing and sill flange meet along the rocker');
}
const mid=body.getObjectByName('r8 / body / centre-undertray').geometry;
const y=mid.attributes.position;
const marks=[];
for(let i=0;i<y.count;i++)if(Math.abs(y.getZ(i))<.017)marks.push(y.getY(i));
assert(Math.max(...marks)-Math.min(...marks)>.05,'The centre pressing has physical depth across its ribs and returns');

// Bound the review by the production hub centres and wheel meshes. Probe
// both steering locks and the full wheel-centre contact travel in the game.
const scratch=new T.Vector3(),rotation=new T.Euler();
let samples=0;
for(const corner of kit.corners){
 const wheel=new T.Group();
 kit.mount(corner.id,wheel);
 const tyre=wheel.children.find(mesh=>mesh.name.endsWith('/ tyre'));
 const positions=tyre.geometry.attributes.position;
 const steering=corner.axle==='front'?[-.88,-.56,0,.56,.88]:[0];
 for(const angle of steering)for(const travel of [-.14,-.07,0,.07,.14]){
  rotation.y=angle;
  const axle=new T.Vector3().fromArray(corner.xyz).addScaledVector(up,travel);
  for(let i=0;i<positions.count;i+=2){
   scratch.fromBufferAttribute(positions,i).applyEuler(rotation).add(axle);
   if(scratch.y<.115||scratch.y>.29||Math.abs(scratch.x)>.89)continue;
   samples++;
   const hit=underneath(scratch.x,scratch.z,floor);
   assert(!hit||Math.abs(hit.point.y-scratch.y)>=.024,`Tyre reaches ${hit?.object.name} at ${corner.id}`);
  }
 }
}
assert(samples>2300);
console.log('PASS R8 belly pressings, sill returns, former cabin holes and swept wheel clearance');
