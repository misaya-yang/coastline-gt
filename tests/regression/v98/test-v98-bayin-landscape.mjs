import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {bayinRiverFrame} from '../../../assets/track/routes.mjs';
import {decodeSurvey95} from '../../../assets/terrain/survey-relief.mjs';
import {applyBayinLandscape,bayinExtent,decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
import {bayinSteppePlan,bayinTerraceShrubPlan,installBayinSteppe} from '../../../assets/terrain/bayin-steppe.mjs';

const fixture = filename=>{
 const payload=gunzipSync(readFileSync(new URL(`../../../assets/terrain/${filename}`,import.meta.url)));
 return payload.buffer.slice(payload.byteOffset,payload.byteOffset+payload.byteLength);
};
const field=fixture('bayin/tianshan-field.bin.gz');
const count=new DataView(field).getUint16(4,true);
assert.equal(2*bayinExtent/(count-1),4);
assert.throws(()=>decodeBayinField(field.slice(0,-1)),/Incomplete/);
const old=decodeSurvey95(fixture('regions/bayin-survey95.bin.gz'));
const sample=decodeBayinField(field);
sample.measuredDrainage=true;
const sources=JSON.parse(readFileSync(new URL('../../../assets/terrain/bayin/landform-sources.json',import.meta.url)));
assert.equal(Object.keys(sources.worlddem).length,3);
assert(sources.resolvedChannelFraction>.025&&sources.resolvedChannelFraction<.075);
assert(sources.resolvedFanFraction>.065&&sources.resolvedFanFraction<.15);
let finerSlopes=0;
for(let z=-950;z<-460;z+=17)for(let x=760;x<1140;x+=17){
 const curvature=f=>f(x+8,z,{}).y+f(x,z,{}).y-2*f(x+4,z,{}).y;
 if(Math.abs(curvature(sample))>Math.abs(curvature(old))+.52)finerSlopes++;
}
assert(finerSlopes>70,'measured gullies are resolved below the old 17 m grid');

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'bayin',quickArt:true});
const ground=createTerrain(T,scene,track);
const positions=[];
for(let s=0;s<track.length;s+=5.7){
 const t=track.sample(s);
 for(const d of [-12,0,12]){
  const x=t.x+Math.cos(t.yaw)*d,z=t.z-Math.sin(t.yaw)*d;
  positions.push({x,z,y:ground.renderedGroundY(x,z)});
 }
}
const points=[[-990,110],[950,-680],[1500,550],[911,-550],[1300,-970]];
const terrainBefore=points.map(([x,z])=>ground.renderedGroundY(x,z));
ground.groundY.setSurvey(sample);
assert(points.some(([x,z],i)=>Math.abs(ground.renderedGroundY(x,z)-terrainBefore[i])>14),'satellite frame deforms the distant mesh');
for(const {x,z,y} of positions)assert.equal(ground.renderedGroundY(x,z),y,'road, shoulder and collision datum are preserved');
await ground.scansReady;

const river=bayinRiverFrame(track);
const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
const surface=ground.renderedGroundY;
const shrubs=bayinTerraceShrubPlan(track,datum,surface);
assert(shrubs.length>=4&&shrubs.length<=24,'the alpine basin only has occasional low shrub pockets');
const bankStations=[];
for(const plant of shrubs){
 const bank=river.at(plant.x,plant.z);
 assert(Math.abs(bank.d)>=bank.width+4.6);
 assert(datum.near(plant.x,plant.z).d>=track.width+15);
 assert(plant.y<surface(plant.x,plant.z)&&plant.h<1.56);
 bankStations.push(bank.u);
}
bankStations.sort((a,b)=>a-b);
assert(bankStations.some((s,i)=>i>0&&s-bankStations[i-1]>110),'preserve long treeless reaches');
ground.group.traverse(o=>assert(!/olive/i.test(o.name),'no olive facsimiles in the Bayanbulak basin'));
const plants=bayinSteppePlan({track,datum,surface});
assert(plants.length>1100&&plants.length<3400);
assert(plants.filter(p=>p.wet).length>10,'river bank grows taller sedges');
assert(plants.filter(p=>p.wet).length<plants.length*.18,'sedge stays local');
for(const row of plants){
 const {x,y,z,h}=row,water=river.at(x,z);
 assert.equal(surface(x,z)-.041,y);
 assert(datum.near(x,z).d>=track.width+3.6);
 assert(Math.abs(water.u)>=711||Math.abs(water.d)>=water.width+1.4);
 assert(h>.15&&h<.61);
}
const container=new T.Group();
const instance=installBayinSteppe(T,container,{track,datum,groundY:ground.groundY,low:true});
assert(instance.stats.tufts<plants.length*.57);
assert(instance.stats.triangles<90000);
const cam=new T.PerspectiveCamera(),start=track.sample(85);
cam.position.set(start.x,start.y,start.z);
instance.update(1,cam);
assert(instance.group.children.filter(x=>x.visible).length>=2);
assert(instance.group.children.filter(x=>x.visible).length<instance.stats.tiles*.44);
cam.position.set(2000,30,2000);instance.update(3,cam);
assert(instance.group.children.every(x=>!x.visible));
instance.dispose();
assert.equal(container.children.length,0);

const material=new T.MeshStandardMaterial(),oldCache='existing-scan';
const frag=T.ShaderLib.standard.fragmentShader;
material.customProgramCacheKey=()=>oldCache;
material.onBeforeCompile=shader=>{
 shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
  '#include <color_fragment>\nvec3 wp=vec3(0.);vec3 terrainAxis=vec3(0.,1.,0.);float pasture=0.;');
};
const relief=new T.Texture(),ortho=new T.Texture(),drainage=new T.Texture();
applyBayinLandscape(T,material,{relief,ortho,drainage});
const shader={fragmentShader:frag,uniforms:{}};
material.onBeforeCompile(shader);
assert(material.customProgramCacheKey().startsWith(oldCache));
assert.equal(shader.uniforms.bayinMeasure.value,relief);
assert.equal(shader.uniforms.bayinCover.value,ortho);
assert.equal(shader.uniforms.bayinDrainage.value,drainage);
assert.match(shader.fragmentShader,/vec3 flow=texture2D\(bayinDrainage,bayinUV\)/);
assert.match(shader.fragmentShader,/bayinMeasureMix=vSurvey95\.x/);
assert.match(shader.fragmentShader,/bayinAgreement=smoothstep\([^;]+dot\(terrainAxis,bayinN\)/);
assert(shader.fragmentShader.indexOf('vec3 wp')<shader.fragmentShader.indexOf('vec2 bayinUV'));
assert(shader.fragmentShader.indexOf('bayinViewNormal')>shader.fragmentShader.indexOf('#include <normal_fragment_maps>'));
console.log(`Bayanbulak: 4 m measured terrain, ${positions.length} preserved road samples, ${instance.stats.tufts} grounded low-detail bunches.`);
