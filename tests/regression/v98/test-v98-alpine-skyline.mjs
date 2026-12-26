import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeGalibierGrade} from '../../../assets/terrain/alpine-schist/loader.mjs';
import {decodeAlpineSurvey,alpineCuts,alpineHeadwall} from '../../../assets/terrain/alpine-survey.mjs';

const bytes=name=>Uint8Array.from(gunzipSync(readFileSync(new URL('../../../assets/terrain/'+name,import.meta.url)))).buffer;
const survey=decodeAlpineSurvey(bytes('alpine-galibier.elev.gz'));
for(const low of [false,true]){
 const track=createTrack(T,null,{circuitId:'alpine',layout:'grand',quickArt:true});
 const terrain=createTerrain(T,new T.Scene(),track,{low,quickArt:true});
 const grade=decodeGalibierGrade(bytes('alpine-schist/galibier-grading-'+(low?'compact':'full')+'.bin.gz'));
 terrain.groundY.setAlpineSurvey(survey,alpineCuts,alpineHeadwall,grade.elevation);
 const tiles=terrain.group.children.filter(m=>m.name==='Snowline / exposed ridges and scree');
 // Check a fan of real rendered terrain samples along the route heading.
 // The former cropped valley opened to sky BELOW the driver's eye.
 for(const station of [1810,1910,1980,2420,4070,6690]){
  const p=track.sample(station);
  let high=-Infinity,lowAngle=Infinity;
  for(const yaw of [p.yaw-.07,p.yaw,p.yaw+.07]){
   let angle=-Infinity;
   for(let d=1360;d<2770;d+=20){
    const x=p.x+d*Math.sin(yaw),z=p.z+d*Math.cos(yaw);
    const edge=Math.max(Math.abs(x),Math.abs(z));
    if(edge<1240||edge>2550)continue;
    const y=terrain.groundY.rendered(x,z);
    angle=Math.max(angle,Math.atan2(y-p.y-2.4,d));
   }
   lowAngle=Math.min(lowAngle,angle);
   high=Math.max(high,angle);
  }
  assert(lowAngle>.012&&high>.053,'missing physical divide above pass '+station);
  assert(high<.32,'an abrupt vertical wall obscures the pass '+station);
 }
 const pos=tiles[0].geometry.attributes.position;
 assert(pos.getX(pos.count-1)>2520&&pos.getZ(0)<-2520,'missing outer terrain triangles');
 for(const shape of tiles){
  assert(shape.geometry.attributes.position===pos);
  assert(Number.isFinite(shape.geometry.boundingSphere.radius));
 }
}
console.log('PASS Galibier physical sightlines across the snow gallery and outer valleys');
