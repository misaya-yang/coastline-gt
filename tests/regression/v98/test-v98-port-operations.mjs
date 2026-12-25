// Site checks for the two browser audit views. No synthetic image is used as
// a visual pass: projection is only an assertion about the edited locations.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {buildHarborYards} from '../../../assets/terrain/port-buildings.mjs';

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'city',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true});await terrain.scansReady;
const lanes=buildHarborYards(T,scene,track,terrain.renderedGroundY);
assert.equal(lanes.userData.routes.length,2);
assert(lanes.userData.routes.every(r=>r.length>55&&r.roadClearance>7));
const vertices=lanes.geometry.getAttribute('position');
for(let i=0;i<vertices.count;i++){
  const x=vertices.getX(i),z=vertices.getZ(i);
  assert(Math.abs(vertices.getY(i)-terrain.renderedGroundY(x,z)-.024)<.002);
}
const q=track.sample(404.089),camera=new T.PerspectiveCamera(54,16/9,.1,540);
const forward=new T.Vector3(Math.sin(q.yaw),0,Math.cos(q.yaw));
camera.position.set(q.x,q.y+1.1,q.z).addScaledVector(forward,1.10);
camera.lookAt(new T.Vector3(q.x,q.y+.72,q.z).addScaledVector(forward,24));
camera.updateMatrixWorld(true);
const head=scene.getObjectByName('Meridian / north transfer refrigeration headhouse');
const transform=new T.Matrix4(),center=new T.Vector3(),visible=[];
assert(head?.count>0,'replacement tower is installed in production scene');
for(let i=0;i<head.count;i++){
  head.getMatrixAt(i,transform);
  center.setFromMatrixPosition(transform);
  if(Math.abs(center.x+70)<8&&Math.abs(center.z-173.5)<8)visible.push(center.clone().project(camera));
}
assert(visible.some(p=>p.x>.0&&p.x<.34&&p.y<.73&&p.z<1),'processing block sits in the old central office sightline');
for(const name of [
  'Meridian / north transfer insulated masonry','Meridian / north transfer steel shells',
  'Meridian / north transfer clerestory bases','Meridian / north transfer loading steps',
  'Meridian / north transfer maintenance upper wing'
])assert(scene.getObjectByName(name),'visible industrial type or working frontage: '+name);
console.log(JSON.stringify({serviceRoutes:lanes.userData.routes,headhouseScreen:visible.map(v=>v.toArray().map(x=>+x.toFixed(2)))}));
