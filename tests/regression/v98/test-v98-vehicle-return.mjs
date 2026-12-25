import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {deckPlane,installVehicleReturn,mirrorCamera} from '../../../src/render/vehicle-return.mjs';
const eye=new T.PerspectiveCamera(53,16/9,.12,3100),mirror=new T.PerspectiveCamera(),look=new T.Vector3();
const floor=new T.Plane(),P=new T.Vector3();
for(const circuitId of ['ginestre','akina','alpine','city','forest','bayin','desert']){
 const track=createTrack(T,null,{circuitId});
 for(let i=0;i<16;i++){
  const s=track.length*i/16,p=track.sample(s);
  P.set(p.x,track.surfaceY(s,0),p.z);
  deckPlane(T,track,s,floor);
  assert(Math.abs(floor.distanceToPoint(P))<1e-5&&floor.normal.y>.85);
  const forward=new T.Vector3(Math.sin(p.yaw),0,Math.cos(p.yaw)).projectOnPlane(floor.normal).normalize();
  eye.position.copy(P).addScaledVector(forward,-6).addScaledVector(floor.normal,1.35);
  eye.lookAt(P);mirrorCamera(T,eye,floor,mirror,look);
  assert(Math.abs(floor.distanceToPoint(mirror.position)+1.35)<1e-6);
  const a=P.clone().addScaledVector(floor.normal,.06).project(mirror);
  const b=P.clone().addScaledVector(floor.normal,-.06).project(mirror);
  assert(b.z< -1&&a.z> -1,'below-deck occluders clip before the tyre is reflected');
  const hub=P.clone().addScaledVector(floor.normal,.34),image=hub.clone().project(mirror);
  const virtual=hub.addScaledVector(floor.normal,-.68).project(eye);
  assert(Math.abs(image.x+virtual.x)<1e-5&&Math.abs(image.y-virtual.y)<1e-5,'return follows road grade and bank');
 }
}
for(const port of [true,false]){
 const material=new T.ShaderMaterial({
  fragmentShader:'// A wet chip-seal\ncol=rainReflection(col,point,norm,1.-src.a);',
 });
 const uniforms={};
 const mirror=installVehicleReturn(T,{},material,uniforms,{port});
 assert.equal(Object.keys(uniforms).sort().join(','),
  'returnClip,returnDepth,returnEnabled,returnInverse,roadPlane,underside',
  'the port reuses the same two existing reflection samplers');
 if(port){
  assert(material.fragmentShader.includes('col=portWaterReturn(col,point,norm,dx,dy,1.-src.a);'));
  assert(material.fragmentShader.includes('abs((worldAxes*dx).xz)+abs((worldAxes*dy).xz)'),
   'metal and tyre image distortion follows the projected road footprint');
  assert(!material.fragmentShader.includes('vehicleFilm(col,rainReflection'));
 }else{
  assert(!material.fragmentShader.includes('portWaterReturn'));
  assert(material.fragmentShader.includes('vehicleFilm(col,rainReflection'));
 }
 mirror.dispose();material.dispose();
}
console.log('PASS planar projection, underside rejection, and port-only wet return using the same samplers');
