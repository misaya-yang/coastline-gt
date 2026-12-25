import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeSurvey95} from '../../../assets/terrain/survey-relief.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'akina',quickArt:true});
const world=createTerrain(T,scene,track);
const survey=gunzipSync(readFileSync(new URL('../../../assets/terrain/regions/akina-survey95.bin.gz',import.meta.url)));
world.groundY.setSurvey(decodeSurvey95(survey.buffer.slice(survey.byteOffset,survey.byteOffset+survey.byteLength)));
await world.scansReady;
scene.updateMatrixWorld(true);

const camera=new T.PerspectiveCamera(53.05,1280/720,.1,2400);
// R9 clear-weather drive, east hairpin, frame 42. Reconstruct the chase pose
// from the replay rather than comparing only the analytic profile.
camera.position.set(338.12581,90.11066,247.96981);
camera.lookAt(341.66942,88.43350,263.25023);
camera.updateMatrixWorld(true);
const ground=[];
world.group.traverse(o=>{
 if(o.isMesh&&/Volcanic cedar ridge|andesite spine/.test(o.name))ground.push(o);
});
const ray=new T.Raycaster();
function groundAtPixel(x,y){
 ray.setFromCamera(new T.Vector2(x/640-1,1-y/360),camera);
 return ray.intersectObjects(ground)[0];
}
for(const [x,y] of [[845,0],[825,30],[805,65],[795,100]]){
 assert(groundAtPixel(x,y)?.distance>125,`headwall still masks the rear ridge at ${x}, ${y}`);
}
const foot=groundAtPixel(740,205);
assert(foot&&foot.distance>55&&foot.distance<62,'the lower grade must remain behind the verge');

// Ground samples preceding the reshaping on both sides of the road. These
// are triangle-interpolated world heights, including the protected shoulder.
for(const [station,left,center,right] of [
 [3251,89.492681574,89.035617692,89.702137432],
 [3270,91.722787697,91.607584165,92.152723925],
 [3296,96.218275585,95.675321372,96.105962059],
 [3318,100.448312135,99.081935430,101.299854881],
 [3344,103.941327033,102.822160080,105.713270215],
]){
 const {x,z,yaw}=track.sample(station);
 for(const [offset,reference] of [[-16,left],[0,center],[16,right]]){
  const height=world.renderedGroundY(x+Math.cos(yaw)*offset,z-Math.sin(yaw)*offset);
  assert(Math.abs(height-reference)<.00001,`adjacent road ground shifted at ${station}, offset ${offset}`);
 }
}
console.log('Haruna headwall opens the rear ridge above the unchanged lower road approach.');

// R10's upper rock rested on one corner. At f42 the visible underside
// extended a full car height beyond the new cut. Test the actual instance
// matrices with the photographic terrain installed.
const stones=world.group.getObjectsByProperty('name','Verge boulders / weathered joints');
const instance=new T.Matrix4(),vertex=new T.Vector3();
let blocks=0;
for(const mesh of stones){
 const p=mesh.geometry.attributes.position;
 for(let j=0;j<mesh.count;j++){
  mesh.getMatrixAt(j,instance);
  const center=vertex.setFromMatrixPosition(instance);
  assert(Math.hypot(center.x-332.04,center.z-310.28)>.25,'unseated headwall boulder');
  let buried=0;
  for(let v=0;v<p.count;v++){
   vertex.fromBufferAttribute(p,v).applyMatrix4(instance);
   if(vertex.y<world.renderedGroundY(vertex.x,vertex.z))buried++;
  }
  assert(buried>=p.count*.25,'a block requires a buried footing');
  blocks++;
 }
}
assert(blocks>40,'the supported outcrops must remain');
const groundHit=groundAtPixel(890,80);
const hits=ray.intersectObjects(stones);
assert(groundHit&&(!hits.length||hits[0].distance>=groundHit.distance),'a loose polyhedron projects over the slope');
console.log('Grounded weathered boulders',blocks);
