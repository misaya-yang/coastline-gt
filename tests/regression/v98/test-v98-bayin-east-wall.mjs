import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {bayinAlluvium} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
function file(id){
 const b=gunzipSync(readFileSync(new URL('../../../assets/terrain/bayin/'+id+'.bin.gz',import.meta.url)));
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
const source=file('tianshan-field'),patch=file('east-wall');
const measured=decodeBayinField(source),wall=decodeBayinField(source,patch);
const trim=(x,z)=>wall(x,z).y-measured(x,z).y;
assert.throws(()=>decodeBayinField(source,patch.slice(0,-1)),/catchment/);
const delta=new Int8Array(patch);
assert.equal(delta.length,352*304);
for(let i=0;i<352;i++)assert.equal(Math.abs(delta[i])+Math.abs(delta[303*352+i]),0);
for(let i=0;i<304;i++)assert.equal(Math.abs(delta[i*352])+Math.abs(delta[351+i*352]),0);
for(const [x,z] of [[0,0],[-722,415],[754,284],[80,-1856],[523,-680]])assert.equal(trim(x,z),0);
const stations=[[350,-1450],[446,-1360],[654,-1210],[794,-1040],[935,-969],[980,-1020]];
const offsets=stations.map(p=>trim(...p));
assert(offsets[1]-offsets[2]>15,'preserve the western crest while lowering the saddle to its east');
assert(offsets[3]<-20,'moderate the oversteep east flank');
assert.equal(measured(654,-1210).y,decodeBayinField(source)(654,-1210).y,'the classic survey stays immutable');
for(const low of [false,true]){
 const track=createTrack(T,null,{circuitId:'bayin',layout:'grand',quickArt:low});
 function bake(field){
  const land=createTerrain(T,new T.Scene(),track,{low,quickArt:low});
  field.measuredDrainage=true;field.alluvium=bayinAlluvium(track,field);
  const meshes=land.group.children.filter(o=>o.name.startsWith('Verge / embedded '));
  const matrix=new T.Matrix4(),bounds=new T.Box3();
  assert(meshes.length>0);
  const xyz=meshes.map(o=>o.instanceMatrix.array.slice());
  land.groundY.setSurvey(field);
  let rocks=0,settled=0,floated=0,known=false;
  for(const [j,mesh] of meshes.entries()){
   const before=xyz[j],p=mesh.geometry.attributes.position;
   for(let k=0;k<mesh.count;k++){
    mesh.getMatrixAt(k,matrix);
    const [x,y,z]=matrix.elements.slice(12,15);
    assert.equal(x,before[k*16+12]);assert.equal(z,before[k*16+14]);
    bounds.copy(mesh.geometry.boundingBox).applyMatrix4(matrix);
    const terrain=land.renderedGroundY(x,z);
    if(Math.abs(y-before[k*16+13])>.001)settled++;
    if(bounds.min.y-y+before[k*16+13]>terrain+.01)floated++;
    if(Math.hypot(x-594.648,z+830.831)<.03){
     known=true;
     assert(bounds.max.y>terrain&&bounds.min.y<terrain,'the 5628 m scree must be partially embedded');
    }
    assert(bounds.min.y<terrain,'each final scree rock extends into the supporting slope');
    assert(mesh.boundingSphere.containsPoint(new T.Vector3(x,y,z))&&p.count>30);
    rocks++;
   }
  }
  if(field===wall){
   assert(known&&settled>25&&floated>1);
   console.log('Bayin rock footings',{low,rocks,settled,unsupportedBefore:floated});
  }
  return land.renderedGroundY;
 }
 const old=bake(measured),next=bake(wall);
 for(let s=0;s<track.length;s+=4){
  const p=track.sample(s);
  for(const d of [0,track.width+4,-track.width-4]){
   const x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
   assert.equal(old(x,z),next(x,z),'east ridge must leave both shoulders and road intact at station '+s);
  }
 }
 assert(next(654,-1210)<old(654,-1210)-16,'the height shift reaches the rendered mesh');
}
console.log('PASS surveyed east basin, both LODs, feathered patch and unaffected road.',offsets);
