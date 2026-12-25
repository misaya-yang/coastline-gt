import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';
import {decodeHarunaElevation} from '../../../assets/terrain/haruna-geology/elevation.mjs';
import {harunaExposureSites} from '../../../assets/terrain/haruna-geology/outcrops.mjs';

const geology=new URL('../../../assets/terrain/haruna-geology/',import.meta.url);
const compressed=name=>readFileSync(new URL(name,geology));
const unpack=name=>{
 const b=gunzipSync(compressed(name));
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
};
const source=JSON.parse(compressed('sources.json'));
assert.equal(createHash('sha256').update(compressed('haruna-elevation.bin.gz')).digest('hex'),source.sha256);
const field=decodeHarunaElevation(unpack('haruna-elevation.bin.gz'));
assert.ok(source.notice.includes('Copernicus WorldDEM-30'));
assert.ok(field(-700,-350,{}).y-field(-700,810,{}).y>110,'Haruna volcanic ridgeline must span measured relief');

for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'akina',quickArt:true});
 const world=createTerrain(T,scene,track,{low});
 const ground=world.renderedGroundY;
 const datum={near(x,z){
  const {lateral,y}=track.project(x,z);
  return {d:Math.abs(lateral),y};
 }};
 const probes=[];
 for(let s=0;s<track.length;s+=5){
  const p=track.sample(s);
  for(const d of [-track.width-2,-track.width,0,track.width,track.width+2]){
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   probes.push({x,z,before:ground(x,z)});
  }
 }
 const slope=[
  [-245,321],[201,122],[419,102],[307,310],[397,387],[493,333],[620,221],
 ].map(([x,z])=>[x,z,ground(x,z)]);
 world.groundY.setSurvey(field);
 await world.scansReady;
 for(const {x,z,before} of probes){
  assert.equal(ground(x,z),before,'Haruna cut and DEM do not alter driveable ground');
 }
 const changes=slope.map(([x,z,before])=>ground(x,z)-before);
 assert.ok(changes.some(d=>d<-4)&&changes.filter(d=>Math.abs(d)>.2).length>=3,'The visible middle slope uses the new earthwork');
 assert.ok(ground(310,440)<152,'The surveyed saddle remains open above the east ridge road');
 const sites=harunaExposureSites(track,ground,datum);
 assert.ok(sites.length>20&&new Set(sites.map(site=>site.form)).size===3);
 assert.ok(sites.every(({x,z,size})=>datum.near(x,z).d>track.width+5.8+2.1*size));
 console.log(low?'Low detail':'High detail',changes.map(x=>Math.round(x*100)/100),sites.length,'grounded outcrop candidates');
}

for(const form of ['split','brow','broken']){
 const high=decodeCoastalGeometry(T,unpack(form+'-high.geo.gz'));
 const low=decodeCoastalGeometry(T,unpack(form+'-low.geo.gz'));
 assert.ok(low.index.count<high.index.count*.57);
 const bounds=new T.Vector3().subVectors(low.boundingBox.max,low.boundingBox.min);
 assert.ok(bounds.x>1.7&&bounds.y>.85&&bounds.z>1.0,'Packed LOD retains rock relief on all axes');
}
