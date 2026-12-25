import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import * as T from '../../../vendor/three/build/three.module.js';
import {installEstuary} from '../../../assets/terrain/estuary-extension.mjs';
import {EAST_CANAL} from '../../../assets/terrain/estuary-landform.mjs';
import {installMeridianRenewal} from '../../../assets/terrain/port-industrial/renewal.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';

test('fabricated port parcels clear the road and the warehouse has working-depth bays',async()=>{
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'city',layout:'grand',quickArt:true});
 const terrain=createTerrain(T,scene,track,{quickArt:true});
 await terrain.scansReady;
 const groundY=terrain.renderedGroundY;
 const ancestor=await installEstuary(T,scene,{track,groundY,scan:false});
 const abutment=ancestor.getObjectByName('East causeway / keyed south abutment and flared return');
 assert(abutment?.isLOD);
 ancestor.updateMatrixWorld(true);
 const face=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1),0,22);
 for(const {object:model} of abutment.levels.slice(0,2)){
  const above=new T.Box3().setFromObject(model).max.y;
  assert(above<track.project(842,127).y-.9,'bridge abutment always clears the route deck');
  for(const x of [821,839,858,869]){
   for(const y of [EAST_CANAL.level-.29,EAST_CANAL.level+.74,1.42]){
    face.ray.origin.set(x,y,EAST_CANAL.centre(x)-20);
    assert(face.intersectObject(model,true).length,`continuous abutment face at ${x} m, elevation ${y}`);
   }
  }
 }
 const originalFetch=globalThis.fetch,loaded=[];
 globalThis.fetch=async url=>{
  if(url.protocol!=='file:'||!url.pathname.includes('/works-renewal-'))return originalFetch(url);
  loaded.push(url.pathname.split('/').at(-1));
  return new Response(await readFile(url));
 };
 try{
  const low=await installMeridianRenewal(T,new T.Group(),{track,groundY,low:true,scan:false});
  assert.equal(loaded.length,4);
  assert(loaded.every(asset=>asset.endsWith('-far.bin.gz')));
  assert(low.children.every(site=>site.levels.length===2));
  const full=await installMeridianRenewal(T,ancestor,{track,groundY,scan:false});
  const {sites,skipped}=full.userData.renewal;
  assert.deepEqual(skipped,[]);
  assert.deepEqual(sites.map(site=>site.id).sort(),['hull','rail','tide','transit']);
  assert.equal(loaded.filter(asset=>asset.endsWith('-near.bin.gz')).length,4);
  assert(full.children.every(site=>site.levels.length===3));
  for(const site of sites){
   assert(site.clearance>track.width+3.2);
   const bottom=site.position[1]+site.bounds[0][1];
   const upperFooting=site.position[1]+.21;
   assert(bottom<site.min-.06&&upperFooting>site.min,site.id+' reaches the rendered apron');
  }
  const stock=ancestor.children.find(o=>o.name.includes('split-bay transit shed')&&o.position.x===-115);
  assert.equal(stock.visible,false,'old transit wall is hidden only after successful replacement');
  assert.equal(stock.children.length,0,'retired warehouse must not reappear in the static depth survey');
  assert.equal(stock.levels.length,0,'retired LOD records do not retain the old mesh buffers');
  const transit=full.children.find(o=>o.name.includes('bonded distribution shed'));
  ancestor.updateMatrixWorld(true);
  for(const {object:model} of transit.levels.slice(0,2)){
   const dir=new T.Vector3(0,0,-1).transformDirection(transit.matrixWorld);
   const cast=x=>new T.Raycaster(new T.Vector3(x,2.18,19).applyMatrix4(transit.matrixWorld),dir,0,14)
    .intersectObject(model,true)[0];
   const open=cast(-3.62),closed=cast(-13.5);
   assert(open&&closed&&open.distance>closed.distance+1.4,'distinct depth for recessed shutter and open bay');
  }
  const shared=await installMeridianRenewal(T,terrain.group,{track,groundY,shared:true,scan:false});
  assert.deepEqual(shared.userData.renewal.sites.map(site=>site.id),['hoist']);
 }finally{globalThis.fetch=originalFetch;}
});
