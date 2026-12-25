import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {growGinestreCrown} from '../../../assets/terrain/ginestre-crowns.mjs';
import {ginestreSeaMaterial} from '../../../assets/terrain/ginestre-sea.mjs';

const scene = new T.Scene();
const track = createTrack(T,scene,{circuitId:'ginestre',quickArt:true});
const terrain = createTerrain(T,scene,track,{coastArt,quickArt:true,photographicSky:true});
await terrain.scansReady;

for(const [x,z] of [[410,30],[374,641],[685,-9],[1113,159]]) {
 assert.equal(coastArt.surveyedGinestreUplands(x,z,68,29),68,
  'Survey does not change the lane or its landings');
 assert.equal(coastArt.ginestreErosion(x,z,track.width+4,track.width),0);
}
assert(coastArt.surveyedGinestreUplands(600,422,71,250)>105,'retain the measured fore-ridge');
assert(coastArt.surveyedGinestreUplands(600,422,71,250)-
       coastArt.surveyedGinestreUplands(600,915,71,250)>19,'retain the surveyed saddle');
assert.equal(coastArt.surveyedGinestreUplands(102,120,69,200),69,'terrain fields stay route-local');

const hardwoods=terrain.group.children.filter(o=>o.userData.ginestreUplandForest);
assert.ok(hardwoods.length>=10&&hardwoods.length<=55);
const stats=terrain.group.userData.ginestreUplandWoods;
assert.ok(stats.trees>1800&&stats.triangles<40000,'distant forest geometry stays within the sector budget');
assert.ok(hardwoods.every(o=>o.geometry.boundingSphere.radius<255));
const snapshot = hardwoods.flatMap(o => {
 const p=o.geometry.attributes.position;
 const sample=[];
 const cards=o.userData.cardsPerCrown;
 assert.equal(cards,4);
 assert.equal(o.geometry.attributes.uv.count,p.count);
 assert.equal(o.material.alphaTest,.21);
 for(let i=0;i<p.count;i+=cards*4*9)sample.push([
  (p.getX(i)+p.getX(i+1))*.5,p.getY(i),(p.getZ(i)+p.getZ(i+1))*.5,
 ]);
 return sample;
});
assert.ok(snapshot.length>180);
for(const [x,y,z] of snapshot)assert.ok(y>=terrain.renderedGroundY(x,z)-.3 && Math.abs(track.project(x,z).lateral)>77);

const l=terrain.group.getObjectByName('Ginestre / Faro delle Vele');
assert(l,'the landfall marker uses the new supported model');
const base=l.getObjectByName('Ashlar retaining plinth');
let foot=Infinity;
for(let i=0;i<base.geometry.attributes.position.count;i++)foot=Math.min(foot,base.position.y+base.geometry.attributes.position.getY(i));
assert(foot< terrain.renderedGroundY(l.position.x,l.position.z)-l.position.y-.25);
assert.equal(l.getObjectByName('Dodecagonal lantern glazing').geometry.parameters.radialSegments,12);
const optic=l.getObjectByName('Apparatus / catadioptric Fresnel lens');
optic.geometry.computeBoundingBox();
assert.ok(optic.geometry.boundingBox.max.y < 14.51 && optic.geometry.boundingBox.min.y > 12.43);

const pineYoung=growGinestreCrown(T,{kind:'pine',variant:1});
const pineMature=growGinestreCrown(T,{kind:'pine',variant:0});
for(const tree of [pineYoung,pineMature]){
 const [wood,leaf]=tree.near,[reducedWood,reducedLeaf]=tree.far;
 assert(wood.boundingBox.min.y<-.048&&reducedWood.boundingBox.min.y<-.048);
 assert(leaf.index.count>2*reducedLeaf.index.count);
 assert(Math.abs(leaf.boundingBox.max.y-reducedLeaf.boundingBox.max.y)<.15);
 assert([...wood.attributes.normal.array,...leaf.attributes.normal.array].every(Number.isFinite));
}
assert(pineMature.near[1].boundingBox.max.x-pineMature.near[1].boundingBox.min.x>
 pineYoung.near[1].boundingBox.max.x-pineYoung.near[1].boundingBox.min.x);
const sea=ginestreSeaMaterial(T,{coastT:terrain.sea.material.uniforms.coastT.value,shores:[],seaLevel:-17,
 sunlight:[-.797,.119,-.592],weather:'rain'});
assert.equal(sea.uniforms.stormWind.value,1);
assert.match(sea.fragmentShader,/sqrt\(9\.81\*waveNumber\)/);
assert.match(sea.fragmentShader,/vec3 transmission=exp\(/);
assert.match(sea.fragmentShader,/fwidth\(phase\)/);
console.log('PASS Ginestre measured watershed, route-bound woodlands, deep lantern and matched crown LODs');
