import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {bayinRiverFrame} from '../../../assets/track/routes.mjs';
import {landformCurvature} from '../../../assets/terrain/landform-surface.mjs';
import {decodeSurvey95} from '../../../assets/terrain/survey-relief.mjs';
import {makeGinestreCape,paintGinestreCapes} from '../../../assets/terrain/ginestre-districts.mjs';
import {aerialTerrain} from '../../../assets/terrain/aerial-terrain.mjs';

const aerialRoot=new URL('../../../assets/terrain/regions/',import.meta.url);
const aerialSources=JSON.parse(readFileSync(new URL('AERIAL-SOURCES.json',aerialRoot),'utf8'));
assert.deepEqual(aerialSources.assets.map(a=>a.route).sort(),Object.keys(aerialTerrain).sort());
for(const a of aerialSources.assets){
 const bytes=readFileSync(new URL(a.file,aerialRoot));
 assert.equal(bytes.length,a.bytes);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sha256);
 assert.equal(a.spanM,aerialTerrain[a.route].span);
 assert.equal(a.medianLinearLuminance,aerialTerrain[a.route].luminance);
 assert.equal(bytes.subarray(8,12).toString(),'WEBP');
}

// A linear hillside must have zero curvature even across a grid step. A
// physical channel and a divide need opposite signs independent of azimuth.
const axis = [-24, -9, 0, 9, 26];
const curvature = new Float32Array(axis.length**2);
const sample = fn => Float32Array.from(axis.flatMap(z=>axis.map(x=>fn(x,z))));
landformCurvature(axis,sample((x,z)=>.5*x-.25*z),curvature);
assert(curvature.every(x=>Math.abs(x)<1e-6),'linear slopes have no catchment');
landformCurvature(axis,sample((x,z)=>(x*x-z*z*.2)*.015),curvature);
assert(curvature[12]>.35,'a concave channel has positive curvature');
landformCurvature(axis,sample((x,z)=>(z*z*.2-x*x)*.015),curvature);
assert(curvature[12]<-.35,'a divide has negative curvature');

const scene = new T.Scene();
const track = createTrack(T,scene,{circuitId:'desert',quickArt:true});
const world = createTerrain(T,scene,track);
const surfaces = world.group.children.filter(o=>o.name.startsWith('Sedimentary benches'));
assert(surfaces.length>0);
const surfaceAttribute = surfaces[0].geometry.getAttribute('landformCurvature');
assert(surfaceAttribute && surfaces.every(o=>o.geometry.getAttribute('landformCurvature')===surfaceAttribute),
  'all tiles share the surface curvature attribute');

// Historic heights from 5cd2840 on the playable apron, including the original
// triangle interpolation contract. Erosion begins well beyond these positions.
const priorGround = [-7.03453707, 16.60078346, 18.62139518, 37.06755868, 48.19361376,
  5.92054696, 20.82647274, 47.27945891, 30.89419314, 26.42554484];
for (const [i,prior] of priorGround.entries()) {
  const p = track.sample(i*.09*track.length);
  const x=p.x+52*Math.cos(p.yaw),z=p.z-52*Math.sin(p.yaw);
  assert(Math.abs(world.renderedGroundY(x,z)-prior)<.00001,`forecourt height changed at station ${i}`);
}

scene.updateMatrixWorld(true);
const down = new T.Vector3(0,-1,0), ray = new T.Raycaster();
for (const [x,z,prior] of [[-43,-143,44.0508],[-139,253,39.0184]]) {
  const y = world.renderedGroundY(x,z);
  assert(prior-y>2 && prior-y<6,'a weak sedimentary bed recedes on the actual height field');
  ray.set(new T.Vector3(x,y+4,z),down);
  const hit = ray.intersectObjects(surfaces)[0];
  assert(hit && Math.abs(hit.point.y-y)<.00001,'terrain ray and triangle sampler diverged');
}
assert(world.renderedGroundY(-429,203)<92 && world.renderedGroundY(-425,215)<92,
  'the two highest Red Mesa rim points should not leave a single pointed summit');

const steppeScene=new T.Scene(),steppe=createTrack(T,steppeScene,{circuitId:'bayin',quickArt:true});
const steppeLand=createTerrain(T,steppeScene,steppe);
const river=bayinRiverFrame(steppe);
const [riverX,riverZ]=river.world(-540);
const wetBed=steppeLand.groundY(riverX,riverZ);
const surveyData=gunzipSync(readFileSync(new URL('../../../assets/terrain/regions/bayin-survey95.bin.gz',import.meta.url)));
const survey=decodeSurvey95(surveyData.buffer.slice(surveyData.byteOffset,surveyData.byteOffset+surveyData.byteLength));
steppeLand.groundY.setSurvey(survey);
assert(Math.abs(steppeLand.groundY(riverX,riverZ)-wetBed)<.18,'wet bed changed far from the playable bridge');
const x=-732,z=427,measured=survey(x,z,{}).y;
assert(Math.abs(steppeLand.groundY(x,z)-measured)<13,'the distant river mask restored a procedural mountain');

const capeMaterial=new T.MeshStandardMaterial({vertexColors:true}), coastCapture=new T.Texture();
// The three forward capes use the same source grid and sea datum. Raise
// their lower terraces and lower the central skyline to establish depth.
const capes=[[-410,724,155,151,77,2],[-669,1058,342,236,136,16],[-832,1410,445,299,171,4]]
 .map(([cx,cz,w,d,height,id])=>makeGinestreCape(T,{cx,cz,w,d,height,id,material:capeMaterial}));
const summits=capes.map(o=>o.geometry.boundingSphere&&o.geometry.attributes.position.array
 .reduce((highest,v,i)=>i%3===1?Math.max(v,highest):highest,-Infinity));
assert(summits[0]>43&&summits[0]<54 && summits[1]>74&&summits[1]<90 && summits[2]>132,
 'the central cape still obscures depth with a matching pointed skyline');
for(const o of capes){
 o.updateMatrixWorld(true);
 const pos=o.geometry.attributes.position;
 const geology=o.geometry.attributes.capeGeology;
 let shore=0,waterBoundary=0,exposedSandstone=0,recessedPelite=0;
 for(let i=0;i<pos.count;i++){
  shore+=pos.getY(i)>-14&&pos.getY(i)<15&&geology.getX(i)>.62;
  waterBoundary+=Math.abs(pos.getY(i)+18.7)<.001;
  if(pos.getY(i)>-9&&pos.getY(i)<65&&geology.getX(i)>.64){
   exposedSandstone+=geology.getY(i)<.05;
   recessedPelite+=geology.getY(i)>.33;
  }
 }
 assert(shore>150&&waterBoundary>100,'exposed lower strata must meet the original submerged boundary');
 assert(exposedSandstone>100&&recessedPelite>50,'the exposed faces need both solid rock and short recessed beds');
}
const capeHeightRay=new T.Raycaster(new T.Vector3(-497.5,160,1160.94),down);
const rimHit=capeHeightRay.intersectObject(capes[1])[0];
assert(rimHit&&rimHit.point.y<88,'the mid-distance cape is still hiding the farther summit');
// This ray met a 40.7 m uninterrupted ledge in R5. The gully now reaches
// the weathered foot of the far headland before the next sandstone spur.
capeHeightRay.set(new T.Vector3(-843.784,130,1324.644),down);
const cutback=capeHeightRay.intersectObject(capes[2])[0];
assert(cutback&&cutback.point.y>-2&&cutback.point.y<10,'a real gully must break the long pale ledge');
const {vertexShader,fragmentShader}=T.ShaderLib.standard;
const capeShader={vertexShader,fragmentShader,uniforms:{}};
paintGinestreCapes(capeMaterial,coastCapture);
capeMaterial.onBeforeCompile(capeShader);
assert.equal(capeShader.uniforms.capeRock.value,coastCapture,'the distant capes use the shared shore capture');
assert(capeShader.vertexShader.includes('modelMatrix*vec4(position,1.)'));
assert(capeShader.fragmentShader.includes('outcrop*washed'));
assert(!capeShader.fragmentShader.includes('fract(bedding'));
console.log('Original approach heights retained, rocky rims and beds shaped, Bayin dry hills and wet riverbed sampled.');

const {capeShallows}=await import('../../../assets/terrain/cape-shallows.mjs');
const tidal=capeShallows(T,capes,-17);
const {data,width,height}=tidal.capeShelf.value.image;
assert(data.filter(x=>x>128).length>2800,'no surf around the actual cape coastlines');
assert(data.filter(x=>x>128).length<width*height*.14,'open sea must stay undisturbed');
assert(data.subarray(0,width).every(x=>x===0));
assert(data.subarray((height-1)*width).every(x=>x===0));
