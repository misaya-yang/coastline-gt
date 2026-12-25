import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';

for(const circuitId of ['desert','bayin']){
 const scene=new T.Scene();
 const track=createTrack(T,scene,{quickArt:true,circuitId});
 const terrain=createTerrain(T,scene,track,{quickArt:true});
 const styles=new Set(),stoneColors=new Set();
 const matrix=new T.Matrix4(),point=new T.Vector3(),base=new T.Vector3(),color=new T.Color();
 let plants=0,stones=0;
 scene.traverse(mesh=>{
  if(!mesh.isInstancedMesh)return;
  const cactus=mesh.name.startsWith('Saguaro / ribbed');
  const rock=mesh.name.startsWith('Verge / embedded');
  if(!cactus&&!rock)return;
  const {position,normal}=mesh.geometry.attributes;
  assert(position.count>32&&normal.array.every(Number.isFinite),'rounded scenery must have valid normals');
  if(cactus){
   plants+=mesh.count;
   styles.add(mesh.name.split(':').pop());
  }else{
   stones+=mesh.count;
  }
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   base.setFromMatrixPosition(matrix);
   if(rock){
    mesh.getColorAt(i,color);
    stoneColors.add(color.getHexString());
    const centre=track.project(base.x,base.z);
    assert(Math.hypot(base.x-centre.x,base.z-centre.z)>track.width+3.3,'stones stay beyond the driven verge');
   }
   let lower=Infinity,upper=-Infinity;
   for(let j=0;j<position.count;j++){
    point.fromBufferAttribute(position,j).applyMatrix4(matrix);
    const clearance=point.y-terrain.renderedGroundY(point.x,point.z);
    lower=Math.min(lower,clearance);
    upper=Math.max(upper,clearance);
   }
   assert(lower<-.01&&upper>.012,`${circuitId} ${mesh.name} is seated in the rendered ground`);
  }
 });
 assert(stones>0&&stoneColors.size>=4);
 if(circuitId==='desert'){
  assert(plants>0&&styles.size===4,'mix solitary and asymmetric branching forms');
 }else{
  assert.equal(plants,0,'saguaros belong only in Red Mesa');
 }
 console.log(circuitId,{plants,stones,verifiedContacts:plants+stones});
}
