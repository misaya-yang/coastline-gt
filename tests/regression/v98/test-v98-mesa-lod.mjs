import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeSurvey} from '../../../assets/terrain/mesa-survey/survey.mjs';
import {buildField} from '../../../src/world/mesa/field.mjs';
import {reflectionTiles,beyondFilm} from '../../../src/render/reflector-terrain.mjs';

const track=createTrack(T,new T.Scene(),{circuitId:'desert',quickArt:true});
const bytes=gunzipSync(readFileSync(new URL('../../../assets/terrain/mesa-survey/fruita-dem.bin.gz',import.meta.url)));
const survey=decodeSurvey(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
assert.equal(survey.rimCorrection(-21,431),-11.25,'the bare-earth recess is retained at the cliff toe');
assert.equal(survey.rimCorrection(-80,431),0);
const light=new T.Vector3(.707,.48,.707).normalize();
const camera=new T.PerspectiveCamera(53,16/9,1,4500);
const start=track.sample(0);
camera.position.set(start.x,17,start.z-8);
camera.lookAt(start.x,19,start.z+31);
camera.updateMatrixWorld(true);
const frustum=new T.Frustum().setFromProjectionMatrix(
 new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
);
const stations=[
 [150,[9.7096626,8.4500708,8.4501221,8.4502534,10.0654498]],
 [450,[9.2219203,11.0671206,11.0684645,11.0698417,10.3656931]],
 [625,[17.2691865,18.9288887,18.9331981,18.9353079,21.5438586]],
 [1180,[34.3793726,29.7597254,29.7668596,29.7579977,34.5788966]],
];
const offsets=[-18,-8,0,8,18];
const ray=new T.Raycaster(),from=new T.Vector3(),down=new T.Vector3(0,-1,0);
const visibleTris=[];
for(const low of [false,true]){
 const field=buildField(T,track,survey,light,[],{low}),group=new T.Group();
 // On the loose inner divide, the nearest station jumps between legs.
 // A tall isolated fin here was a discontinuity in engineering, not a scarp.
 let worst=0,points=0;
 for(let z=119;z<166;z++)for(let x=-9;x<49;x++){
  const q=field.near(x,z);
  if(!q||q.d<25||q.d>38)continue;
  const h=field.ground;
  worst=Math.max(worst,2*h(x,z)-h(x-3,z)-h(x+3,z),2*h(x,z)-h(x,z-3)-h(x,z+3));
  points++;
 }
 assert(points>1400&&worst<4.5,'no narrow ridge at the 920 m switchback');
 field.mount(group,new T.MeshBasicMaterial());
 group.updateMatrixWorld(true);
 field.update(camera);
 const count=()=>group.children.reduce((total,o)=>total+o.geometry.index.count/3,0);
 const visible=group.children.filter(o=>frustum.intersectsObject(o));
 visibleTris.push(visible.reduce((total,o)=>total+o.geometry.index.count/3,0));
 for(const o of group.children){
  assert(o.geometry.index.array instanceof Uint16Array);
  assert.deepEqual(Object.keys(o.geometry.attributes),['position','normal','mesaRange','mesaLight']);
 }
 const initial=count();
 const tiles=reflectionTiles(group);
 const original=group.children.map(mesh=>mesh.geometry.index);
 tiles.begin();
 if(low)assert.equal(count(),initial);
 else{
  assert(count()<initial*.4,'paint probe uses a decimated lattice');
  for(const {geometry} of group.children){
   const n=geometry.getAttribute('position').count;
   assert(geometry.index.array.every(i=>i<n),'reflection shares the source position buffer');
  }
 }
 tiles.end();
 assert(group.children.every((mesh,i)=>mesh.geometry.index===original[i]),'restore original LOD');
 if(!low){
  tiles.begin(camera);
  assert(group.children.some(mesh=>!mesh.visible));
  for(const mesh of group.children.filter(o=>!o.visible)){
   const box=mesh.geometry.boundingBox;
   assert(beyondFilm(box,camera.matrixWorldInverse.elements));
   assert(box.clone().applyMatrix4(camera.matrixWorldInverse).max.z < -138);
  }
  tiles.end();
  assert(group.children.every((mesh,i)=>mesh.visible&&mesh.geometry.index===original[i]));
 }
 field.update({position:new T.Vector3(622,100,1430),fov:45});
 assert.notEqual(count(),initial,'geometry must select a different measured approximation when the view moves');
 assert(field.ground(-12,425)>167&&field.ground(-12,425)<176,
  'the measured left cliff crest emerges above the wide engineering bench');

 function groundHits(x,z){
  const tiles=group.children.filter(({geometry:{boundingBox:{min,max}}})=>
   x>=min.x&&x<=max.x&&z>=min.z&&z<=max.z);
  ray.set(from.set(x,900,z),down);
  return ray.intersectObjects(tiles);
 }
 // Heights from the detailed road mesh before the quality tiers were introduced.
 for(const [station,saved] of stations){
  const {x,z,yaw}=track.sample(station);
  for(let j=0;j<offsets.length;j++){
   const X=x+Math.cos(yaw)*offsets[j],Z=z-Math.sin(yaw)*offsets[j];
   const ground=field.ground(X,Z),hit=groundHits(X,Z)[0];
   assert(Math.abs(ground-saved[j])<1e-6);
   assert(hit&&Math.abs(hit.point.y-ground)<1e-6);
  }
 }
 // Shared edges must remain coincident with different active triangle sizes.
 let comparable=0;
 for(const {geometry:{boundingBox:{min,max}}} of group.children){
  const hits=groundHits(min.x,(min.z+max.z)*.5);
  assert(hits.length>=1);
  for(const hit of hits.slice(1)){
   comparable++;
   assert(Math.abs(hit.point.y-hits[0].point.y)<1e-6);
  }
 }
 assert(comparable>70);
}
assert(visibleTris[0]<1050000&&visibleTris[1]<visibleTris[0],
 'reduce the launch-view terrain workload in both tiers');
console.log('Mesa measured terrain LOD preserves contact and stitched edges',visibleTris);

// A graded apron used to reproduce the old unexcavated plateau at a
// constant distance from the road on both sides of the return bend.
const lowered=buildField(T,track,survey,light,[],{low:false});
for(const side of [-1,1]){
 const p=track.sample(1764),offset=side*20;
 const x=p.x+Math.cos(p.yaw)*offset,z=p.z-Math.sin(p.yaw)*offset;
 assert(lowered.ground(x,z)<p.y+5.7,'the old 20 m earthwork no longer forms a parallel ridge');
}
