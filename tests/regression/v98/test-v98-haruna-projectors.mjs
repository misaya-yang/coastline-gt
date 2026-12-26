import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createNightLighting} from '../../../src/render/night-lighting.mjs';

// The downhill right at the warning board sends the original hotspot into
// the outside guard rail. Compare the lane against the two actual projectors
// and the common ray used to light rain in the volume pass.
const track=createTrack(T,null,{circuitId:'akina',quickArt:true});
const scene=new T.Scene();
const rig=createNightLighting(T,scene,track,{weather:'rain',footprint:{model:'gtr'}});
const {axis,side,origin,profile}=rig.rainProjectors;
const lamps=scene.getObjectsByProperty('isSpotLight',true);
assert.equal(lamps.length,2);
for(const s of [1438,1678,2512]){
 const p=track.sample(s),grade=Math.atan(track.sample(s+.5).y-track.sample(s-.5).y);
 const pose={...p,s,y:track.surfaceY(s,0),roadPitch:grade,speed:16.9};
 rig.update(pose,null,0);
 const up=new T.Vector3().crossVectors(axis.value,side.value);
 const ahead=track.sample(s+25);
 const centre=new T.Vector3(ahead.x,track.surfaceY(s+25,0),ahead.z).sub(origin.value);
 assert(Math.abs(centre.dot(side.value))<1.5,'hotspot stays inside the lane at 25 m');
 assert(Math.abs(centre.dot(up))<.32,'road crown stays in the forward lobe through changes in grade');
 assert(axis.value.y<Math.sin(grade),'no lofting above the local gradient');
 for(const light of lamps){
  const forward=light.target.position.clone().sub(light.position).normalize();
  assert(forward.dot(axis.value)>.999 && light.map===profile.value);
 }
 const vehicleLeft=new T.Vector3(Math.cos(p.yaw),0,-Math.sin(p.yaw));
 const bend=Math.abs(vehicleLeft.dot(axis.value));
 const original=axis.value.clone();
 rig.update({...pose,x:p.x+vehicleLeft.x*2,z:p.z+vehicleLeft.z*2,lateral:2},null,0);
 assert(original.distanceTo(axis.value)<1.e-6,'changing lanes does not point the beam back at the centre stripe');
 rig.update({...pose,airborne:true},null,0);
 assert(Math.abs(vehicleLeft.dot(axis.value))<1.e-6,'do not steer lamps toward a road below an airborne car');
 if(s===1438)assert(bend>.15);
}
rig.dispose();
console.log('Haruna headlights follow the illuminated lane and share the rain-volume axis.');
