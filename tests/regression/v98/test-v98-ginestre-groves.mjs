import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';
import {growValley,valleyTreeGeometry,valleyTreeSites} from '../../../assets/terrain/grand/groves.mjs';

const track=createTrack(T,null,{circuitId:'ginestre',layout:'grand'});
const arch=track.sample(3816);
const land=createTerrain(T,new T.Scene(),track,{quickArt:true,photographicSky:true,coastArt});
await land.scansReady;
const ground=land.renderedGroundY;
const profiles=new Map();
for(let kind=0;kind<3;kind++)for(let tier=0;tier<3;tier++)for(let variant=0;variant<2;variant++){
 const {bark,leaves}=valleyTreeGeometry(T,kind,tier,variant);
 let radius=0;
 for(const geometry of [bark,leaves]){
  const positions=geometry.getAttribute('position');
  for(let vertex=0;vertex<positions.count;vertex++){
   radius=Math.max(radius,Math.hypot(positions.getX(vertex),positions.getZ(vertex)));
  }
  geometry.dispose();
 }
 assert(bark.boundingBox.min.y<-.10&&bark.boundingBox.max.y>.65&&leaves.boundingBox.max.y>.80,
  'submerged root flare and the branching crown share a trunk');
 const blades=tier===0?5:4;
 for(let i=0;i<leaves.index.count;i+=3){
  const blade=Math.floor(leaves.index.getX(i)/blades);
  assert.equal(Math.floor(leaves.index.getX(i+1)/blades),blade);
  assert.equal(Math.floor(leaves.index.getX(i+2)/blades),blade);
 }
 profiles.set(`${kind}/${tier}/${variant}`,{radius,tris:(bark.index.count+leaves.index.count)/3});
}
const triangles=[];
for(const low of [false,true]){
 const sites=valleyTreeSites(track,ground,low),root=new T.Group();
 const grove=await growValley({T,root,track,ground,low});
 root.updateMatrixWorld(true);
 const count=(node,metric)=>{let result=0;node.traverseVisible(mesh=>{
  if(mesh.isInstancedMesh)result+=metric(mesh);
 });return result;};
 assert.equal(count(grove,mesh=>mesh.count),2*sites.length);
 const lod=grove.getObjectByProperty('isLOD',true),camera=new T.PerspectiveCamera();
 assert.ok(lod,'A ravine tile carries an independently selected distance tier');
 const [detail,distant]=lod.levels.map(level=>level.object);
 const origin=lod.getWorldPosition(new T.Vector3());
 camera.position.copy(origin).add(new T.Vector3(0,0,30));camera.updateMatrixWorld();
 lod.update(camera);
 assert.ok(detail.visible&&!distant.visible);
 const meshTriangles=mesh=>mesh.count*mesh.geometry.index.count/3;
 const nearTriangles=count(detail,meshTriangles);
 camera.position.copy(origin).add(new T.Vector3(0,0,200));camera.updateMatrixWorld();
 lod.update(camera);
 assert.ok(!detail.visible&&distant.visible);
 assert.equal(count(distant,()=>1),2,'One distant draw each for wood and foliage');
 assert.ok(count(distant,meshTriangles)<nearTriangles*.78);
 distant.traverseVisible(mesh=>{if(mesh.isInstancedMesh){
  assert.equal(mesh.castShadow,false);
  assert.equal(mesh.instanceMatrix.usage,T.DynamicDrawUsage,'Only full-detail trees feed the static sky survey');
 }});
 const upstream=sites.filter(tree=>tree.s>=3740&&tree.s<3810);
 const ravine=sites.filter(tree=>tree.s>=3835&&tree.s<3950);
 assert.equal(new Set([...upstream,...ravine].map(tree=>tree.kind)).size,3,'three growth forms in the photographed ravine');
 assert(upstream.length>13&&ravine.length>28,'gaps preserve the arcade while wooded patches occupy both approaches');
 assert(ravine.filter(tree=>tree.lateral>=-39&&tree.lateral<-20).length>=6,'understory grows into the bowl behind the central opening');
 let total=0;
 for(const {x,y,z,height,radius,kind,tier,variant} of sites){
  const actual=profiles.get(`${kind}/${tier}/${variant}`);
  const {s,lateral}=track.project(x,z);
  assert(actual.radius*height<=radius,'placement must account for the outer reach of every modeled branch');
  assert(Math.abs(lateral)-radius>=11);
  assert(Math.abs((x-arch.x)*Math.sin(arch.yaw)+(z-arch.z)*Math.cos(arch.yaw))>=6+radius);
  assert(lateral>=0||s+radius<=3765||s-radius>=3814,'the road-side stone revetment remains clear');
  assert(Math.abs(y+.18-ground(x,z))<.00001);
  total+=actual.tris;
 }
 triangles.push(total);
}
assert(triangles[1]<triangles[0]*.55,'low quality uses smaller crown geometry as well as fewer instances');
console.log('Ginestre arborescent ravine keeps the road, aqueduct and wall clear on both quality levels',triangles);
