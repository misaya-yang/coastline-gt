import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createFoliage} from '../../../src/world/foliage.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {placeGinestrePineGroves,refineCoastalCrowns} from '../../../assets/terrain/ginestre-verge.mjs';

const group = new T.Group();
const foliage = createFoliage(T,group,{quickArt:true,coastal:true});
foliage.plant(0,0,0,'pine',7,8,6,0,new T.Color(0x9aa39b),0);
foliage.seal();
const [nearBark,near,farBark,far] = group.children;
const baseline = group.children.map(mesh => {
 const g = mesh.geometry;
 g.computeBoundingBox();
 return {indices:g.index.count, box:g.boundingBox.clone(), matrix:mesh.instanceMatrix,
  positions:g.attributes.position.array.slice(), shadow:mesh.castShadow};
});

refineCoastalCrowns(T,group);
assert.equal(near.geometry.index.count,baseline[1].indices);
assert.equal(far.geometry.index.count,2*baseline[3].indices);
assert.ok(near.geometry.boundingBox.min.y < baseline[1].box.min.y-.13,
 'the lower needle layer interrupts the bare stem in the close view');
assert.ok(Math.abs(near.geometry.boundingBox.min.y-far.geometry.boundingBox.min.y)<.08,
 'the lower crown stays in the same position during the LOD handoff');
assert.ok(near.geometry.boundingBox.max.y > baseline[1].box.max.y-.055,
 'retain the height and scalloped envelope of the living outer canopy');
for(const bark of [nearBark,farBark]){
 const source=baseline[group.children.indexOf(bark)].positions;
 const p=bark.geometry.attributes.position;
 assert.ok(p.array.some((x,i)=>x!==source[i]),'the woody forks follow the sprays');
 for(let i=0;i<p.count;i++)if(source[i*3+1]<=.052){
  assert.equal(p.getX(i),source[i*3]);
  assert.equal(p.getY(i),source[i*3+1]);
  assert.equal(p.getZ(i),source[i*3+2]);
 }
}
for(let i=0;i<baseline.length;i++){
 const mesh=group.children[i], g=mesh.geometry;
 assert.equal(mesh.instanceMatrix,baseline[i].matrix);
 assert.equal(mesh.castShadow,baseline[i].shadow);
 assert.ok(g.attributes.normal.array.every(Number.isFinite)&&g.boundingSphere.radius<.90);
}
const camera = new T.PerspectiveCamera(50,16/9,.1,400);
camera.position.set(0,5,15);
camera.lookAt(0,4,0);
foliage.update(camera,true);
assert.equal(near.count,1);
camera.position.set(0,9,92);
camera.lookAt(0,4,0);
foliage.update(camera,true);
assert.equal(far.count,1);
const farPositions=far.geometry.attributes.position.array.slice();
refineCoastalCrowns(T,group);
assert.deepEqual(far.geometry.attributes.position.array,farPositions,'sealing twice does not deepen the foliage');

const track=createTrack(T,new T.Scene(),{circuitId:'ginestre',quickArt:true});
const high=[],low=[];
for(const [target,setting] of [[high,false],[low,true]]){
 const count=placeGinestrePineGroves(track,(x,z,key,size)=>{
  const {s,lateral}=track.project(x,z);
  assert.equal(key,'pine');
  assert.ok(Math.abs(lateral)>track.width+26&&size<5.7);
  assert.ok((s>158&&s<345&&lateral>0)||(s>925&&s<1080&&lateral<0));
  assert.ok(target.every(([a,b])=>(a-x)**2+(b-z)**2>=7.2**2));
  target.push([x,z]);
 },{low:setting});
 assert.equal(count,target.length);
}
assert.ok(high.length>=20&&low.length>=12&&low.length<high.length);
assert.ok(low.every(([x,z])=>high.some(([a,b])=>a===x&&b===z)));
console.log('PASS Ginestre stone pine root contact, volumetric near/far crowns, bounds and grouped hillside planting');
