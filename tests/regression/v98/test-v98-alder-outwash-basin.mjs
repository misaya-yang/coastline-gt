import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {alderOutwashApron,alderOutwashAt,alderOutwashCourses,alderOutwashDecks,alderOutwashGrade,growAlderOutwash} from '../../../assets/terrain/alder-outwash-basin.mjs';
import {mountAlderFloodplain} from '../../../assets/terrain/alder-reaches.mjs';

const raw=gunzipSync(await readFile(new URL('../../../assets/terrain/grand/alder-divide.bin.gz',import.meta.url)));
const divide=decodeDivide(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
for(const course of alderOutwashCourses){
 assert(course.every((point,index)=>!index||point[2]<course[index-1][2]),'both water branches drain downhill');
}
assert.equal(alderOutwashGrade(229,-681,25),0,'the road cut and steel foundation lie outside the added relief');
assert(alderOutwashApron(129,-436)>.60&&alderOutwashApron(98,-440)===0,
 'the compacted work lane joins the timber apron without extending over the race course');

for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',layout:'grand',quickArt:true});
 track.divideElevation=divide;
 const terrain=createTerrain(T,scene,track,{quickArt:true,low});
 const grade=terrain.renderedGroundY,original=terrain.groundY.beforeSouthCut;
 assert(grade(229,-681)-original(229,-681)>7,'the till shoulder changes the actual drawn triangles');
 for(const [x,z] of [[43,-376],[69,-387],[-4,-450]]){
  const fields=alderOutwashAt(x,z);
  assert(fields.water>.6&&grade(x,z)<fields.level-.28,'the wet bed remains below its water mesh');
 }
 const deck=alderOutwashDecks(track,grade);
 assert.equal(deck.length,2);
 assert(deck.every(p=>p.y>=grade(p.x,p.z)&&track.project(p.x,p.z).lateral>19));
 const trees={conifers:[],riparian:[],ridge:[]};
 growAlderOutwash(track,trees,grade,low);
 assert(trees.riparian.some(tree=>tree.outwash&&tree.vineMaple)&&trees.conifers.some(tree=>tree.old&&tree.height>23));
 for(const tree of Object.values(trees).flat())assert(tree.y<grade(tree.x,tree.z));
 const parent=new T.Group(),floodplain=mountAlderFloodplain(T,parent,track,grade,low);
 const water=parent.children.filter(mesh=>mesh.name.startsWith('Alder settling')&&mesh.name.endsWith('glacial gravel riffles'));
 assert.equal(water.length,2);
 for(const mesh of water){
  const p=mesh.geometry.attributes.position;
  assert(mesh.geometry.index.count/3>400&&mesh.geometry.index.count/3<(low?920:2420));
  for(const index of mesh.geometry.index.array){
   assert(Math.abs(track.project(p.getX(index),p.getZ(index)).lateral)>track.width+13,
    'the visible water surface stays outside the rail corridor');
  }
 }
 floodplain.dispose();
}
console.log('Alder Return outwash bed, side bay, till shoulder, mixed crowns and clearance PASS.');
