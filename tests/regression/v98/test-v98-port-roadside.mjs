import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {installMeridianRoadside} from '../../../assets/terrain/port-industrial/roadside.mjs';
import {decodeMeridianWorks} from '../../../assets/terrain/port-industrial/works.mjs';

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'city',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
const relay=terrain.group.children.filter(child=>child.name.startsWith('Meridian / relay house / '));
assert.equal(relay.length,7,'all relay-house elements are batched by finish even in the distant view');
assert(relay.find(child=>child.name.endsWith('/ glazing')).count>45);
assert(relay.some(child=>child.name.endsWith('/ glazed upper shell')));
const ground=terrain.renderedGroundY;
const plans=installMeridianRoadside(T,scene,track,ground,{low:true,wet:true});
await plans.ready;
assert.deepEqual(plans.group.children.map(node=>node.userData.roadside.id),
  ['inspection','exchange','reclamation','pilot']);

const data={
  inspection:{station:425,height:[5.4,6.4],faces:['concrete','sheet','steel','glass'],roof:[-1,5.5,0]},
  exchange:{station:1180,height:[3.8,4.5],roof:[-1,4,0]},
  reclamation:{station:1672,height:[12.3,13.0],faces:['brick','concrete','sheet','steel','glass'],roof:[4.78,11.9,3.93]},
  pilot:{station:1920,height:[10.3,10.9],faces:['brick','concrete','sheet','steel','glass'],roof:[1,5.8,0]}
};

const coastalMaterial=new T.MeshStandardMaterial();
for(const node of plans.group.children){
  const {id,clearance,art,grade}=node.userData.roadside;
  const expected=data[id];
  assert(clearance>8,`${id} has room for the full apron beyond the guardrail`);
  assert.equal(grade,ground(node.position.x,node.position.z));
  assert.equal(art,false,'the low-quality case uses its own offline base massing');
  const box=new T.Box3().setFromObject(node);
  assert(box.min.y<grade,'foundations intersect the ground');
  assert(box.max.y-grade>=expected.height[0]&&box.max.y-grade<=expected.height[1]);
  // Position major structural features within the original chase-camera view.
  const q=track.sample(expected.station);
  const p=track.sample(expected.station-7.8);
  const camera=new T.PerspectiveCamera(55,16/9,.12,660);
  camera.position.set(p.x,p.y+2.69,p.z);
  camera.lookAt(q.x+Math.sin(q.yaw)*11,q.y+.22,q.z+Math.cos(q.yaw)*11);
  camera.updateMatrixWorld(true);
  const imagePoint=new T.Vector3(...expected.roof).add(node.position).project(camera);
  assert(Math.abs(imagePoint.x)<.95&&Math.abs(imagePoint.y)<.75&&imagePoint.z<1,
    `${id} is visible in its recorded route photograph`);
  if(!expected.faces)continue;
  const file=new URL(`../../../assets/terrain/port-industrial/works-${id}.bin.gz`,import.meta.url);
  const compressed=await readFile(file);
  assert(compressed.length<88000,`${id} stays within its transfer budget`);
  const bytes=gunzipSync(compressed);
  const detail=decodeMeridianWorks(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  for(const face of expected.faces)assert(detail.some(({kind})=>kind===face));
  const model=new T.Group();
  for(const {g} of detail)model.add(new T.Mesh(g,coastalMaterial));
  model.position.copy(node.position);
  const fullBox=new T.Box3().setFromObject(model);
  assert(fullBox.min.y<grade);
  assert(Math.abs(fullBox.max.y-box.max.y)<.70,'the model switch preserves the surrounding skyline');
  for(let x=fullBox.min.x;x<=fullBox.max.x;x+=1.5)for(let z=fullBox.min.z;z<=fullBox.max.z;z+=1.5){
    const p=track.sample(track.project(x,z).s);
    assert(Math.hypot(p.x-x,p.z-z)>track.width+6,`${id} stays outside the road and its guardrail`);
  }
}
plans.update(new T.Vector3(-100,4,147));
assert.equal(plans.group.children[0].visible,true);
assert.equal(plans.group.children[2].visible,false);
plans.update(new T.Vector3(-55,4,-254));
assert.equal(plans.group.children[0].visible,false);
assert.equal(plans.group.children[2].visible,true);

console.log('Meridian roadside works: four classic sites in frame, grounded foundations and matched high/low silhouettes');
