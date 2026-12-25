import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeSurvey95} from '../../../assets/terrain/survey-relief.mjs';
import {quarterPose} from '../../../src/render/pursuit-lens.mjs';

const scene = new T.Scene(), track = createTrack(T,scene,{circuitId:'bayin',quickArt:true});
const bayin = createTerrain(T,scene,track);
const buffer = gunzipSync(readFileSync(new URL('../../../assets/terrain/regions/bayin-survey95.bin.gz',import.meta.url)));
const survey = decodeSurvey95(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
bayin.groundY.setSurvey(survey);
await bayin.scansReady;
scene.updateMatrixWorld(true);
const camera = new T.PerspectiveCamera(48,1280/720,.1,2500);
const look = new T.Vector3(),forward = new T.Vector3(Math.sin(1.95),0,Math.cos(1.95));
// Sample the actual terrain and rock meshes from the loaded rear-quarter case.
quarterPose(camera.position,look,{x:-172.2086698,y:18.5929963,z:211.3010654,roadPitch:-.064},forward,1,()=>0);
camera.lookAt(look);
camera.updateMatrixWorld(true);
const ray = new T.Raycaster(),parts=[];
bayin.group.traverse(o=>{if(o.isMesh&&/canyon bed|gorgeBedding|Tianshan uplands/.test(o.name))parts.push(o);});
function viewAt(x,y) {
  ray.setFromCamera(new T.Vector2(x/640-1,1-y/360),camera);
  return ray.intersectObjects(parts)[0];
}
assert(viewAt(900,182)?.distance>1000,'the straight 360 m wall still obscures the mountain behind it');
assert.equal(viewAt(878,210)?.object.name,'bayin terrain-embedded canyon bed 1');
assert(viewAt(878,210)?.distance<400,'the shaped lower rock face is still present');
const measured = survey(1213,-930,{}).y;
const skyline = bayin.renderedGroundY(1213,-930);
assert(measured-skyline>29&&measured-skyline<75,'slow the exaggerated crest while retaining the survey range');

const alpineScene = new T.Scene();
const pass = createTrack(T,alpineScene,{circuitId:'alpine',quickArt:true});
const alpine = createTerrain(T,alpineScene,pass);
const beds = alpine.group.children.filter(o=>o.name.startsWith('Snowline / exposed ridges'));
alpineScene.updateMatrixWorld(true);
const top = new T.Vector3(),down = new T.Vector3(0,-1,0);
for (const [x,z,lo,hi] of [[-340,93,96,109],[150,-980,110,134],[407,-1750,157,194]]) {
  ray.set(top.set(x,320,z),down);
  const hit=ray.intersectObjects(beds)[0];
  assert(hit&&hit.point.y>lo&&hit.point.y<hi,`missing expected terrain form at ${x}, ${z}`);
  assert(Math.abs(hit.point.y-alpine.renderedGroundY(x,z))<.00001);
}
console.log('Bayin gorge reveals the backdrop and the Alpine col has two depth planes and a recessed scree chute.');
