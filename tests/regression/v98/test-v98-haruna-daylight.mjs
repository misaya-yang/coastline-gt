import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {celestialDirection} from '../../../assets/lighting/sky/registered-light.mjs';
import {feederSites,seatFeeder} from '../../../assets/terrain/haruna-architecture/feeder.mjs';
import {readHarunaStructures} from '../../../assets/terrain/haruna-architecture/structures.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {createNightLighting} from '../../../src/render/night-lighting.mjs';
import {applyWeather} from '../../../src/weather/weather.mjs';
import {regionalAir} from '../../../src/weather/regional-rain.mjs';
import {decodeHarunaElevation} from '../../../assets/terrain/haruna-geology/elevation.mjs';
import {mountLanternAir} from '../../../src/render/lantern-air.mjs';

const asset=path=>readFileSync(new URL('../../../assets/'+path,import.meta.url));
function unpack(path){
 const data=gunzipSync(asset(path));
 return data.buffer.slice(data.byteOffset,data.byteOffset+data.length);
}
const sky=JSON.parse(asset('lighting/sky/haruna.sky.json')).haruna;
const sun=new T.Vector3(...celestialDirection('haruna'));
assert(Math.abs(Math.asin(sun.y)*180/Math.PI-sky.sourceElevationDeg)<1e-7);
assert(Math.abs(Math.atan2(sun.z,sun.x)*180/Math.PI-sky.worldAzimuthDeg)<1e-7);
for (const variant of [sky,sky.low]){
 const bytes=asset('lighting/sky/'+variant.file);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),variant.sha256);
}
const climate=[];
for (const day of [false,true]) {
 const scene=new T.Scene(),track=createTrack(T,scene,{quickArt:true,circuitId:'akina'});
 if(day)track.day=true;
 const terrain=createTerrain(T,scene,track,{quickArt:true});
 assert.equal(terrain.sky.material.uniforms.night.value,day?0:1);
 terrain.groundY.setSurvey(decodeHarunaElevation(unpack('terrain/haruna-geology/haruna-elevation.bin.gz')));
 const weather=applyWeather(T,scene,terrain,track,{weather:'rain',physicalRain:true});
 assert.equal(weather.inspect().night,!day);
 const lighting=createNightLighting(T,scene,track,{terrain,weather:'rain'});
 assert.equal(lighting.stats().active,!day);
 climate.push(regionalAir('akina',false,{T,track}).key);
 lighting.dispose();
 weather.dispose();
 const surface=terrain.renderedGroundY;
 const sections=feederSites(track,surface);
 assert(sections.length===2&&sections.every(row=>row.length>=9));
 for(const pole of sections.flat()){
   assert.ok(Math.abs(track.project(pole.x,pole.z).lateral)>track.width+1.15);
   assert(pole.y<surface(pole.x,pole.z));
   assert(pole.y+pole.scale*7.93>track.sample(pole.s).y+6);
 }
 const parts=readHarunaStructures(T,unpack('terrain/haruna-architecture/feeder-'+(day?'high':'low')+'.bin.gz'));
 const parent=new T.Group();
 const advance=seatFeeder(T,parent,parts,track,surface,Array.from({length:8},()=>new T.MeshStandardMaterial()),!day);
 let cords=0;
 parent.traverse(o=>{
   if(o.name.startsWith('Haruna / insulated')){
     const points=o.geometry.attributes.position;
     for(let j=0;j<points.count;j++){
       const hit=track.project(points.getX(j),points.getZ(j));
       if(Math.abs(hit.lateral)<track.width+.5)
         assert(points.getY(j)>track.sample(hit.s).y+5,'wire must clear the travel lanes');
     }
     cords++;
   }
 });
 assert(cords>=4);
 advance({position:new T.Vector3(8000,0,8000)});
 assert(parent.children.every(group=>!group.visible));
}
assert.notEqual(...climate);
const resolve={fragmentShader:'void main(){col+=glare*mix(.005,.012,night);}',uniforms:{}};
mountLanternAir(resolve,{},'rain');
mountLanternAir(resolve,{},'rain');
assert.equal(resolve.fragmentShader.match(/vec3 lanternAir/g).length,1);
assert.match(resolve.fragmentShader,/col\+=lanternAir\(point\)/);
console.log('Haruna sky vector, energized lamp circuit, rain, seating & line clearance passed');
