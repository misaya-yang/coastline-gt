import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';
import {foceLowWater,gradeFoceInlet,resampleFoceShoreline} from '../../../assets/terrain/ginestre-foce.mjs';
import {ginestreTour} from '../../../assets/terrain/ginestre-tour-plan.mjs';

assert.equal(gradeFoceInlet(-90,-455,8,14,7),8,'foce grading reserves the legacy road and shoulder');
assert.equal(gradeFoceInlet(-200,126,8,90,7),8,'foce grading is local');
const foce=ginestreTour.find(site=>site.id==='foce');
assert.ok(foce.reach[1]-foce.reach[0]>=1000);

for(const layout of ['grand','classic'])for(const low of [false,true]){
 const scene=new T.Scene();
 const track=createTrack(T,scene,{circuitId:'ginestre',layout,quickArt:true});
 const terrain=createTerrain(T,scene,track,{coastArt,low,photographicSky:true});
 const bed=terrain.renderedGroundY;
 assert.ok(bed(-155,-461)<foceLowWater-1,'open water extends into the navigable inlet');
 assert.ok(bed(-200,-491)<foceLowWater-1,'a sheltered mooring clears the bed');
 assert.ok(bed(-223,-525)>8,'the near headland carries a terrace up out of the sea');
 assert.ok(bed(-251,-477)<foceLowWater,'the rock shoulder ends in the sea');
 assert.ok(bed(-287,-277)<foceLowWater&&bed(-270,-277)>foceLowWater+3,
  'the northern ledges rise out of the same sea');
 assert.ok(bed(-247,-277)>2&&bed(-247,-277)-bed(-270,-277)>13,
  'the fishers’ street sits above the ledges');
 assert.equal(terrain.sea.position.y,foceLowWater);
 const cape=terrain.group.children.find(mesh=>mesh.userData.geography==='survey-coastal-chain-ponente');
 assert.ok(cape,'retain the surveyed coastal range');
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
 for(const [x,z] of [[-150,-465],[-170,-480],[-179,-491]]){
  ray.ray.origin.set(x,90,z);
  const rock=ray.intersectObject(cape,false)[0];
  assert.ok(!rock||rock.point.y<=foceLowWater,'the surveyed toe does not cover the harbour water');
 }
 const strip=terrain.sea.material.uniforms.coastT.value.image;
 const before=strip.data.slice();
 resampleFoceShoreline(terrain.group,bed);
 const waterline=z=>{
  const i=Math.floor((z+1500)/3600*strip.width),sampleZ=-1500+3600*(i+.5)/strip.width;
  const sampleX=-540+620*(strip.data[i*4]*256+strip.data[i*4+1])/65535;
  assert.ok(Math.abs(bed(sampleX,sampleZ)-foceLowWater)<.07,'surf uses the visible shoreline');
  return sampleX;
 };
 assert.ok(waterline(-475)> -135,'the revised waterline reaches the real inner harbour');
 assert.ok(waterline(-431)< -148,'the outside shoulder still protects the harbour');
 assert.ok(waterline(-405)< -190,'the old coastal reach blends out beyond the inlet');
 assert.ok(waterline(-277)< -270,'the breakwater shader reaches the northern cliff foot');
 assert.deepEqual(strip.data.slice(450*4,460*4),before.slice(450*4,460*4),'other shore sections are untouched');
 assert.ok(Math.max(...Array.from({length:layout==='grand'?54:21},(_,i)=>{
  const point=track.sample((layout==='grand'?5660:2050)+i*20);
  return bed(point.x,point.z)-point.y;
 }))<-.20,'rendered terrain stays beneath the road');
}
console.log('PASS Ginestre Foce navigable basin, distinct outer shore and shader sea level on both route and detail settings');
