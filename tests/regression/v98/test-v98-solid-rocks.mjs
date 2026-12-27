import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {alpineCirqueField,installAlpineCirques} from '../../../assets/terrain/alpine-cirques/loader.mjs';
import {vergeStoneGeometry} from '../../../assets/terrain/arid-verge.mjs';
import {mountPlantBatches} from '../../../assets/terrain/mesa-flora/index.mjs';
import {createSolidGrid} from '../../../src/world/solid-grid.mjs';
import {collectRocks} from '../../../src/world/solid-rocks.mjs';
import {createSolidContact} from '../../../src/driving/solid-contact.mjs';

function build(group,renderedGroundY=()=>0){
 const track={circuitId:'akina'};
 const grid=track.worldSolids=createSolidGrid(track);
 collectRocks(T,track,{group,groundY:()=>40,renderedGroundY},grid);
 const car=createSolidContact(track,{halfLength:2.28,halfWidth:.96,height:1.3});
 function cross(x=0,y=0,z=0){
  return car.sweep({x,y,z:z-7,yaw:0},{x,y,z:z+7,yaw:0});
 }
 return {grid,cross};
}

// Real arid-verge generator, real camera-packed instance batches. On boot
// the draw is empty. On a tier switch it can contain *other* sites instead.
for(const low of [false,true]){
 const landscape=new T.Group(),material=new T.MeshStandardMaterial();
 const models=[{species:'stone',variant:1,height:1,radius:.9,
  lod:(low?[false]:[true,false]).map(fine=>[{geo:vergeStoneGeometry(T,1,fine),material}])}];
 const rows=[[-5,.35],[6,.40],[12,-2]].map(([x,y])=>({
  x,y,z:0,species:'stone',variant:1,dx:.08,dz:0,height:1.14,aspect:.91,yaw:.81,color:0xc6b9a3
 }));
 const batch=await mountPlantBatches(T,landscape,rows,{
  models,ranges:{stone:45},tiers:{stone:18},low
 });
 batch.group.position.set(2,0,3);
 const driver=batch.group.children[0];
 assert.equal(driver.count,0);
 const {grid,cross}=build(landscape);
 assert.ok(grid.pending>0);
 assert.equal(grid.size,0,'no eager scan of the whole rock field');
 batch.update({position:new T.Vector3(91,3,3)});
 assert.equal(driver.count,0);
 assert.equal(cross(2),null,'a gap in a batch must be open');
 const hit=cross(-3,0,3);
 assert.equal(hit?.object.kind,'rock');
 assert.match(hit.object.source,/Captured mesa stone 1/);
 assert.ok(hit.t>0&&hit.t<.5&&hit.nz<-.75);
 assert.ok(cross(8),'the second rock must survive camera culling');
 assert.equal(cross(14),null,'the buried instance cannot hit');
 assert.equal(cross(-3,2),null,'an airborne body clears a small rock');
 batch.update({position:new T.Vector3(0,1,0)});
 assert.ok(driver.count>0);
 // Sweep approaches the same side as a ray through the bumper. The car
 // can hit a little earlier because of its non-zero width and depth.
 landscape.updateMatrixWorld(true);
 const ray=new T.Raycaster(new T.Vector3(-3,.36,-4),new T.Vector3(0,0,1));
 const tri=ray.intersectObject(driver,false)[0];
 assert.ok(tri);
 assert.ok(Math.abs(14*hit.t+2.28-tri.distance)<.23,'contact follows the drawn stone');
 assert.equal(cross(-3,0,3).object,hit.object,'a later tier must not duplicate contacts');
}

// A single indexed draw can span separated rock walls on two banks, as
// well as a continuous cap several metres above the drivable opening.
{
 const group=new T.Group(),positions=[],indices=[];
 function add(x,y,w,h){
  const box=new T.BoxGeometry(w,h,2).translate(x,y,0);
  const base=positions.length/3;
  positions.push(...box.attributes.position.array);
  for(const k of box.index.array)indices.push(base+k);
 }
 add(-6,1,4,4);add(6,1,4,4);add(0,3.5,18,1);
 add(26,.04,1,.18);add(35,-1,2,1);add(45,.65,1,1.6);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);
 const cliff=new T.Mesh(g,new T.MeshStandardMaterial());
 cliff.name='Fork / scanned cleavage';
 cliff.visible=false;
 group.add(cliff);
 const {cross,grid}=build(group,x=>x>40?1.6:0);
 assert.equal(cross(),null,'road and air below a high overhang stay open');
 assert.equal(cross(2.8),null,'no broad-phase wall across the opening');
 const hits=[cross(-6),cross(6)];
 for(const hit of hits){
  assert.equal(hit?.object.source,cliff.name);
  assert.ok(Math.abs(14*hit.t+2.28-6)<.03,'a sheer face still has a contact skin');
 }
 const prior=grid.size;
 assert.equal(cross(26),null,'small scatter below the tyre step is not a wall');
 assert.equal(cross(35),null);
 assert.equal(cross(45),null,'the rendered slope, not a flat datum, covers this stone');
 assert.equal(grid.size,prior,'an inactive tile must stay lazy and empty');
}

// The raised Bayin shoulder near 357 m is well above the surrounding
// grass. A 14 cm chip on it is not a 90 cm boulder.
{
 const group=new T.Group();
 const chips=new T.InstancedMesh(new T.BoxGeometry(.24,.143,.30),new T.MeshStandardMaterial(),2);
 chips.name='Bayin verge / angular edge stones';
 chips.setMatrixAt(0,new T.Matrix4().makeTranslation(0,.86,0));
 chips.setMatrixAt(1,new T.Matrix4().makeScale(4,6,4).setPosition(5,.84,0));
 group.add(chips);
 const {cross}=build(group);
 assert.equal(cross(),null,'no collision wall on elevated gravel');
 assert.equal(cross(5)?.object.kind,'rock','full-size verge stone on the same apron');
}

// A retired stand-in, a fern using the mixed rock/fern batch label and
// a low-detail impostor should all remain collision-free. A streamed lava
// exposure can arrive *after* scansReady, like the east Haruna cut.
{
 const group=new T.Group(),box=new T.BoxGeometry(1,2,1);
 const old=new T.Mesh(box);old.name='Weathered limestone outcrops';old.layers.disable(0);
 const fern=new T.Mesh(box,new T.MeshLambertMaterial({alphaTest:.31}));
 fern.name='Haruna east descent / wet scree and bracken / 2';
 const far=new T.Mesh(box);far.name='Twin Ridges / rooted andesite joints';far.userData.farRock=true;
 const ground=new T.Mesh(box);ground.name='Sedimentary benches / varnished caprock';
 group.add(old,fern,far,ground);
 const {grid,cross}=build(group);
 assert.equal(cross(),null);
 assert.equal(grid.pending,0);
 const lava=new T.Mesh(box);
 lava.name='Haruna east / bedded lava escarpment';lava.userData.lavaFace=true;
 lava.position.set(8,0,1);
 group.add(lava);
 assert.equal(cross(8)?.object.source,lava.name);
 assert.equal(cross(),null);
}

// Opening the survey for the tree plan alone must not raise the physical
// surface. There is a second set of triangles above the pass once mounted.
{
 const ground=()=>30,track={circuitId:'alpine',layout:'grand'},group=new T.Group();
 const prior=globalThis.fetch;
 globalThis.Image=class {};
 globalThis.document={createElementNS(){}};
 globalThis.location={protocol:'http:'};
 globalThis.fetch=async url=>new Response(await readFile(url));
 try{
  const field=await alpineCirqueField(T,track,ground,true);
  assert.equal(ground.contactSurface,undefined);
  await installAlpineCirques(T,group,{track,ground,low:true});
  assert.equal(ground.contactSurface,field.surface);
  // Nine metres beyond the long course at its south-facing cut.
  assert.ok(ground.contactSurface(270.3,-774.2)>ground()+3);
 }finally{
  globalThis.fetch=prior;
  delete globalThis.Image;delete globalThis.document;delete globalThis.location;
 }
}
console.log('PASS rock contacts, streamed populations, open overhangs and raised Alpine terrain');
