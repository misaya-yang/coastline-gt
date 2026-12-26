import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';

for(const low of [true,false]){
 const scene=new T.Scene();
 const track=createTrack(T,null,{layout:'grand',circuitId:'ginestre',quickArt:true});
 const world=createTerrain(T,scene,track,{coastArt,quickArt:true,photographicSky:true,low});
 await world.scansReady;
 const arms=world.group.children.filter(o=>o.userData.geography?.startsWith('survey-coastal-chain'));
 assert.equal(arms.length,2);
 for(const arm of arms){
  const p=arm.geometry.attributes.position,indices=arm.geometry.index.array;
  const levante=arm.userData.geography.endsWith('levante');
  let highest=-Infinity,steepest=0;
  // Both sides of each triangle edge are on land. A one-vertex needle at
  // a survey boundary is easy to miss with widely separated vertical rays.
  for(let k=0;k<indices.length;k++){
   const a=indices[k],b=indices[k%3===2?k-2:k+1];
   const x=p.getX(a),z=p.getZ(a);
   if(levante?(x< -510||x> -230||z<753||z>1001):
              (x< -330||x> -80||z< -780||z> -550))continue;
   const y=p.getY(a),other=p.getY(b);
   if(y<0||other<0)continue;
   const run=Math.hypot(x-p.getX(b),z-p.getZ(b));
   steepest=Math.max(steepest,Math.abs(other-y)/run);
   highest=Math.max(highest,y);
  }
  assert.ok(highest>(levante?67:55),'retain the raised coastal shoulder');
  assert.ok(steepest<2.10,arm.name+' has an isolated spike or inverted seam');
  assert.ok(arm.geometry.attributes.normal.array.every(Number.isFinite));
 }
 const surface=world.group.getObjectByName('Stratified coastal escarpment / green terraces');
 const points=surface.geometry.attributes.position;
 assert.ok(points.getX(points.count-1)>2270&&points.getZ(0)<-2020,
  'the second watershed must have real vertices past the old first ridge');
 const bed=world.renderedGroundY;
 assert.ok(bed(444,-1360)>bed(385,-990)+80,'a higher divide is visible above the southern pass');
 assert.ok(bed(1662,-1364)>bed(1602,-340)+166,'the outer catchment has a valley and crest');
}
console.log('PASS Ginestre cape seam gradients and measured outer divides on both landscape tiers');
