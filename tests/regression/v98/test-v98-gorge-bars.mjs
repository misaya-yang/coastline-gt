import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {installUnsealedFinish} from '../../../assets/track/asphalt/unsealed.mjs';
import {gorgeBars} from '../../../assets/track/asphalt/regional-course.mjs';
const route=createTrack(T,null,{circuitId:'yunling'});
const contacts=route.surfaceSegments.filter(b=>/gravel/i.test(b.type));
assert.equal(contacts.length,2);
assert.deepEqual(gorgeBars(route),contacts.flatMap(b=>[b.start,b.end]));
for(const b of contacts){
 const compact=b.type==='packedGravel';
 const material=new T.MeshStandardMaterial();
 installUnsealedFinish(T,material,route,compact);
 const shader={...T.ShaderLib.standard,uniforms:{}};
 material.onBeforeCompile(shader,null);
 const ends=shader.uniforms.looseEnds.value;
 assert.deepEqual(ends.toArray(),[b.start,b.end]);
 assert.equal(route.surfaceType(ends.x+.001),b.type);
 assert.equal(route.surfaceType(ends.y-.001),b.type);
 assert.notEqual(route.surfaceType(ends.x-.001),b.type);
 assert.notEqual(route.surfaceType(ends.y+.001),b.type);
}
console.log('Both river and col seal transitions match the gravel contact intervals.');
