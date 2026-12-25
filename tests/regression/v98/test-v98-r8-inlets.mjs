import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadCar} from '../../../assets/cars/r8/loader.mjs';

const kit=await loadCar(T),root=new T.Group();
kit.mount('body',root);
const meshFor=name=>root.children.filter(mesh=>mesh.material?.name==='r8 / '+name);
const names=['cap-alloy','cap-seat','inlet-duct','inlet-screen','grille-lip','grille-ribs'];
for(const name of names){
 const parts=meshFor(name);
 assert.equal(parts.length,1,name+' is batched in the R8 body');
 const geometry=parts[0].geometry;
 assert(geometry.index.count>0 && geometry.index.count%3===0);
 assert([...geometry.attributes.position.array,...geometry.attributes.normal.array].every(Number.isFinite));
}

const [fuel]=meshFor('cap-alloy'),cap=new T.Box3().setFromBufferAttribute(fuel.geometry.attributes.position);
assert(cap.max.x<-.60 && cap.min.y>.91 && cap.max.y<1.02 && cap.min.z>-.76 && cap.max.z<-.63);
root.updateMatrixWorld(true);
const z=-.7,y=.966;
const ray=(origin,direction,targets)=>new T.Raycaster(new T.Vector3(...origin),new T.Vector3(...direction)).intersectObjects(targets);
assert(ray([-1.3,y,z],[1,0,0],[fuel]).length>0,'right-side fuel door presents its face');
assert.equal(ray([1.3,y,z],[-1,0,0],[fuel]).filter(hit=>hit.distance<1.3).length,0,'no mirrored fuel door');

const [screen]=meshFor('inlet-screen'),positions=screen.geometry.attributes.position;
for(const sign of [-1,1]){
 const nearSide=[];
 for(let i=0;i<positions.count;i++){
  if(positions.getX(i)*sign>.82 && positions.getZ(i)<-.20)nearSide.push(positions.getX(i)*sign);
 }
 assert(Math.min(...nearSide)<.875 && Math.max(...nearSide)>.90,'each side screen extends into the blade return');
}

const [grille]=meshFor('grille-ribs'),[duct]=meshFor('inlet-duct');
const hits=ray([.039,.305,3],[0,0,-1],[grille,duct]);
const ribs=hits.find(hit=>hit.object===grille);
const shroud=hits.find(hit=>hit.object===duct);
assert(ribs && shroud && shroud.distance-ribs.distance>.04,'radiator shroud sits behind the grille bars');
assert.equal(kit.footprint.model,'r8');
assert.equal(kit.corners.length,4);
console.log('R8: single right-side fuel door, mirrored recessed side screens and separated grille/shroud PASS.');
