import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';
import {decodeArchitecture} from '../../../assets/terrain/architecture95.mjs';
import {buildMeridianQuay,MERIDIAN_BERTH} from '../../../assets/terrain/port-quay.mjs';
import {installMeridianStreets} from '../../../assets/terrain/port-exchange.mjs';
import {northRailTransload} from '../../../assets/terrain/port-transload.mjs';
import {installMeridianServiceYards} from '../../../assets/terrain/port-industrial/service-yards.mjs';

const assets=new URL('../../../assets/terrain/',import.meta.url);
const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'city',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
const quay=buildMeridianQuay(T,track,terrain.renderedGroundY,{moored:true});
const local=new T.Group();
const streets=installMeridianStreets(T,local,track,terrain.renderedGroundY);
const point=new T.Vector3();
const nearestAt=(x,z)=>{
  const sample=track.sample(track.project(x,z).s);
  return Math.hypot(sample.x-x,sample.z-z)-track.width;
};
assert(quay.edges.length===8);
assert(streets.stats.length===9);
assert(streets.stats.reduce((n,row)=>n+row.plants,0)>=23);
for (const edge of quay.edges) {
  const fabric=edge.getObjectByName('Meridian / open chain-link mesh');
  const verts=fabric.geometry.attributes.position;
  for(let i=0;i<verts.count;i++) {
    point.fromBufferAttribute(verts,i).add(edge.position);
    assert(nearestAt(point.x,point.z)>3.4,'wire stays off the route and rail verge');
  }
}
for(const street of streets.group.children) {
  for(const section of street.children) {
    const p=section.geometry.attributes.position;
    for (let i=0;i<p.count;i++) {
      point.fromBufferAttribute(p,i).add(street.position);
      assert(nearestAt(point.x,point.z)>1.8,'sidewalk and its service lane do not enter playable asphalt');
    }
  }
}
quay.update({x:-254,z:-132});
assert(quay.edges.some(edge=>edge.visible));
quay.update({x:248,z:90});
assert(quay.edges.every(edge=>!edge.visible));

const oldBitmap=globalThis.createImageBitmap;
globalThis.createImageBitmap=async()=>({width:512,height:512});
let source;
try {
  source=await decodeArchitecture(T,await readFile(new URL('architecture95/container-ship-lod2.ar.gz',assets)));
} finally {
  if(oldBitmap)globalThis.createImageBitmap=oldBitmap;
  else delete globalThis.createImageBitmap;
}
const hull=new T.Mesh(source.parts[0].g,source.parts[0].mat);
const {deck,pierFace,tide,vesselX,vesselY,vesselZ}=MERIDIAN_BERTH;
const bounds=new T.Box3().setFromObject(hull);
assert(vesselY+bounds.min.y<tide&&vesselY+bounds.max.y>deck);
assert(pierFace-(vesselX+bounds.max.x)>1.4&&pierFace-(vesselX+bounds.max.x)<1.6,
  'the beam of the ship faces the fenders and leaves a believable compression gap');
for(const rope of quay.furniture.userData.moorings) {
  const ray=new T.Raycaster(new T.Vector3(25,rope.height,rope.fairleadZ-vesselZ),new T.Vector3(-1,0,0),0,30);
  assert(Math.abs(ray.intersectObject(hull)[0]?.point.x-rope.vesselEdge)<.04,
    'the loaded line terminates against the actual hull instead of in air');
}
assert(quay.furniture.userData.fenders.length===6);
const siding=northRailTransload(T,track,terrain.renderedGroundY);
const rails=siding.userData.transload;
assert(rails.clearance>=6&&rails.railGauge===1.435&&rails.wagons===2);
assert.equal(siding.children.length,4,'one mesh per material family');
for(const section of siding.children) {
  const position=section.geometry.attributes.position;
  for(let i=0;i<position.count;i++) {
    point.fromBufferAttribute(position,i).add(siding.position);
    assert(nearestAt(point.x,point.z)>=5.8,'staging, rails and crane do not touch the drivable road');
  }
}

const yards=installMeridianServiceYards(T,scene,track,terrain.renderedGroundY);
assert.equal(yards.sites.length,8);
assert.equal(yards.sites.filter(s=>s.pier).length,1);
assert(yards.sites.every(s=>s.margin>=5));
assert.equal(yards.sites.find(s=>s.pier).y,deck);
yards.group.updateMatrixWorld(true);
for(const [kind,maxY] of [
  ['Steam District pipe bedding and valve yard',4.8],['South Exchange transformer exchange',5.0],
  ['South Exchange returnable freight racks',2.3],
]){
  const node=yards.group.getObjectByName('Meridian / '+kind);
  assert(node,'the production route installs the dedicated service parcel');
  assert(new T.Box3().setFromObject(node).max.y>node.position.y+maxY,'the profile includes raised pipe or utility frames');
  const concrete=node.children.find(m=>m.name.endsWith('/ concrete')).geometry.attributes.position;
  let seated=0;
  for(let i=0;i<concrete.count;i++){
    point.fromBufferAttribute(concrete,i).applyMatrix4(node.matrixWorld);
    if(Math.abs(point.y-terrain.renderedGroundY(point.x,point.z)-.032)<.012)seated++;
  }
  assert(seated>=24,'the pavement panels follow the ground datum');
}
for(const yard of yards.group.children) {
  assert(yard.children.length<=3,'merged by finish');
  for(const part of yard.children) {
    const p=part.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(part.matrixWorld);
      assert(nearestAt(point.x,point.z)>=4.7,'no industrial part enters the playable road');
    }
  }
}

const treeAssets=new URL('port-industrial/',assets);
const meta=JSON.parse(await readFile(new URL('street-tree.source.json',treeAssets),'utf8'));
const triangles={};
for(const [file,{sha256,bytes}] of Object.entries(meta.derivatives)) {
  const data=await readFile(new URL(file,treeAssets));
  assert.equal(data.length,bytes);
  assert.equal(createHash('sha256').update(data).digest('hex'),sha256);
  if (!file.endsWith('.geo')) continue;
  const geo=decodeCoastalGeometry(T,data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  assert(geo.boundingBox.max.y>3.9&&geo.boundingBox.max.y<5.9);
  triangles[file]=geo.index.count/3;
}
assert(triangles['street-tree-near.geo']>triangles['street-tree-far.geo']);
assert(triangles['street-tree-far.geo']<12000);
console.log(JSON.stringify({
  boundaries:quay.edges.length,streetBlocks:streets.stats.length,
  livingTrees:streets.stats.reduce((n,row)=>n+row.plants,0),triangles,
  moorings:quay.furniture.userData.moorings.length,railSiding:rails,serviceYards:yards.sites.length
}));
