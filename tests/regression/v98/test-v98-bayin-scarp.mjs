import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {createTrack} from '../../../src/world/track.mjs';

for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'bayin',quickArt:low});
 const world=createTerrain(T,scene,track,{low});
 await world.scansReady;
 const beds=[];
 scene.traverse(mesh=>{if(mesh.userData.rock96?.id==='bayin')beds.push(mesh);});
 assert.equal(beds.length,6);
 for(const mesh of beds){
  const {index,attributes:{position}}=mesh.geometry;
  const {heightField,M,N}=mesh.userData.rock96;
  assert(heightField);
  const shelf=scene.getObjectByName('gorgeBedding'+mesh.userData.rock96.idx+' / faceScan');
  assert(shelf?.count>0,'exposed shelves on the graded bank');
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0)),m=new T.Matrix4();
  for(let n=0;n<shelf.count;n++){
   shelf.getMatrixAt(n,m);
   const up=new T.Vector3().setFromMatrixColumn(m,1).normalize();
   assert(up.y>.52,'do not expose a vertical edge of the open shelf scan');
   for(const u of [-.38,0,.38])for(const v of [-.41,0,.41]){
    const pt=new T.Vector3(u,-.24,v).applyMatrix4(m);
    ray.ray.origin.set(pt.x,pt.y+10,pt.z);
    const front=ray.intersectObject(mesh,false)[0];
    const support=Math.max(front?.point.y??-Infinity,world.renderedGroundY(pt.x,pt.z));
    assert(pt.y<support,'lower part of the shelf is inside the rendered ground or rock face');
    assert(Math.abs(track.project(pt.x,pt.z).lateral)>track.width+4,'scanned ledge stays outside the shoulder');
   }
  }
  for(let i=0;i<index.count;i+=3){
   const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
   const bx=position.getX(b)-position.getX(a),cx=position.getX(c)-position.getX(a);
   const bz=position.getZ(b)-position.getZ(a),cz=position.getZ(c)-position.getZ(a);
   assert(bz*cx-bx*cz>0,'tight-turn rock faces stay upward and never fold across each other');
  }
  for(let i=0;i<position.count;i++){
   const px=position.getX(i),py=position.getY(i),pz=position.getZ(i);
   const base=world.renderedGroundY(px,pz);
   const away=Math.abs(track.project(px,pz).lateral)-track.width;
   if(away<8.4)assert(py<base+.014,'keep the raised bank away from the rail');
   if(i<M||i%M===0||i%M===M-1||i>=N*M)assert(py<base-.62,'outer boundary lies below drawn terrain');
  }
 }
}
console.log('Bayin hairpin scarp has a consistent projection, buried edge and protected shoulder in both quality tiers.');
