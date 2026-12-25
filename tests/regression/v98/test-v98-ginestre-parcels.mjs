import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {dressGinestre} from '../../../assets/terrain/ginestre-districts.mjs';

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'ginestre',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true,photographicSky:true});
await terrain.scansReady;
const lots=terrain.group.userData.coastDistricts.roadsideLots;
assert.equal(lots?.length,4,'launch and third turn are composed as cultivated hillsides');
assert.ok(lots[0].olives>20&&lots[1].vines>80&&lots[2].olives>25&&lots[3].scrub>80);
assert.equal(lots[3].vines,0,'uncultivated bend has native brush');
let triangles=0;
for(const lot of lots){
 const wall=scene.getObjectByName('Ginestre / '+lot.name+' / retaining walls');
 const bed=scene.getObjectByName('Ginestre / '+lot.name+' / tended soil');
 assert.ok(wall?.geometry&&bed?.geometry);
 assert.ok(wall.frustumCulled&&wall.geometry.boundingSphere.radius<112,'small independent parcel culling bounds');
 assert.equal(wall.castShadow,false,'terrace courses use the existing light pass');
 for(const obj of [wall,bed]){
  const pos=obj.geometry.getAttribute('position');let below=0,above=0;
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),p=track.project(x,z);
   assert.ok(Math.abs(p.lateral)>track.width+1.34,'masonry and beds clear the road and shoulder');
   const off=y-terrain.renderedGroundY(x,z);
   if(off<-.03)below++;
   if(off>.29)above++;
   assert.ok(off>=-.75&&off<2.25,'course thickness follows the visible terrain');
  }
  assert.ok(above>90,'earth and stones both have visible relief');
  if(obj===wall)assert.ok(below>80,'wall feet embed in the visible terrain');
  triangles+=obj.geometry.index.count/3;
 }
}
assert.ok(triangles<80000,'bounded geometry across four spatially separated estates');

const tornanti=scene.getObjectByName('Ginestre / Tornanti / abandoned terraces / retaining walls').geometry;
const corners=tornanti.getAttribute('position');
const uv=tornanti.getAttribute('uv'),cells=tornanti.userData.rubbleCells;
assert.ok(cells.length>40,'measure the individual masonry faces');
let narrow=0,tall=0,chipped=0,projecting=0;
const at=i=>Math.abs(track.project(corners.getX(i),corners.getZ(i)).lateral);
for(const {first,vertices,height} of cells){
 if(height<.18)narrow++;
 if(height>.5)tall++;
 if(vertices>=6)chipped++;
 assert.ok(height>=.046&&height<.70);
 const rim=Array.from({length:vertices-1},(_,i)=>at(first+i));
 if(rim.reduce((a,b)=>a+b,0)/rim.length-at(first+vertices-1)>.012)projecting++;
}
assert.ok(narrow>8&&tall>40,'the abandoned wall has thin shims and taller irregular stones');
assert.ok(chipped>cells.length*.65&&projecting>cells.length*.75,'polygon outlines and relief break the planar face');
assert.equal(uv.count,corners.count);
assert.ok(Math.abs(uv.getX(cells[0].first)-uv.getX(cells[1].first))>.03,'neighbours sample separate mineral patches');

const treeBatches=terrain.group.children.filter(o=>/^Far (stone pine|olive|cypress) branches & canopy sprays$/.test(o.name));
assert.equal(treeBatches.length,6);
for(const batch of treeBatches){
 const position=batch.geometry.getAttribute('position'),uv=batch.geometry.getAttribute('uv');
 assert.equal(position.count%8,0,'each mid-distance crown cluster uses paired sprays');
 for(let i=0;i<position.count;i+=8){
  for(let j=0;j<4;j++)assert.deepEqual([uv.getX(i+j),uv.getY(i+j)],[uv.getX(i+4+j),uv.getY(i+4+j)]);
  const edge=(a,b)=>new T.Vector3().fromBufferAttribute(position,b).sub(new T.Vector3().fromBufferAttribute(position,a)).normalize();
  assert.ok(Math.abs(edge(i,i+1).dot(edge(i+4,i+5)))<.45,'the paired sprays have substantially different orientations');
 }
}
const grasses=terrain.group.children.filter(o=>/^(Green fine-grass|Sun-dried verge grass)/.test(o.name));
assert.ok(grasses.length);
for(const grass of grasses){
 grass.geometry.computeBoundingBox();
 assert.ok(grass.geometry.boundingBox.max.y<.61,'short shoulder grasses remain below the old upright straw fans');
}

const textured=new T.Group(),originalShore=new T.Texture();
dressGinestre(T,textured,{track,bed:terrain.renderedGroundY,coast:()=>-1e4,plant:()=>false,
 accept:(x,z)=>Math.abs(track.project(x,z).lateral)>track.width+1.5,
 shoreMaterial:Promise.resolve({userData:{shoreTile:originalShore}})});
await Promise.resolve();
const material=textured.getObjectByName('Ginestre / '+lots[0].name+' / retaining walls').material;
assert.notEqual(material.map,originalShore,'do not apply the coast bedding photograph as full wall colour');

const apron=scene.getObjectByName('Casa dei Pescatori / worn service apron');
assert.ok(apron?.isMesh,'villa annex has a visible route to the main terrace');
const flag=apron.geometry.attributes.position;
for(let i=0;i<flag.count;i++){
 const d=flag.getY(i)-terrain.renderedGroundY(flag.getX(i),flag.getZ(i));
 assert.ok(d>.02&&d<.07,'pavers sit on the actual ground mesh');
}
console.log('PASS four coastal cultivation and scrub parcels, road clearance, visible ground contacts and villa yard');
