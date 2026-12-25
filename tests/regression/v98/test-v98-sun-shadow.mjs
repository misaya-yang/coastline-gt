import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {followSun} from '../../../src/render/sun-shadow.mjs';
const sun=new T.DirectionalLight();
Object.assign(sun.shadow.camera,{left:-48,right:48,bottom:-48,top:48,near:.1,far:290});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.mapSize.set(1024,1024);
const camera=new T.PerspectiveCamera(),drive=followSun(T,sun,new T.Vector3(-.76,.31,.53));
const fixed=new T.Vector3(21,13,-38),screen=new T.Vector3();
let first;
for(let i=0;i<240;i++){
 camera.position.set(20+i*.103,11+.12*Math.sin(i*.09),-20-i*.07);
 camera.rotation.y=.17+i*.001;
 drive(camera);
 sun.shadow.updateMatrices(sun);
 screen.copy(fixed).applyMatrix4(sun.shadow.matrix).multiplyScalar(1024);
 first??=screen.clone();
 for(const d of [screen.x-first.x,screen.y-first.y]){
  assert.ok(Math.abs(d-Math.round(d))<1e-6,'static detail must move by whole shadow texels');
 }
 assert.ok(sun.shadow.getFrustum().containsPoint(camera.position),'keep the close car within the sun map');
}
assert.ok(screen.distanceTo(first)>15);
console.log('PASS sunlight projection remains fixed across 240 moving and turning views.');
