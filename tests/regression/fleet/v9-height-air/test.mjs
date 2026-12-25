import { archiveURL } from '../../../support/archive-paths.mjs';
import assert from 'node:assert/strict';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {writeFileSync} from 'node:fs';
// Resolve from this test, not from a developer-specific sibling. An optional
// path selects a packaged tree; results are read-only unless requested explicitly.
const base=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../../../',import.meta.url);
const {heightAirOptics:sample,installHeightAtmosphere}=await import(archiveURL('src/render/height-atmosphere.mjs',base));
const [T,{createTrack},{createTerrain},{applyWeather},{applyCoastalLight}]=await Promise.all(['vendor/three/build/three.module.js','src/world/track.mjs','src/world/terrain.mjs','src/weather/weather.mjs','assets/lighting/automotive-light.mjs'].map(f=>import(archiveURL(f,base))));
const air={baseY:20,scale:72,upper:.18,density:.0022,gap:4};
assert(sample(air,20,20,1)===0);assert(sample(air,20,20,300)>.45);assert(sample(air,210,210,300)<.18);assert(Math.abs(sample(air,50,190,350)-sample(air,190,50,350))<1e-9);assert(Math.abs(sample(air,20,20.0001,300)-sample(air,20,20,300))<.00001);
for(let b=0;b<4;b++)for(let i=0;i<120;i++){const x=i-b*11,y=123-b*18,len=95+i*11,dx=(y-x)/1500;let corrected=0;for(let k=0;k<1500;k++)corrected+=Math.exp(-((x+(k+.5)*dx)-air.baseY)/air.scale)/1500;const num=1-Math.exp(-air.density*(len-air.gap)*(air.upper+(1-air.upper)*corrected));assert(Math.abs(num-sample(air,x,y,len))<5e-7);}
const out={physics:'untouched',extraDrawing:0,opticsAt300m:{low:sample(air,20,20,300),aboveLayer:sample(air,210,210,300),rayFromAbove:sample(air,210,20,300)},runs:[]};
function source(s){return {vertexShader:s.vertexShader,fragmentShader:s.fragmentShader,uniforms:{}};}
for(const [id,wx] of [['bayin','clear'],['akina','clear'],['city','rain'],['ginestre','rain'],['forest','fog'],['alpine','snow'],['desert','clear']]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:id,quickArt:true}),terrain=createTerrain(T,scene,track,{quickArt:true,photographicSky:true});applyCoastalLight(T,{},scene,terrain,null);const weather=applyWeather(T,scene,terrain,track,{weather:wx});
 const fog=scene.fog,density=fog.density,col=fog.color.clone();
 const obj=track.root.children.find(x=>x.name==='Worn basalt asphalt / crowned & lightly damp'),m=obj.material,oldFn=m.onBeforeCompile,oldKey=m.customProgramCacheKey;
 const a=installHeightAtmosphere(T,scene,terrain,track,{weather:wx}),air=a.inspect();assert.equal(air.drawsAdded,0);assert.equal(fog,scene.fog);assert.equal(fog.density,density);assert(fog.color.equals(col));console.log(id,air.count,air.watchCount);assert(air.count>5);assert(air.watchCount>air.count);
 const shader=source(T.ShaderLib.physical);m.onBeforeCompile(shader,{});assert(shader.vertexShader.includes('coastRay=mvPosition.xyz*mat3(viewMatrix)'));assert(shader.fragmentShader.includes('float mean='));assert(shader.uniforms.coastAirSky);if(wx==='rain')assert(shader.fragmentShader.includes('wxPool=')&&shader.fragmentShader.includes('float ring='));
 // Asset attached or inserted into a nested group after setup is covered automatically.
 const late=new T.Group();terrain.group.add(late);const data=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());late.add(data);assert(data.material.customProgramCacheKey().includes('coast-height-air'));
 const saved=data.material.onBeforeCompile;const staleKey=data.material.customProgramCacheKey;
 let calls=0;const replacement=sh=>{calls++;sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>','// late grass/stone triplanar\n#include <map_fragment>');};
 data.material.onBeforeCompile=replacement;data.material.customProgramCacheKey=()=> 'terrain-late-triplanar';
 a.refresh();assert.notEqual(data.material.onBeforeCompile,replacement);const newer=source(T.ShaderLib.physical);data.material.onBeforeCompile(newer,{});assert(calls===1&&newer.fragmentShader.includes('// late grass/stone')&&newer.fragmentShader.includes('coastAirBlend'));assert(data.material.customProgramCacheKey().startsWith('terrain-late-triplanar'));
 const oldHook=data.material.onBeforeCompile,oldVersion=data.material.version;a.refresh();assert(data.material.onBeforeCompile===oldHook&&data.material.version===oldVersion);
 if(id==='ginestre'){const sea=terrain.sea.material,sh=source(sea);sea.onBeforeCompile(sh,{});assert(sh.fragmentShader.includes('coastAirBlend(gl_FragColor.rgb,wp-cameraPosition'));assert(!sh.fragmentShader.includes('float wxHaze=')&&!sh.fragmentShader.includes('float air=clamp(1.-exp(-.00064'));}
 if(id==='akina')assert(air.sunWeight<.05);if(id==='city')assert(air.sunWeight<.05);
 const n=scene.children.length;a.dispose();assert(!a.inspect().active&&a.inspect().count===0&&n===scene.children.length);assert.equal(m.onBeforeCompile,oldFn);assert.equal(m.customProgramCacheKey,oldKey);assert(data.material.onBeforeCompile===replacement);assert.equal(data.material.customProgramCacheKey(),'terrain-late-triplanar');weather.dispose();
 out.runs.push({...air,lateMesh:true,lateMaterialRehooked:true,clearRestoresAuthored:true,existingWetFilmPreserved:wx==='rain'?true:null,existingSeaDoubleFogRemoved:id==='ginestre'?true:null});
}
if(process.argv[3])writeFileSync(resolve(process.argv[3]),JSON.stringify(out,null,2)+'\n');console.log('PASS',out.runs.map(r=>r.region),out.opticsAt300m)
