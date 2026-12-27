import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {collectStructures,portApronSurface} from '../../../src/world/solid-structures.mjs';
import {createSolidGrid} from '../../../src/world/solid-grid.mjs';
import {createSolidContact} from '../../../src/driving/solid-contact.mjs';
import {assembly} from '../../../assets/terrain/port-industrial/geometry.mjs';
import {quayContainerVariants} from '../../../assets/terrain/port-industrial/quay-containers.mjs';

function index(track,terrain){
 const grid=createSolidGrid(track);
 collectStructures(T,track,terrain,grid);
 return (x,y,z)=>grid.query({minX:x,maxX:x,minZ:z,maxZ:z}).filter(p=>{
  if(y<p.minY||y>p.maxY)return false;
  if(p.radius)return Math.hypot(p.x-x,p.z-z)<=p.radius;
  for(let i=0;i<p.planes.length;i+=3){
   const [nx,nz,limit]=p.planes.subarray(i,i+3);
   if(x*nx+z*nz>limit+.0001)return false;
  }
  return true;
 }).map(p=>p.source);
}
function offset({x,y,z,yaw},across,rise,along=0){
 return [x+Math.cos(yaw)*across+Math.sin(yaw)*along,y+rise,z-Math.sin(yaw)*across+Math.cos(yaw)*along];
}
async function world(circuitId,layout,low){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId,layout,quickArt:true});
 const terrain=createTerrain(T,scene,track,{low,quickArt:true});
 await Promise.all([track.furnitureReady,terrain.scansReady]);
 return {track,terrain,at:index(track,terrain)};
}

for(const low of [true,false]){
 // The real scale room, eight supports, handrails and overhead roof share
 // finish batches. The road remains open through the whole inspection shed.
 const {track,at}=await world('city','grand',low);
 const scale=track.branchById.get('bonded-scale').sample(170);
 for(const along of [-11.65,-5.82,5.82,11.65])for(const across of [-7.55,7.55]){
  assert(at(...offset(scale,across,.18,along)).includes('Bonded scale / inspection canopy / concrete'));
  assert(at(...offset(scale,across,1,along)).includes('Bonded scale / inspection canopy / iron'));
 }
 assert(at(...offset(scale,-10.31,.6)).includes('Bonded scale / inspection canopy / concrete'));
 for(let z=-13;z<=13;z+=.5)for(const x of [-4.05,0,4.05])assert.deepEqual(at(...offset(scale,x,.82,z)),[]);
 assert.deepEqual(at(...offset(scale,7.55,.43,0)),[],'gap between trestles is not a wall');

 const pass=await world('alpine','classic',low);
 for(let i=2;i<77;i+=4){
  const q=pass.track.sample(.24*pass.track.length+i);
  assert(pass.at(...offset(q,-10.1,.6)).includes('Avalanche gallery / uphill retaining wall'));
  assert.deepEqual(pass.at(...offset(q,-8.92,.6)),[],'raised footway is clear');
  assert.deepEqual(pass.at(...offset(q,0,.6)),[],'open gallery under climbing roof');
 }
 const edge=pass.track.branchById.get('alpine-kept-road'),q=edge.sample(61);
 for(const [d,name] of [[6.9,'outer retaining spine'],[-6.45,'valley parapet']]){
  const [x,,z]=offset(q,d,0);
  const y=pass.terrain.renderedGroundY(x,z);
  assert(pass.at(x,y+.54,z).includes('Old pass / '+name),name);
 }
}

{
 const {at,terrain}=await world('ginestre','classic',false);
 const villa={...terrain.landmarks.villa,yaw:terrain.landmarks.villa.rot};
 assert(at(...offset(villa,0,1)).includes('Lime plaster wall panels'));
 // This 8.4 x 6 m villa is rotated. Its bounding rectangle includes empty
 // air outside its corner and the flagstone forecourt.
 assert.deepEqual(at(...offset(villa,0,.54,-4.68)),[]);
 assert.deepEqual(at(...offset(villa,4.84,1,2.23)),[]);
 assert(at(...offset(villa,4.17,.24)).includes('Cut limestone plinths and arch voussoirs'));
}

// One industrial batch, two separated walls and a lintel. Move a whole
// rotated parent off the origin and hide its near LOD, as a chase camera does.
{
 const k=assembly(T,{concrete:new T.MeshBasicMaterial()});
 for(const x of [-4,4])k.slab('concrete',0x999999,[x,2,0],[.28,4,7]);
 k.slab('concrete',0x999999,[0,4,0],[8,.6,7]);
 k.slab('concrete',0x999999,[0,.1,0],[8,.2,7]);
 k.round('concrete',0x999999,[2,0,2],[2,.91,2],.077);
 const lod=new T.LOD(),near=k.finish('Dock'),frame={x:55,y:5,z:-40,yaw:1.07};
 lod.position.set(frame.x,frame.y,frame.z);lod.rotation.y=frame.yaw;
 lod.addLevel(near,0);lod.addLevel(new T.Mesh(new T.BoxGeometry(18,8,14)),25);
 near.visible=false;
 const at=index({}, {group:lod,renderedGroundY:()=>frame.y});
 for(const side of [-1,1]){
  assert.deepEqual(at(...offset(frame,side*4,.5)),['Dock / concrete']);
  assert.deepEqual(at(...offset(frame,side*3.5,.5)),[]);
 }
 assert.deepEqual(at(...offset(frame,2,.45,2)),['Dock / concrete']);
 assert.deepEqual(at(...offset(frame,2.08,.45,2)),[]);
 assert.deepEqual(at(...offset(frame,0,1)),[]);
}

// A district draw crosses multiple broadphase cells. Driving straight
// through an open loading bay must not intersect its neighbours, even on
// the first query that activates the face partition.
{
 const pos=[];
 function quad(x0,x1,y0,y1){
  pos.push(x0,y0,0,x1,y0,0,x1,y1,0,x0,y0,0,x1,y1,0,x0,y1,0);
 }
 quad(-7,-2.5,0,5);quad(2.5,7,0,5);quad(-7,7,4,5);quad(85,96,0,5);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 const mesh=new T.Mesh(g);
 mesh.name='Meridian / Waterfront shop / concrete';
 mesh.position.set(-1,2,7);
 const track={worldSolids:createSolidGrid()};
 collectStructures(T,track,{group:mesh,renderedGroundY:()=>2},track.worldSolids);
 // The draw can move, be hidden or be replaced after registration.
 mesh.position.z=1000;mesh.visible=false;
 const body=createSolidContact(track,{halfWidth:1,halfLength:2.2});
 const sweep=x=>body.sweep({x,y:2,z:-12,yaw:0},{x,y:2,z:45,yaw:0});
 assert.equal(sweep(-1),null);
 for(const x of [-6,4,88]){
  const hit=sweep(x);
  assert.equal(hit?.object.source,mesh.name);
  assert(Math.abs(hit.t*57-(7+12-2.2))<.04,'hit the visible wall and no unmodelled apron');
 }
 assert.equal(sweep(50),null);
}

// Service lanes and elevated aprons, never ceilings, carry the tyres.
// Keep contact across 26 mm expansion joints in the merged finish.
{
 const yard=assembly(T,{concrete:new T.MeshStandardMaterial()});
 for(const [a,b] of [[-3,-.013],[.013,3]]){
  yard.paving(0x777777,[[a,1,0],[a,1.5,4],[b,1.5,4],[b,1,0]]);
 }
 yard.slab('concrete',0x777777,[0,5,2],[9,.3,8]);
 const group=yard.finish('Merged street and canopy');
 group.position.set(10,2,10);group.rotation.y=Math.PI/2;group.updateMatrixWorld(true);
 const surface=portApronSurface(T,group,()=>.3,createSolidGrid());
 for(const z of [8.5,9.99,10,10.01,11.5])assert.ok(Math.abs(surface(12,z)-3.25)<1e-5,'wheel fell through joint');
 assert.equal(surface(12,13.1),.3,'canopy overhang does not raise the ground');
}

// A shipping container is a complete closed body despite the corrugations,
// door rods and castings sharing its draw. Leave the driving aisle open.
{
 const {g,mat}=quayContainerVariants(T)[0].parts[0];
 const cargo=new T.InstancedMesh(g,mat,2);
 cargo.name='Meridian / landed dry boxes';
 for(let i=0;i<2;i++)cargo.setMatrixAt(i,new T.Matrix4().makeRotationY(Math.PI/2).setPosition(0,0,i*7));
 const at=index({}, {group:cargo,groundY:()=>0});
 for(const z of [0,7])for(const x of [-5.9,0,5.9])assert.deepEqual(at(x,.65,z),[cargo.name]);
 assert.deepEqual(at(0,.65,3.5),[]);
}
console.log('Grounded walls follow the paved and branch alignments. Gateways, plinth corners and high beams stay clear.');
