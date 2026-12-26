import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeHarunaElevation} from '../../../assets/terrain/haruna-geology/elevation.mjs';
import {decodeHarunaWoodlandCloses,planHarunaWoodlandCloses,drawStand} from '../../../assets/terrain/haruna-flora/old-growth.mjs';
import {planHarunaWoods} from '../../../assets/terrain/haruna-woods.mjs';

function packed(file){
 const bytes=gunzipSync(readFileSync(new URL('../../../assets/terrain/'+file,import.meta.url)));
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const high=decodeHarunaWoodlandCloses(T,packed('haruna-flora/old-growth-high.bin.gz'));
const reduced=decodeHarunaWoodlandCloses(T,packed('haruna-flora/old-growth-low.bin.gz'));
for(const [i,shape] of high.entries()){
 const low=reduced[i];
 assert.ok(shape.attributes.position.array.every(Number.isFinite));
 assert.ok(low.index.count<.59*shape.index.count,'Low models have fewer triangles');
 assert.ok(Math.abs(low.boundingBox.max.y-shape.boundingBox.max.y)<.17,'Reduced tiers maintain the profile');
 if(i<8&&i%2===1)for(const g of [shape,low]){
  assert.ok(g.boundingBox.min.y>.015&&g.boundingBox.max.y<1.09,
   'The crown fits its assigned tree height without extending below the root plane');
  const c=g.attributes.color;
  assert.equal(c.count,g.attributes.position.count);
  assert.ok(Math.max(...c.array)-Math.min(...c.array)>.55,'Interior and exposed shoots use the Blender sky gap');
 }
 if(i<8&&i%2===0)assert.ok(shape.boundingBox.min.y<-.05,'Boles have buried root skirts');
}

// A reduced spray has two three-vertex rows. Its centre at the first
// row must land on a physical twig, even on the far, backlit silhouette.
const branch=new T.Triangle(),socket=new T.Vector3(),hit=new T.Vector3();
for(let kind=0;kind<4;kind++){
 const {attributes:{position:stem},index}=reduced[kind*2];
 const leaves=reduced[kind*2+1].attributes.position;
 for(let i=1;i<leaves.count;i+=6){
  socket.fromBufferAttribute(leaves,i);
  let gap=Infinity;
  for(let j=0;j<index.count&&gap>.005;j+=3){
   branch.setFromAttributeAndIndices(stem,index.getX(j),index.getX(j+1),index.getX(j+2));
   gap=Math.min(gap,socket.distanceTo(branch.closestPointToPoint(socket,hit)));
  }
  assert.ok(gap<=.005,`Unsupported reduced spray at tree ${kind}, vertex ${i}`);
 }
}
for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'akina',quickArt:true});
 const world=createTerrain(T,scene,track,{low});
 world.groundY.setSurvey(decodeHarunaElevation(packed('haruna-geology/haruna-elevation.bin.gz')));
 const ground=world.renderedGroundY;
 const datum={near(x,z){const p=track.project(x,z);return {d:Math.hypot(p.x-x,p.z-z),y:p.y};}};
 const {stems}=planHarunaWoods(track,ground,datum);
 const plan=planHarunaWoodlandCloses(track,ground,datum,stems,low);
 for(const [start,end] of [[925,1120],[1340,1500],[2060,2240],[3400,3600]]){
  assert.ok(plan.positions.some(p=>p.coppice&&p.s>=start&&p.s<=end&&p.scale[1]<4.8),
   'Understory reaches the low toe near '+start);
 }
 for(const s of [2880,3160,3470,3710,3998]){
  const within=site=>Math.abs(site.s-s)<80;
  assert.ok(plan.positions.some(within)&&plan.stone.some(within),'Forest and rock coexist along the entire upper traverse');
 }
 for(const s of [240,440,705,940,1180,1438]){
  const within=site=>Math.abs(site.s-s)<86;
  assert.ok(plan.positions.some(within)&&plan.stone.some(within),'The upper cut follows the driving corridor');
 }
 for(const s of [1678,1790,2010,2190,2460,2690]){
  const within=site=>Math.abs(site.s-s)<84;
  assert.ok(plan.positions.some(within)&&plan.stone.some(within),`The lower catchment has both rooted canopy and weathered toes at ${s}`);
 }
 assert.equal(new Set(plan.positions.map(p=>p.kind)).size,4,'All ages and species reach the live route');
 assert.ok(plan.stone.some(p=>p.s>3775&&p.s<3788),'The upper drainage head has a matching collar');
 for(const {x,y,z,scale} of plan.positions){
  assert.ok(datum.near(x,z).d>track.width+4.7+.31*scale[0],'Canopies stay behind the driving and drainage envelope');
  assert.ok(y<ground(x,z)&&ground(x,z)-y<.86,'Root skirts are seated in the surveyed hillside');
 }
}

// Two trees at the same chainage can stand on opposite slopes. The nearer
// one must not switch both to the high mesh. Verify crown/bark alignment
// through a tier crossing and frustum rejection of the more distant tree.
for(const low of [false,true]){
 const root=new T.Group();
 const sites=[-15,-61,80].map(z=>({kind:0,x:0,y:0,z,angle:.41,scale:[9,12,9],tint:1}));
 const update=drawStand(T,root,sites,[high.slice(0,2),reduced.slice(0,2)],
  [new T.MeshStandardMaterial(),new T.MeshStandardMaterial()],low);
 const cam=new T.PerspectiveCamera(65,16/9,.1,300);
 function inspect(z,expected){
  cam.position.set(0,6,z);
  cam.updateMatrixWorld();
  const frustum=new T.Frustum().setFromProjectionMatrix(
   new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  update(cam.position,frustum);
  const sizes=[];
  for(let i=0;i<root.children.length;i+=2){
   const bole=root.children[i],crown=root.children[i+1];
   assert.equal(bole.count,crown.count);
   assert.equal(bole.instanceMatrix,crown.instanceMatrix);
   assert.equal(bole.visible,!!bole.count);
   sizes.push(bole.count);
  }
  assert.deepEqual(sizes,expected);
 }
 inspect(0,low?[2]:[1,1]);
 inspect(-30,low?[2]:[2,0]);
 inspect(-300,low?[0]:[0,0]);
}
