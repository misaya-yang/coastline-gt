import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createFoliage} from '../../../src/world/foliage.mjs';
import {landscapeGroups} from '../../../src/world/landscape-groups.mjs';
import {populateYunlingStands} from '../../../assets/terrain/yunling/forest.mjs';
import {decodeAlpineBroadleaves} from '../../../assets/terrain/alpine-mixed-stand.mjs';

const camera=new T.PerspectiveCamera(59,16/9,.1,4000);
const shaderFor=mesh=>{
 const shader={...T.ShaderLib.standard,uniforms:{}};
 mesh.material.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/attribute vec4 standBand/);
 assert.match(shader.fragmentShader,/screenThreshold<standScreen.x\|\|screenThreshold>=standScreen.y/);
 return shader;
};
function coverage(band,d){
 const smooth=(a,b)=>T.MathUtils.smoothstep(d,a,b);
 return [band[1]?1-smooth(band[0],band[1]):0,1-smooth(band[2],band[3])];
}
function complementary(near,far,d){
 const a=coverage(near,d),b=coverage(far,d);
 assert.equal(a[1],b[0],'same per-pixel boundary on both tiers');
 for(let i=0;i<64;i++){
  const threshold=(i+.5)/64;
  const painted=[a,b].filter(([start,end])=>threshold>=start&&threshold<end);
  assert.equal(painted.length,1,'opaque depth is covered by exactly one of the paired meshes');
 }
}

const coast=new T.Group(),flora=createFoliage(T,coast,{coastal:true,quickArt:true});
flora.plant(0,0,-49,'pine',8,13,8,0,new T.Color(),0);
flora.seal();
const [bark,near,stem,far]=coast.children;
flora.update(camera);
assert(near.visible&&far.visible,'both crown meshes must already be resident at the old hard switch');
assert.equal(near.geometry.attributes.standBand,bark.geometry.attributes.standBand);
assert.equal(stem.geometry.attributes.standBand,far.geometry.attributes.standBand);
assert.equal(near.instanceMatrix, bark.instanceMatrix);
assert(bark.customDepthMaterial?.userData.standShadow,'shadow follows the same root range');
const nearBand=near.geometry.attributes.standBand.array,farBand=far.geometry.attributes.standBand.array;
assert(nearBand[2]<49&&nearBand[3]>49);
for(let d=35;d<68;d+=.25)complementary(nearBand,farBand,d);
const program=shaderFor(near);
assert.match(program.vertexShader,/gl_VertexID/,'the cutout transition follows leaf vertices, not a noisy screen mask');
const revision=near.instanceMatrix.version;
camera.position.z=.25;
flora.update(camera);
assert.equal(program.uniforms.standEye.value.z,.25,'camera advances even between residency updates');
assert.equal(near.instanceMatrix.version,revision,'standing trees do not re-upload for sub-metre motion');
camera.position.z=10;
flora.update(camera,true);
assert(!near.visible&&far.visible);
flora.update(camera,true,{speed:64,yaw:Math.PI});
assert(near.visible,'fast approach primes geometry before it covers a pixel');
assert.deepEqual(coverage(nearBand,59),[0,0]);
flora.update(camera,true,{speed:64,yaw:0});
assert(!near.visible,'the high mesh is not prefetched on departure');
camera.position.z=0;
flora.update(camera,true);
assert.equal(near.count,1);
assert.equal(far.count,1);

// The ordinary alder on Yunling's river bank used to have no LOD beyond
// 112/164 metres. Use the real six-corner spray convention from the pack.
const alder=detail=>decodeAlpineBroadleaves(T,Uint8Array.from(gunzipSync(readFileSync(
 new URL('../../../assets/terrain/alpine-biome/broadleaf-'+detail+'.geo.gz',import.meta.url)))).buffer);
for(const low of [true,false]){
 const grove=new T.Group(),parts=alder('far');
 const site={x:0,y:0,z:0,height:8,scale:1,hue:1,angle:0,variation:1,kind:'alder'};
 const asset={alder:parts,alderNear:low?null:alder('near'),wood:new T.MeshStandardMaterial(),leaves:new T.MeshStandardMaterial()};
 const {update}=populateYunlingStands(T,grove,[site],low,asset);
 const boundary=low?112:164;
 camera.position.z=boundary+40;update(camera);
 const [wood,crown]=site.layers[2].parts;
 assert(crown.visible&&wood.visible,'river alder silhouette and stem persist into the distance');
 assert.equal(wood.instanceMatrix,crown.instanceMatrix);
 assert.equal(crown.geometry.attributes.position,parts[3].attributes.position,'silhouette preserves this tree variant');
 assert.deepEqual([...crown.geometry.index.array.slice(0,6)],[0,3,5,0,5,2],'both halves of a rolled branch survive reduction');
 assert(wood.geometry.drawRange.count<parts[2].index.count*.1);
 camera.position.z=boundary;update(camera);
 const mid=site.layers[1];
 assert(mid.parts[0].visible&&crown.visible);
 complementary(mid.bands.array,site.layers[2].bands.array,boundary);
 camera.position.z=boundary-40;update(camera);
 assert(!crown.visible&&mid.parts[1].visible);
}

// Do not cull a whole parcel at the central pivot when only its back row is
// beyond the budget. Retain the original geometry and materials for consumers
// outside the window, and keep secondary cameras from switching tiers.
const root=new T.Group(),lot=new T.LOD(),g=new T.BoxGeometry(),m=new T.MeshStandardMaterial();
const detail=new T.InstancedMesh(g,m,2),coarse=new T.InstancedMesh(g,m,2);
for(const draw of [detail,coarse])for(const [i,z] of [-34,34].entries())draw.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z));
lot.position.z=-101;
lot.addLevel(detail,0);lot.addLevel(coarse,100,.15);lot.addLevel(new T.Group(),300,.14);
const repeat=new T.LOD(),secondPatch=new T.InstancedMesh(g,m,1);
repeat.addLevel(secondPatch,0);repeat.addLevel(new T.InstancedMesh(g,m,1),100);
repeat.position.z=-77;
root.add(lot,repeat);root.updateMatrixWorld();
const update=landscapeGroups(T,root);
camera.position.z=0;update(camera);
assert(detail.visible&&coarse.visible);
assert.equal(lot.autoUpdate,false);
assert.equal(detail.geometry.attributes.position,g.attributes.position);
assert.equal(secondPatch.geometry,detail.geometry,'same-family parcels share the entire draw geometry');
assert(!g.hasAttribute('standBand'));
const band=coarse.geometry.attributes.standBand;
assert.equal(band.count,1);
assert(band.meshPerAttribute>=coarse.count);
for(const d of [64,90,107,134])complementary(detail.geometry.attributes.standBand.array,band.array,d);
camera.position.z=210;update(camera);
assert(coarse.visible&&!detail.visible);
camera.position.z=240;update(camera);
assert(!coarse.visible&&!detail.visible);
shaderFor(detail);
console.log('PASS Per-root coverage, driver prediction, Yunling river alder and multi-tier landscape parcels');
