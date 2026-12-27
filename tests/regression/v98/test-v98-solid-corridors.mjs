import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG as catalog,GAME_PROVIDERS as providers} from '../../../src/catalog/game-catalog.mjs';
import {grandRoute} from '../../../assets/track/grand-routes.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {loadDivide} from '../../../assets/terrain/grand/divide.mjs';
import {buildGrandPlace} from '../../../assets/terrain/grand/places.mjs';
import {buildYunlingLandscape} from '../../../assets/terrain/yunling/landscape.mjs';
import {createMesaScene} from '../../../src/world/mesa/scene.mjs';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';
import {offsetPoint} from '../../../src/world/road-network.mjs';
import {createRivals} from '../../../src/race/rivals.mjs';
import {VEHICLE_DYNAMICS,createVehicle} from '../../../src/driving/physics.mjs';
import {createSolidContact} from '../../../src/driving/solid-contact.mjs';
import {installWorldSolids} from '../../../src/world/solid-world.mjs';
import {installPracticals} from '../../../src/render/practical-light.mjs';

// Only raster work is omitted. Load the actual packed meshes and elevation
// surveys locally, and let the road hardware finish its deferred construction.
const T={...THREE,TextureLoader:class{
 load(url,ready){
  const texture=new THREE.Texture();
  queueMicrotask(()=>ready?.(texture));
  return texture;
 }
 async loadAsync(url){return this.load(url);}
}};
globalThis.fetch=async file=>{
 const url=new URL(file);
 assert.equal(url.protocol,'file:');
 return new Response(await readFile(url));
};
globalThis.Image=class{set src(url){queueMicrotask(()=>this.onload?.());}};
globalThis.location={protocol:'http:'};
globalThis.requestAnimationFrame=cb=>setImmediate(()=>cb(performance.now()));
globalThis.document={
 getElementById(){return null;},
 createElementNS(){},
 createElement(){
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(obj,key)=>obj[key]??(()=>{})});
  return {getContext:()=>ctx};
 }
};

async function world(circuitId,layout,low,mesa=false){
 const scene=new T.Scene();
 const track=providers.createTrack(T,scene,{circuitId,layout,quickArt:true,mesaSample:mesa});
 if(circuitId==='akina'&&!low)track.day=true;
 if(circuitId==='forest'&&layout==='grand')track.divideElevation=await loadDivide();
 const terrain=mesa?await createMesaScene(T,scene,track,'clear',{low,model:'930'}):
  circuitId==='yunling'?buildYunlingLandscape(T,scene,track,{low}):
  createTerrain(T,scene,track,{low,photographicSky:circuitId==='ginestre',coastArt:circuitId==='ginestre'?coastArt:null});
 await Promise.all([terrain.scansReady,track.scansReady,track.furnitureReady,track.harunaRoadReady]);
 assert.deepEqual(track.furnitureErrors,[]);
 if(layout==='grand'&&circuitId!=='city')await buildGrandPlace(T,terrain,track,{low,weather:'clear'});
 track.groundY=terrain.groundY;
 track.conformShoulderToGround(terrain.renderedGroundY??terrain.groundY,terrain);
 const camera=new T.PerspectiveCamera(57,16/9,.12,4200);
 function moveView(road,s){
  const here=road.sample(s),ahead=road.sample(s+20);
  camera.position.set(here.x,here.y+2.1,here.z);
  camera.lookAt(ahead.x,ahead.y+.80,ahead.z);
  camera.updateMatrixWorld();
  const progress=road===track?{s}:{s:road.progressAt(s),branchId:road.id,branchS:s};
  terrain.update(0,camera,{...here,...progress,speed:0});
  scene.updateMatrixWorld(true);
 }
 // Prime view-dependent instance buffers before extracting any solids.
 moveView(track,8);
 if(track.day)installPracticals(T,scene,terrain,track,{},'clear');
 return {track,terrain,moveView};
}

const layouts=catalog.circuits.flatMap(({id})=>grandRoute(id)?[[id,'classic'],[id,'grand']]:[[id,'classic']]);
assert.equal(layouts.length,15);
layouts.push(['desert','classic',true]); // Fruita uses the same loop but a different landscape.

// Use the envelope of the whole fleet. Leave room above the tallest roof.
const specs=catalog.cars.map(c=>VEHICLE_DYNAMICS[c.physicsModel]);
const halfWidth=Math.max(...specs.map(s=>s.half)),halfLength=Math.max(...specs.map(s=>s.span));
const body={halfWidth,halfLength,height:1.40};

// Look for exposed undersides from the F40's approach to the first bend.
// Use the actual vertices of both silhouettes, independently of the fitter.
function checkCoastShelves(terrain,label){
 let cape;
 terrain.group.traverse(o=>{if(o.userData.geography==='survey-coastal-chain-levante')cape=o;});
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
 const v=new T.Vector3(),m=new T.Matrix4(),seen=new Set();
 terrain.group.traverse(mesh=>{
  if(!/^(Detailed|Distant) scanned rock shelves$/.test(mesh.name))return;
  const p=mesh.geometry.attributes.position;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,m);
   const x=m.elements[12],z=m.elements[14];
   const bend=Math.hypot(x+276.82,z-114.77)<.1;
   let min=Infinity,rim=-Infinity;
   for(let j=0;j<p.count;j++){
    v.fromBufferAttribute(p,j).applyMatrix4(m);
    const gap=v.y-terrain.renderedGroundY(v.x,v.z);
    min=Math.min(min,gap);
    if(p.getY(j)<.21)rim=Math.max(rim,gap);
    if(!bend&&min<=0)break;
   }
   if(bend){
    seen.add(mesh.name);
    assert.ok(rim<.52,label+' detached edge on the first bend '+rim);
   }
   if(min<=0)continue;
   // The outer headland is a separate cliff above the height field.
   ray.ray.origin.set(x,170,z);
   const hit=cape&&ray.intersectObject(cape,false)[0];
   assert.ok(hit&&hit.point.y>=m.elements[13]-.8,label+' floating coastal shelf '+[x,z,m.elements[13],min,hit?.point.y]);
  }
 });
 assert.equal(seen.size,2,label+' must retain both shelf LODs on the first bend');
}

function checkGrid(track,contact,label){
 const player=createVehicle(track,{model:'svj',roadsidePosts:true});
 player.reset(8,{startingGrid:true});
 const {rivals}=createRivals(track,{model:'svj',handling:'grip-v96'});
 for(const car of [player,...rivals]){
  assert.equal(contact.sweep(car.state,car.state),null,label+' start grid at '+car.state.s);
 }
}

// Compare to rendered support geometry independently of index contents.
// This is an opening through a building, not a box surrounding the street.
function checkWeighhouse(terrain,contact,label){
 const canopy=terrain.group.getObjectByName('Bonded scale / inspection canopy');
 assert.ok(canopy?.isLOD,label+' missing bonded-scale building');
 const near=canopy.levels[0].object;
 const up=new T.Vector3(0,1,0);
 const ray=new T.Raycaster(canopy.localToWorld(new T.Vector3(0,.65,0)),up,0,12);
 const roof=ray.intersectObject(near,true)[0];
 assert.ok(roof&&roof.distance>5,label+' must have a real roof above the road');
 for(const side of [-1,1]){
  const start=canopy.localToWorld(new T.Vector3(0,0,5.82));
  const dest=canopy.localToWorld(new T.Vector3(side*10,0,5.82));
  const dir=dest.clone().sub(start).normalize();
  // Trace the outside of the concrete plinth at bumper height. The steel
  // above it is narrower and is not the first point of contact.
  ray.set(canopy.localToWorld(new T.Vector3(0,.13,5.42)),dir);
  const beam=ray.intersectObject(near,true)[0];
  assert.ok(beam&&beam.distance>6.9&&beam.distance<7.1,label+' side column');
  const yaw=Math.atan2(dir.x,dir.z);
  const hit=contact.sweep({...start,yaw},{...dest,yaw});
  assert.ok(hit&&hit.object.kind==='building',label+' must stop at the side column');
  assert.ok(Math.abs(10*hit.t+halfLength-beam.distance)<.015,label+' column footing must match the visible pier');
 }
}

function checkRoad(track,road,contact,label,moveView){
 // Cover the full pavement with overlapping longitudinal sweeps, including
 // both ends of each open spline, each merge and the widened turnaround.
 const width=road.halfWidthAt?.(road.length)??track.width;
 const pairs=Math.ceil((width-halfWidth)/(2*halfWidth));
 const steps=Math.ceil(road.length/1.4),prior=[];
 const contacts=new Map();
 for(let i=0;i<=steps;i++){
  const s=road.length*i/steps,p=road.sample(s),w=road.halfWidthAt?.(s)??track.width;
  for(let j=0;j<=2*pairs;j++){
   const d=(w-halfWidth-.05)*(j-pairs)/pairs;
   const pose={...offsetPoint(p,d),y:road.surfaceY(s,d),yaw:p.yaw};
   pose.roadPitch=Math.atan((road.surfaceY(s+.75,d)-road.surfaceY(s-.75,d))/1.5);
   pose.roadBank=Math.atan((road.surfaceY(s,d+.6)-road.surfaceY(s,d-.6))/1.2);
   if(!Number.isFinite(pose.x+pose.y+pose.z+pose.yaw+pose.roadPitch+pose.roadBank))assert.fail(label+' invalid road pose at '+s);
   const hit=contact.sweep(prior[j]??pose,pose);
   if(hit)assert.fail(`${label} obstructed at ${s.toFixed(2)} m, lateral ${d.toFixed(2)} m by ${hit.object.source}`);
   prior[j]=pose;
  }
  // Probe the verge in both directions. An empty grid would otherwise pass
  // every clearance test. A swept crossing must see narrow solids even if
  // both endpoints miss. This is a geometry test, not a simulated car lap.
  if(i%3===0)for(const side of [-1,1]){
   const yaw=p.yaw+side*Math.PI/2,y=road.surfaceY(s,0);
   const to={...offsetPoint(p,side*(w+15)),y,yaw};
   const from={...p,y,yaw};
   const hit=contact.sweep(from,to);
   if(!hit)continue;
   const {object,nx,nz,t}=hit;
   assert.ok(object.source&&t>0&&t<=1&&Math.abs(Math.hypot(nx,nz)-1)<1e-5,label+' invalid verge hit');
   if(!contacts.has(object.kind))contacts.set(object.kind,{from,to,t});
  }
 }
 const expected=track.circuitId==='city'?'building':'rock';
 assert.ok(contacts.has(expected),label+' missing '+expected+' contact on the verge');
 if(road===track){
  assert.ok(contacts.has('wall'),label+' missing walls or road blocks');
  if(track.circuitId!=='bayin')assert.ok(contacts.has('trunk'),label+' missing tree or cactus stems');
 }
 // After traversing the other sectors, move the camera and approach the
 // same physical locations. A re-created cache entry can have a new id.
 moveView(road,road.length*.55);
 for(const [kind,{from,to,t}] of contacts){
  const again=contact.sweep(from,to);
  assert.ok(again&&again.object.kind===kind&&Math.abs(again.t-t)<1e-5,label+' lost '+kind+' after LOD or cache change');
 }
 return contacts.keys();
}

for(const low of [false,true]){
 let branches=0;
 const kinds=new Set();
 for(const [id,layout,mesa] of layouts){
  const {track,terrain,moveView}=await world(id,layout,low,mesa);
  const label=[mesa?'mesa':id,layout,low?'low':'high'].join('/');
  const contact=createSolidContact(track,body);
  const index=installWorldSolids(T,track,terrain);
  assert.equal(index,track.worldSolids);
  if(id==='alpine'){
   assert.equal(typeof terrain.renderedGroundY.contactSurface,'function',label+' cirque not loaded');
   assert.equal(track.groundY,terrain.renderedGroundY.contactSurface,label+' driving below the visible slope');
  }
  assert.equal(installWorldSolids(T,track,terrain),index,label+' repeated installation rebuilt the index');
  if(id==='city'&&layout==='grand'){
   // W held from 5362 m rolls off the main grade onto three raised yard
   // slabs. The old terrain alone put the entire car below their surface.
   for(const [x,z] of [[117.1,-599.7],[124.2,-596.1],[131.1,-592.7],[137.8,-589.3]]){
    const ray=new T.Raycaster(new T.Vector3(x,25,z),new T.Vector3(0,-1,0));
    const concrete=ray.intersectObject(terrain.group,true).find(h=>
     h.object.name==='Return waterfront / lower works road to railway maintenance / concrete');
    assert.ok(concrete&&Math.abs(concrete.point.y-track.groundY(x,z))<.01,label+' lowered apron at '+x);
   }
  }
  if(id==='ginestre')checkCoastShelves(terrain,label);
  checkGrid(track,contact,label);
  for(const {mesh} of track.furnitureLandmarks.barriers){
   const {x,y,z}=new T.Box3().setFromObject(mesh.levels[0].object).getCenter(new T.Vector3());
   const matches=index.query({minX:x,maxX:x,minZ:z,maxZ:z});
   assert.ok(matches.some(o=>o.source===mesh.name&&o.minY<=y&&o.maxY>=y),label+' missing scanned concrete barrier '+mesh.name);
  }
  for(const road of [track,...track.branches??[]]){
   if(road!==track)branches++;
   const found=checkRoad(track,road,contact,label+'/'+(road.id??'main'),moveView);
   for(const kind of found)kinds.add(kind);
   if(road.id==='bonded-scale')checkWeighhouse(terrain,contact,label);
  }
 }
 assert.equal(branches,10);
 assert.deepEqual([...kinds].sort(),['building','pole','rock','trunk','wall']);
}
console.log('PASS full-width environment clearance, starting grids, off-road impacts and the port inspection canopy at both detail levels');
