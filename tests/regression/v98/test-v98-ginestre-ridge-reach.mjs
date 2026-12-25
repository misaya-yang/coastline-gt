import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';
import {gradeGinestreRidgeReach} from '../../../assets/terrain/ginestre-ridge-reach.mjs';

assert.equal(gradeGinestreRidgeReach(77,539,51,14,7),51,'leave the drivable ribbon and verge alone');
assert.ok(gradeGinestreRidgeReach(77,539,48,55,7)>52,'give the lower village a terrain-supported spur');

const totals=[];
for(const low of [false,true]){
 const scene=new T.Scene();
 const track=createTrack(T,scene,{circuitId:'ginestre',layout:'grand',quickArt:true});
 const terrain=createTerrain(T,scene,track,{quickArt:true,coastArt,low});
 await terrain.scansReady;
 scene.updateMatrixWorld(true);
 const reach=scene.getObjectByName('Ginestre / Colli tra le Baie');
 const stats=reach.userData.reach;
 assert.ok(stats.houses>=35&&stats.wallMetres>850&&stats.rows>=17&&stats.forest>=100);
 assert.ok(reach.getObjectByName('Ginestre / Riva del Belvedere'));
 assert.ok(reach.getObjectByName('Ginestre / stone bell tower and open belfry'));
 const matrix=new T.Matrix4(),vector=new T.Vector3(),position=new T.Vector3();
 let minimum=Infinity,triangles=0;
 reach.traverse(mesh=>{
  if(!mesh.isMesh)return;
  triangles+=mesh.geometry.index.count/3*(mesh.isInstancedMesh?mesh.count:1);
  const v=mesh.geometry.attributes.position;
  if(mesh.isInstancedMesh){
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);position.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
    assert.ok(position.y<terrain.renderedGroundY(position.x,position.z)+.18);
    minimum=Math.min(minimum,Math.abs(track.project(position.x,position.z).lateral)-track.width);
   }
   return;
  }
  for(let i=0;i<v.count;i+=3){
   vector.fromBufferAttribute(v,i).applyMatrix4(mesh.matrixWorld);
   assert.ok(Number.isFinite(vector.x+vector.y+vector.z));
   minimum=Math.min(minimum,Math.abs(track.project(vector.x,vector.z).lateral)-track.width);
  }
 });
 assert.ok(minimum>9,'the authored ridge meshes stay outside the road envelope');
 totals.push(triangles);
}
assert.ok(totals[1]<totals[0]*.69,'the lower-detail ridge uses reduced tree, wall and house geometry');
console.log('PASS coastal villages, terrace continuity, planted pine belts and road clearance',totals);
