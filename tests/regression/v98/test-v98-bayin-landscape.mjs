import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {bayinRiverFrame} from '../../../assets/track/routes.mjs';
import {decodeSurvey95} from '../../../assets/terrain/survey-relief.mjs';
import {applyBayinLandscape,bayinExtent,decodeBayinField,basinHorizon,fairBayinSaddles,settleBayinPass} from '../../../assets/terrain/bayin-landscape.mjs';
import {bayinSteppePlan,bayinTerraceShrubPlan,installBayinSteppe} from '../../../assets/terrain/bayin-steppe.mjs';

const fixture = filename=>{
 const payload=gunzipSync(readFileSync(new URL(`../../../assets/terrain/${filename}`,import.meta.url)));
 return payload.buffer.slice(payload.byteOffset,payload.byteOffset+payload.byteLength);
};
const field=fixture('bayin/tianshan-field.bin.gz');
const count=new DataView(field).getUint16(4,true);
assert.equal(2*bayinExtent/(count-1),4);
assert.throws(()=>decodeBayinField(field.slice(0,-1)),/Incomplete/);
const gullies=fixture('bayin/tributaries.bin.gz');
const uplands=decodeBayinField(field,null,gullies);
assert.throws(()=>decodeBayinField(field,null,gullies.slice(0,-1)),/tributary/);
const corrupt=gullies.slice(0);
new Uint8Array(corrupt)[0]=0;
assert.throws(()=>decodeBayinField(field,null,corrupt),/tributary/);
const uncut=decodeBayinField(field);
let grooves=0,ribs=0;
for(let z=-1540;z<1470;z+=17)for(let x=-1540;x<1470;x+=17){
 const before=uncut(x,z).y,delta=uplands(x,z).y-before;
 if(before<27)assert.equal(delta,0,'The floodplain keeps its measured grade');
 if(delta < -3)grooves++;
 if(delta > 3)ribs++;
}
assert(grooves>300&&ribs>300,'Secondary drainage cuts and divides exist across the upper survey');
{
 // The compressed survey used to produce extensive folds steeper than 55°
 // on these grazing slopes. Keep the major divides as well as open fans.
 const grades=[];
 let highest=0;
 for(let z=-1490;z<-615;z+=8)for(let x=-1430;x<-540;x+=8){
  const y=uplands(x,z).y;
  if(y<67)continue;
  highest=Math.max(highest,y);
  grades.push(Math.hypot(uplands(x+8,z).y-uplands(x-8,z).y,
                        uplands(x,z+8).y-uplands(x,z-8).y)/16);
 }
 grades.sort((a,b)=>a-b);
 const p90=grades[Math.floor(.9*grades.length)];
 assert(grades.length>9000&&highest>220&&p90>.45&&p90<.91,
  'Preserve the upper ridge and descending spurs without near-vertical folds');
}
{
 const axis=Array.from({length:490},(_,i)=>-1230+i*5),n=axis.length;
 const mesh=new Float32Array(3*n*n),bed=new Float32Array(n*n).fill(87);
 const distance=new Float32Array(n*n).fill(62);
 const at=(x,z)=>axis.indexOf(x)+n*axis.indexOf(z);
 const spur=at(205,-985),shoulder=at(200,-975),marsh=at(560,385);
 bed[spur]=bed[shoulder]=121;
 bed[marsh]=24;
 distance[shoulder]=23;
 for(let i=0;i<bed.length;i++)mesh[3*i+1]=bed[i];
 settleBayinPass(axis,bed,mesh,distance);
 assert(bed[spur]>87&&bed[spur]<104,'The shoulder receives material from the overlapping scarp');
 assert.equal(bed[shoulder],121,'The road protection margin is outside the settlement pass');
 assert.equal(bed[marsh],24,'The eastern floodplain keeps its original water datum');
 assert(bed.every((y,k)=>y===mesh[3*k+1]),'The material, footing and horizon samplers share the new grade');
}
{
 const axis=Array.from({length:260},(_,i)=>-960+5*i);
 const n=axis.length,mesh=new Float32Array(3*n*n),ground=new Float32Array(n*n).fill(84);
 const clearance=new Float32Array(n*n).fill(90);
 const k=(x,z)=>axis.indexOf(x)+axis.indexOf(z)*n;
 const noses=[k(265,-865),k(-235,-880)],shoulder=k(270,-870),open=k(75,-850);
 for(const i of [...noses,shoulder,open])ground[i]=96;
 for(let i=0;i<ground.length;i++)mesh[3*i+1]=ground[i];
 clearance[shoulder]=23;
 fairBayinSaddles(axis,ground,mesh,clearance);
 assert(noses.every(i=>ground[i]<92&&ground[i]>84),'The two superposed crest spikes are cut back');
 assert.equal(ground[shoulder],96,'The protected verge cannot move');
 assert.equal(ground[open],96,'The same relief outside the two saddles is preserved');
 assert(ground.every((h,i)=>mesh[i*3+1]===h),'Ground queries and all visible vertices retain identical heights');
}
for(const low of [false,true]){
 const line=[-240,-42,-5,0,6,19,25,155,294],p=[];
 for(const z of line)for(const x of line)p.push(x,0,z);
 const field=new T.Float32BufferAttribute(p,3),sun=new T.Vector3(1,.5,0);
 const below=3*line.length+3;
 assert.equal(basinHorizon(field,sun,low)[2*below],255);
 field.setY(below+2,28);
 field.setY(below+3,28);
 const light=basinHorizon(field,sun,low);
 assert(light[2*below]<96&&light[2*below+1]<242,'A raised rendered ridge blocks direct light and part of the sky');
}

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
