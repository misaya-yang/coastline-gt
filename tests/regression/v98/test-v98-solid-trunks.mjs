// Trees are planted before view culling. Exercise the real draw generators
// with their camera bins empty, repacked, in transition and emptied again.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createFoliage} from '../../../src/world/foliage.mjs';
import {registerTrunks,collectTrunks} from '../../../src/world/solid-trunks.mjs';
import {createSolidGrid} from '../../../src/world/solid-grid.mjs';
import {createSolidContact} from '../../../src/driving/solid-contact.mjs';
import {populateYunlingStands} from '../../../assets/terrain/yunling/forest.mjs';
import {decodeAlpineBroadleaves} from '../../../assets/terrain/alpine-mixed-stand.mjs';
import {decodeCanopy} from '../../../assets/terrain/woodland-v98/stand-canopy.mjs';
import {mountPlantBatches} from '../../../assets/terrain/mesa-flora/index.mjs';
import {utahJuniper} from '../../../assets/terrain/mesa-flora/juniper.mjs';
import {alderWindfallMesh} from '../../../assets/terrain/alder-windfall.mjs';
import {collectRocks} from '../../../src/world/solid-rocks.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';

const packed=path=>Uint8Array.from(gunzipSync(readFileSync(new URL('../../../assets/terrain/'+path,import.meta.url)))).buffer;
const bodies=index=>index.query({minX:-100,minZ:-100,maxX:100,maxZ:100}).map(({stamp,...body})=>body);
function scan(group,track){
 const api=createSolidGrid(track);
 collectTrunks(T,track,{group},api);
 return api;
}
const sweep=(index,x,y,z)=>{
 const contact=createSolidContact({worldSolids:index},{halfWidth:.96,halfLength:2.2});
 return contact.sweep({x,y,z:z-12,yaw:0},{x,y,z:z+12,yaw:0});
};

for(const low of [false,true]){
 const group=new T.Group(),c=new T.Color(),forest=createFoliage(T,group,{quickArt:true,coastal:true,low});
 for(const [k,x] of [['pine',0],['pine',13],['olive',26],['cypress',39],['scrub',52]]){
  forest.plant(x,0,-12,k,8,12,8,.6,c,0);
 }
 forest.seal();
 assert.ok(group.children.every(m=>!m.count));
 const grid=scan(group);
 assert.equal(grid.size,4,'only woody trees, before the first camera frame');
 const reference=bodies(grid);
 for(const row of reference){
  assert.equal(row.kind,'trunk');
  assert(sweep(grid,row.x,0,row.z),'fast sweep must meet the lower trunk');
  assert.equal(sweep(grid,row.x+2,0,row.z),null,'the space under the crown beside the trunk is open');
  assert.equal(sweep(grid,row.x,17,row.z),null,'road above the tree stays open');
 }
 assert.equal(sweep(grid,52,0,-12),null,'even a large scrub draw has no rigid trunk');
 const camera=new T.PerspectiveCamera();
 for(const z of [36,-8,120,2350]){
  camera.position.set(0,3,z);forest.update(camera,true);
  assert.deepEqual(bodies(scan(group)),reference,'near and far tiers cannot add or remove a root');
 }

 // A genuine creek alder with a different unit scale and a shared matrix
 // for the leaf draw. Include the cut only in the branch reservation.
 const root=new T.Group(),site={x:0,y:5,z:0,height:8,scale:1,hue:1,angle:.37,variation:1,kind:'alder'};
 const alder=tier=>decodeAlpineBroadleaves(T,packed('alpine-biome/broadleaf-'+tier+'.geo.gz'));
 const stand=populateYunlingStands(T,root,[site],low,{
  alder:alder('far'),alderNear:low?null:alder('near'),wood:new T.MeshStandardMaterial(),leaves:new T.MeshStandardMaterial()
 });
 const road={length:95,sample:s=>({x:s-35,z:222})};
 assert.equal(scan(root,road).size,0);
 road.branches=[{length:62,sample:s=>({x:s-31,z:11})}];
 const branch=bodies(scan(root,road));
 assert.equal(branch.length,1);
 assert(branch[0].radius>.05&&branch[0].radius<.38);
 // This alder's bole is offset from the pivot. Check the bark at
 // 50 cm above grade, rather than assuming that it grows vertically.
 const probe=new T.Mesh(site.layers[low?1:0].parts[0].geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));
 probe.matrixWorld.copy(site.matrix);
 for(let i=0;i<4;i++){
  const d=new T.Vector3(Math.sin(Math.PI*i/2),0,Math.cos(Math.PI*i/2));
  const from=new T.Vector3(branch[0].x,5.5,branch[0].z).addScaledVector(d,-1);
  const hit=new T.Raycaster(from,d,0,1).intersectObject(probe,false)[0];
  assert(hit&&Math.abs(1-hit.distance-branch[0].radius)<.04);
 }
 for(const z of [9,54,160,243,802]){
  camera.position.set(0,7,z);stand.update(camera);
  assert.deepEqual(bodies(scan(root,road)),branch);
 }
}

// Compare a large, oval Douglas-fir contact shape against the actual baked
// trunk, from outside towards its planted centre. Measuring from inside can
// hit a secondary root embedded in the bole before reaching its outer bark.
{
 const root=new T.Group(),parent=new T.Group(),asset=decodeCanopy(T,packed('woodland-v98/canopy-near.bin.gz'))[2][0];
 const mat=new T.MeshBasicMaterial({side:T.DoubleSide});
 const wood=new T.InstancedMesh(asset,mat,1);
 parent.position.set(4,6,-28);parent.rotation.y=.86;root.add(parent);parent.add(wood);
 const m=new T.Matrix4().makeScale(30.31,33.08,25.02).setPosition(5,0,13);
 wood.setMatrixAt(0,m);registerTrunks(wood);
 const [body]=bodies(scan(root));
 assert(body.points?.length>=8,'thick asymmetric butt must preserve its bark shape');
 const origin=parent.localToWorld(new T.Vector3(5,.015*33.08,13));
 for(let i=0;i<12;i++){
  const dir=new T.Vector3(Math.cos(i*Math.PI/6),0,Math.sin(i*Math.PI/6));
  const ray=new T.Raycaster(origin.clone().addScaledVector(dir,-2),dir,0,2);
  const hit=ray.intersectObject(wood,false)[0];
  assert(hit);
  let gap=-Infinity;
  for(let k=0;k<body.planes.length;k+=3){
   const p=body.planes;
   gap=Math.max(gap,p[k]*hit.point.x+p[k+1]*hit.point.z-p[k+2]);
  }
  assert(gap<.001&&gap>-.037,'contact follows the exposed buttress, gap '+gap);
 }
}

// Dry washes have low, forked junipers. Only their main axes matter.
// Regrowth below chassis height and grass growing in the same Earth tile
// must not obstruct a car. These sites have no optional terrain gradient.
for(const low of [false,true]){
 const root=new T.Group(),spec=utahJuniper(T,0,low);
 const parts=[spec.wood,spec.leaves].map(geo=>({geo,material:new T.MeshStandardMaterial()}));
 const models=['juniper','grass'].map(species=>({species,variant:0,height:1.05,radius:1.1,lod:low?[parts]:[parts,parts]}));
 const rows=[['juniper',0,3.1],['juniper',9,.8],['grass',18,3.1]].map(([species,x,height])=>({
  species,x,y:4,z:0,height,variant:0,aspect:1,yaw:.4,color:0xffffff
 }));
 const range={juniper:140,grass:60};
 await mountPlantBatches(T,root,rows,{low,models,ranges:range,tiers:range});
 const stems=bodies(scan(root));
 assert.equal(stems.length,4,'one collider per main stem, no duplicated root spurs, twigs, grass or juvenile shrubs');
 for(const p of stems)assert(Math.hypot(p.x,p.z)<.63&&p.radius<.24&&p.maxY>6);

 // The offset riparian scan starts more than a metre away from its pivot.
 // The material can be shared with other river-bank plants.
 const bank=new T.Group(),geo=decodeCoastalGeometry(T,packed('mesa-flora/river-0-solid-'+Number(low)+'.geo.gz'));
 const material=new T.MeshBasicMaterial({side:T.DoubleSide});
 geo.computeBoundingBox();
 const tree={...rows[0],species:'river',height:9.65,aspect:Math.sqrt(1.05),yaw:0};
 await mountPlantBatches(T,bank,[tree],{low,ranges:{river:160},tiers:{river:32},models:[
  {species:'river',variant:0,height:geo.boundingBox.max.y,radius:3.27,lod:[[{geo,material}]]}
 ]});
 const proxy=new T.Mesh(geo,material),scale=tree.height/geo.boundingBox.max.y;
 proxy.scale.set(scale*tree.aspect,scale,scale*tree.aspect);proxy.position.y=tree.y;proxy.updateMatrixWorld();
 const leaders=bodies(scan(bank));
 assert(leaders.length>2);
 for(const stem of leaders){
  assert(stem.x<-.5,'the planting pivot is not a trunk');
  const origin=new T.Vector3(stem.x,tree.y+.45,stem.z-.5);
  const hits=new T.Raycaster(origin,new T.Vector3(0,0,1),0,1).intersectObject(proxy,false);
  assert(hits.some(hit=>Math.abs(hit.distance-.5)<stem.radius+.045));
 }

 const ground=()=>0,group=new T.Group(),grid=createSolidGrid();
 const log=alderWindfallMesh(T,{s:5135,x:0,y:0,z:0,radius:1.1,length:6,yaw:0},ground,low,new T.MeshStandardMaterial());
 assert(log.userData.contactScan().index.count<log.geometry.index.count);
 group.add(log);
 collectRocks(T,{circuitId:'forest'},{group,groundY:ground},grid);
 assert.equal(sweep(grid,0,0,4)?.object.kind,'trunk');
 assert.equal(sweep(grid,2.4,0,4),null,'space outside the root plate is free');
}
console.log('PASS Planted trunk contact, actual bark sections, culled high/low stands and branch clearance');
