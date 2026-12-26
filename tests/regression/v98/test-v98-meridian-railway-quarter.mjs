import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as Three from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {meridianWorksAt,meridianWorksFallback,railwayParcels} from '../../../assets/terrain/port-industrial/works-sites.mjs';
import {installMeridianWorks,meridianRoadsideArt} from '../../../assets/terrain/port-industrial/works.mjs';
import {installRailwayQuarter,railwayInfill} from '../../../assets/terrain/port-industrial/railway-quarter.mjs';
import {stationBanks} from '../../../assets/terrain/port-industrial/station-gardens.mjs';
import {quayElevations} from '../../../assets/terrain/port-industrial/quay-light.mjs';

const actualFetch=globalThis.fetch;
const loaded=[];
globalThis.fetch=async url=>{
 assert.equal(url.protocol,'file:');
 loaded.push(url.pathname);
 return new Response(await readFile(url));
};
const T={...Three,TextureLoader:class {load(url,ready){ready(new Three.Texture());}}};
try{
 // Test the actual packed surfaces: the arcade is open to a glazed
 // shopfront, and the railway runs under a separate row of hoppers.
 const art=meridianRoadsideArt(T,false,{scan:false});
 for(const tier of ['far','near']){
  const at=async kind=>art.load('quarter-'+kind+'-'+tier);
  const arcade=await at('arcade'),maltings=await at('maltings'),customs=await at('customs');
  const face=(model,x,y,z)=>new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(0,0,-1),0,25)
   .intersectObject(model,true)[0];
  const door=face(arcade,2.76,2.02,12),pier=face(arcade,0,2.02,12),arch=face(arcade,2.76,5.36,12);
  assert(door.object.name.endsWith(' / glass')&&door.distance>5.4&&door.distance<6);
  assert(pier.distance<2.5&&arch.distance<2.2,'real column, vaulted soffit and recessed shop');
  const hopper=x=>new T.Raycaster(new T.Vector3(x,3.68,-7.10),new T.Vector3(0,1,0),0,15)
   .intersectObject(maltings,true)[0];
  assert(hopper(-2.82).distance<.80&&hopper(-4.16).distance>1.6,'tapered discharge chute');
  const wagon=face(maltings,-2.82,2.5,7.40);
  assert(wagon?.object.name.endsWith(' / steel')&&Math.abs(wagon.point.z-3.375)<.02,
   'separate rail wagon under the chute');
  const middle=face(customs,8.75,8.54,18),edge=face(customs,4.31,8.54,18);
  assert(middle.object.name.endsWith(' / glass')&&middle.distance+1<edge.distance,
   'passenger saloon wraps the quay in plan');
 }
 const visited=new Set();
 for(const layout of ['classic','grand']){
  const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'city',layout,quickArt:true});
  const terrain=createTerrain(T,scene,track,{quickArt:true});
  await terrain.scansReady;
  const ground=terrain.renderedGroundY;
  const parent=new T.Group(),m=new T.Matrix4(),available=new Set();
  // The first set of real buildings in each layout supplies the addresses.
  // This catches cadastral changes without hardcoding the RNG stream here.
  terrain.group.traverse(mesh=>{
   if(!mesh.isInstancedMesh||!mesh.name.startsWith('Meridian / '))return;
   for(let j=0;j<mesh.count;j++){
    mesh.getMatrixAt(j,m);
    const site=meridianWorksAt(m.elements[12],m.elements[14]);
    if(site?.tiered)available.add(site);
   }
  });
  const plans=Array.from(available,site=>{
   visited.add(site);
   const placeholder=new T.Group();
   placeholder.name=meridianWorksFallback(site.id)+'shell';
   parent.add(placeholder);
   return {site,origin:[site.x,ground(site.x,site.z),site.z,0]};
  });
  const blocks=await installMeridianWorks(T,parent,track,plans);
  assert.equal(blocks.length,plans.length);
  assert(blocks.length>=22&&blocks.some(o=>o.userData.railwayParcel==='passenger-terminal'));
  assert(!parent.children.some(o=>o.name.startsWith('Meridian provisional')));
  const ward=await installRailwayQuarter(T,parent,track,ground,{scan:false});
  assert.equal(ward.children.filter(o=>o.userData.railwayFooting).length,railwayInfill.length);
  const lots=[...blocks,...ward.children.filter(o=>o.userData.railwayFooting)];
  const bounds=lots.map(lot=>new T.Box3().setFromObject(lot));
  for(const [i,b] of bounds.entries()){
   for(let j=0;j<i;j++)assert(!b.intersectsBox(bounds[j]),lots[i].name+' overlaps '+lots[j].name);
   for(let u=0;u<=6;u++)for(let v=0;v<=6;v++){
    const x=b.min.x+(b.max.x-b.min.x)*u/6,z=b.min.z+(b.max.z-b.min.z)*v/6;
    const q=track.project(x,z);
    assert(Math.hypot(q.x-x,q.z-z)>track.width+7.5,lots[i].name+' encroaches on road');
    assert(b.min.y<ground(x,z),lots[i].name+' has an exposed foundation');
   }
  }
  for(const bank of stationBanks(track,ground)){
   for(const p of bank.plants){
    assert(p.margin>5.2&&p.y<ground(p.x,p.z));
    for(const b of bounds)assert(b.distanceToPoint(new T.Vector3(p.x,p.y,p.z))>3,'root against a wall');
   }
  }
  const ship=ward.children.find(o=>o.userData.railwayParcel==='cable-repair-berth');
  assert.equal(ship.position.y,-.55);
  const keel=new T.Box3().setFromObject(ship);
  assert(keel.min.y< -3&&keel.max.x< -280.99&&keel.min.z>223,'tender clears wall and pier');
  assert(keel.min.y-ground(ship.position.x,ship.position.z)>.8);
  const atlas=quayElevations(T,new T.Group(),lots);
  const {data,width}=atlas.image;
  for(const p of lots.filter(o=>['station-arcade','maltings','passenger-terminal'].includes(o.userData.railwayParcel))){
   const i=Math.floor((p.position.x+368)/2),j=Math.floor((p.position.z+1280)/2);
   assert(data[2*(i+j*width)]>24,p.name+' missing from dock shadow and glazing survey');
  }
  atlas.dispose();
  const lite={...T};
  loaded.length=0;
  const basic=await installRailwayQuarter(lite,new T.Group(),track,ground,{low:true,scan:false});
  const fallback=await installMeridianWorks(lite,new T.Group(),track,plans,{low:true});
  assert(loaded.length>5&&loaded.every(s=>!s.includes('-near.bin.gz')));
  assert([...fallback,...basic.children.filter(o=>o.isLOD)].every(lod=>lod.levels.length===2));
 }
 assert.equal(visited.size,railwayParcels.length,'every replacement matches an active lot');
}finally{globalThis.fetch=actualFetch;}
console.log('Meridian Railway Quarter: two routes, pier clearance, projected roofs, glass and hopper depth, compact LOD');
