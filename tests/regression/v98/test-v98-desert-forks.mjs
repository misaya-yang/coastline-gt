import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {offsetPoint} from '../../../src/world/road-network.mjs';
import {installRegionDetails} from '../../../assets/terrain/region-detail-v9.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {installStrikeBelts} from '../../../assets/terrain/desert-survey/strike-belts.mjs';
import {exposedBenchSurface} from '../../../assets/terrain/desert-survey/alluvial-fans.mjs';
import {install,shelfDeposits} from '../../../assets/terrain/choices/desert.mjs';
import {fragments,surface} from './desert-bed-contact.mjs';

const raw=gunzipSync(readFileSync(new URL('../../../assets/terrain/desert-survey/red-canyon-height.bin.gz',import.meta.url)));
const profile=decodeRedCanyon(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
const classic=createTrack(T,null,{circuitId:'desert'});
assert(!classic.branches?.length,'The classic alignment and photography loop remain independent');

function checkOverhead(group,edge){
 const matrix=new T.Matrix4(),v=new T.Vector3(),crossings=new Set();
 group.traverse(mesh=>{
  if(mesh.name!=='Distribution feeder / sagged conductors')return;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   const [x,z]=[matrix.elements[12],matrix.elements[14]];
   if(x<590||x>825||z< -835||z> -625)continue;
   for(const t of [-.5,0,.5]){
    v.set(0,t,0).applyMatrix4(matrix);
    const hit=edge.project(v.x,v.z);
    if(hit.distance>edge.halfWidth+1.9)continue;
    // At the old western crossing the lowest cable sagged to 4.05 m.
    assert(v.y-edge.surfaceY(hit.s,hit.lateral)>5.6,'Keep the neutral above the haul road');
    crossings.add(hit.s<edge.length/2?'east':'west');
   }
  }
 });
 assert.equal(crossings.size,2);
}

function checkOldDeposits(details,edge,ground){
 const m=new T.Matrix4(),p=new T.Vector3();
 let westernBank=false;
 details.traverse(mesh=>{
  if(!mesh.name.includes('Dry wash deposits')||!mesh.name.includes('talus'))return;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,m);p.setFromMatrixPosition(m);
   const hit=edge.project(p.x,p.z);
   if(hit.distance>25)continue;
   if(hit.s>285&&hit.s<322)westernBank=true;
   // In the view from 6040 m a stone had stayed on the removed grid.
   const {position}=mesh.geometry.attributes;
   let foot=Infinity;
   for(let n=0;n<position.count;n++){
    p.fromBufferAttribute(position,n).applyMatrix4(m);
    foot=Math.min(foot,p.y-ground(p.x,p.z));
   }
   assert(foot<0,'Upper shelf rock must reach the excavated slope');
  }
 });
 assert(westernBank,'Keep the exposed talus at the return to Dry Creek');
}

let highCost;
for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout:'grand',quickArt:true});
 const edge=track.branchById?.get('painted-shelf');
 assert(edge&&edge.surface==='packedGravel'&&track.surfaceType(edge.start+200)==='asphalt');
 assert(edge.end-edge.start-edge.length>110&&edge.width<2*track.width);
 assert(edge.sample(213).y<track.sample(edge.progressAt(213)).y-9);
 const terrain=createTerrain(T,scene,track,{low});
 await terrain.scansReady;
 const {groundY,group,renderedGroundY:ground}=terrain;
 groundY.setRedCanyon(profile,surveyedRedCanyonHeight,weatherBeds);
 const inset=group.children.find(m=>m.userData.forkCut===edge.id);
 assert(inset,'The coarse outer grid must be replaced under the cut');
 // From below the highway those embankments can silhouette against sky.
 // On such rows the ground layer cannot contribute to RGB coverage.
 track.conformShoulderToGround(ground,terrain);
 const main=track.root.children.find(m=>m.userData.verge);
 const {position:knots,vergeContact,uv}=main.geometry.attributes;
 let exposed=0;
 for(let k=0;k<knots.count;k++){
  const s=uv.getY(k)*track.length/Math.round(track.length/2);
  if(uv.getX(k)<5.05||s<edge.start||s>edge.end)continue;
  const floor=ground(knots.getX(k),knots.getZ(k));
  const top=track.surfaceY(s,track.width+1.95);
  if(top-floor>.65&&Math.abs(knots.getY(k)-floor+.048)<.001){
   assert.equal(vergeContact.getX(k),0,'daylight through elevated bank at '+s);
   exposed++;
  }
 }
 assert.ok(exposed>5,'sample the upper highway from the cut');
 const bed=surface(inset);
 for(let s=0;s<edge.length;s+=.5)for(const d of [-5.8,-4,0,4,5.8]){
  const {x,z}=offsetPoint(edge.sample(s),d),drawn=bed(x,z);
  assert(Math.abs(drawn-ground(x,z))<.0002,'Roadbed helper disagrees with a rendered face');
  assert(edge.surfaceY(s,d)-drawn>.15,'The old mesa penetrates the deck at '+s);
 }
 checkOverhead(group,edge);
 const datum={near(x,z){
  const p=track.project(x,z);
  return {d:Math.hypot(x-p.x,z-p.z),y:p.y};
 }};
 const details=installRegionDetails(T,group,{id:'desert',track,datum,groundY});
 await details.ready;
 checkOldDeposits(details.group,edge,ground);
 // Reuse both archived Blender levels, supplying only a material in place
 // of the browser image decoder. Verify the detached pieces separately.
 const material=new T.MeshStandardMaterial(),banks=new T.Group();
 await installStrikeBelts(T,banks,{track,datum,ground,low,rockMaterial:material},{children:[{material}]});
 install(T,banks,{track});
 const shelf=banks.getObjectByName('Painted Shelf / South Rim haul road');
 assert(shelf);
 const steepBanks=new Set();
 let cost=0;
 for(const mesh of shelf.children){
  const {geometry:g,userData:site}=mesh,{position:p,normal}=g.attributes;
  assert(g.attributes.localOcclusion&&g.attributes.chalkBeds);
  cost+=g.drawRange.count;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i);
   assert(edge.project(x,z).distance>edge.halfWidth+1.95,'Rock in the lower shoulder');
   assert(Math.abs(track.projectMain(x,z).lateral)>track.width+3,'Rock in the upper shoulder');
   if(p.getY(i)-ground(x,z)>3&&Math.abs(normal.getY(i))<.45)steepBanks.add(site.side);
  }
  if(site.formation<4)continue;
  const [, ...stones]=fragments(mesh),fan=surface(mesh,low?38*9*6:78*18*6);
  assert(stones.length);
  for(const stone of stones)assert(stone.some(i=>{
   const x=p.getX(i),z=p.getZ(i);
   return p.getY(i)<Math.max(ground(x,z),fan(x,z));
  }),'A detached scan must intersect the fitted outwash');
 }
 assert.equal(steepBanks.size,2);
 const deposits=[],top=exposedBenchSurface(shelf,ground);
 shelfDeposits(deposits,edge,top,low);
 assert(deposits.some(p=>p.species==='stone')&&deposits.some(p=>p.species==='scrub'));
 for(const p of deposits){
  assert(p.y<top(p.x,p.z));
  assert(edge.project(p.x,p.z).distance>edge.halfWidth+2+.76*p.height);
 }
 if(!low)highCost=cost;
 else assert(cost<.35*highCost,'Preserve the independent compact survey');
}
console.log('Painted Shelf keeps both roads clear, both low spans elevated and the old and new scree seated.');
