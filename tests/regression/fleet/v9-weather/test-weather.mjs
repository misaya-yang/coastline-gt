import { archiveURL } from '../../../support/archive-paths.mjs';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {applyWeather} from '../../../../src/weather/weather.mjs';
const source=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../../../',import.meta.url);
const [T,{createTrack},{createTerrain},{applyCoastalLight}]=await Promise.all(['vendor/three/build/three.module.js','src/world/track.mjs','src/world/terrain.mjs','assets/lighting/automotive-light.mjs'].map(p=>import(archiveURL(p,source))));
function near(a,b,k=1e-7){assert(Math.abs(a-b)<k,JSON.stringify([a,b]));}
const sample=[];
const ids=['ginestre','alpine','desert','city','forest','akina','bayin'];
for(const id of ids){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:id,quickArt:true}),terrain=createTerrain(T,scene,track,{quickArt:true,photographicSky:true});
 const camera=new T.PerspectiveCamera(58,1,.1,2400),q=track.sample(30);camera.position.set(q.x,q.y+3,q.z);
 const road=track.root.children.find(x=>x.name==='Worn basalt asphalt / crowned & lightly damp').material;
 const sky=terrain.sky, base=()=>({f:scene.fog.density,fc:scene.fog.color.getHex(),k:terrain.sun.intensity,kc:terrain.sun.color.getHex(),e:scene.environmentIntensity,env:scene.environment,background:scene.background,rg:road.roughness,c:road.color.getHex(),envRoad:road.envMapIntensity,nx:road.normalScale.x,sky:sky?.visible,fn:road.onBeforeCompile,cache:road.customProgramCacheKey});
 const a=base(),n=scene.children.length,fx=applyWeather(T,scene,terrain,track,{weather:'clear'});
 assert.equal(fx.weather,'clear');assert.equal(scene.children.length,n);assert.deepEqual(base(),a);
 const headlight=new T.SpotLight(0xffcabe,3.08);scene.add(headlight);const hColor=headlight.color.getHex();
 fx.setWeather('rain');let rn=fx.inspect();assert(rn.surfaceCount>=5);assert.equal(rn.particleCount,480);assert.equal(rn.extraObjects,3);assert(road.roughness<.5&&road.roughness<a.rg);assert(terrain.sun.intensity<a.k);assert(road.envMapIntensity>a.envRoad);if(a.env)assert.equal(scene.environment,a.env);else assert.equal(scene.environment?.name,'Weather / overcast diffuse reflection fallback');assert.equal(headlight.intensity,3.08);assert.equal(headlight.color.getHex(),hColor);
 const water=scene.getObjectByName('Weather / rainfall'),cloud=scene.getObjectByName('Weather / cloud ceiling');assert(water.isLineSegments&&cloud.isMesh);if(sky)assert.equal(sky.visible,false);
 const data=water.geometry.attributes.position.array;assert.equal(data.length,3*2*480);assert(data.every(Number.isFinite));const buf=data.slice();fx.update(camera,{y:q.y},1/60);
 const u=water.material.uniforms;near(u.wxEye.value.y,camera.position.y);near(u.wxFloor.value,q.y-.12);const t=u.wxClock.value;
 camera.position.x+=7;fx.update(camera,{y:q.y},.016);assert(u.wxClock.value>t&&u.wxEye.value.equals(camera.position));assert.deepEqual(buf,data);
 fx.update({position:new T.Vector3(NaN,NaN,NaN)},null,Infinity);assert(Number.isFinite(u.wxClock.value)&&Number.isFinite(u.wxEye.value.x));
 fx.setReducedEffects(true);assert(!water.visible);assert.equal(fx.inspect().particleCount,0);fx.setReducedEffects(false);assert(water.visible);
 let testShader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};road.onBeforeCompile(testShader,{});assert(testShader.fragmentShader.includes('float wxPool='));assert(testShader.fragmentShader.includes('outgoingLight=mix(outgoingLight')&&testShader.fragmentShader.includes('wxSkyFilm*(.86+.14*wxBreak)')&&testShader.fragmentShader.includes('wxGlance*(.04+.39*wxSurface)')&&testShader.fragmentShader.includes('gl_FragColor.a=1.-(.19+.65*wxSurface)'));assert(testShader.vertexShader.includes('wxRoad='));
 assert(testShader.vertexShader.includes('wxAcross=uv.x*2.1')&&testShader.fragmentShader.includes('wxGutter+.036*wxChannel'),
  'rain follows road-local drainage and wheel paths');
 if(id==='bayin'){const g=track.root.children.find(o=>o.name.includes('gravel fan')).material;assert(g.roughness>=.74&&g.roughness<=.77);assert(!g.customProgramCacheKey().includes('wetfilm'));}
 // Check exact, distinct tire spawn points using a known real-vehicle footprint;
 // particle positions must remain fixed in world space while their velocities age.
 const footprint={length:4.546,width:1.852,axles:[{z:1.22,halfTrack:.772},{z:-1.23,halfTrack:.790}]};fx.setFootprint(footprint);
 const spray=scene.getObjectByName('Weather / rear tyre water fans'),p0={x:q.x,y:q.y,z:q.z,yaw:0,speed:24,roadPitch:0,roadBank:0,surface:'asphalt'};
 for(let i=0;i<20;i++){p0.z=q.z+i*.40;fx.update(camera,p0,1/60);}
 assert(fx.inspect().tyreSpray&&spray.geometry.attributes.position.count===72);
 const sp=spray.geometry.attributes.position,nb=spray.geometry.attributes.wxBorn,points=Array.from({length:72},(_,i)=>[sp.getX(i)-p0.x,sp.getY(i)-p0.y,sp.getZ(i),nb.getX(i)]).filter(k=>k[3]>=0);
 assert(points.length>8);assert(points.some(k=>k[0]>.70)&&points.some(k=>k[0]<-.70));assert(points.every(k=>Math.abs(k[0])>.70&&Math.abs(k[0])<.90));assert(points.every(k=>k[2]<p0.z-1.23));
 const dynamic=shader=>shader?.fragmentShader.includes('float ring=');assert(dynamic(testShader)&&testShader.uniforms.wxWaterClock.value>0);fx.setReducedEffects(true);assert(!fx.inspect().tyreSpray);fx.setReducedEffects(false);
 const lateTime=p0.z;fx.update(camera,{...p0,z:q.z+300,speed:0},1/60);assert(!fx.inspect().tyreSpray,'teleport reset');
 const dayOrNight=cloud.material.uniforms.wxAir.value.getHexString();if(id==='akina')assert(cloud.material.uniforms.wxTop.value.getHex()<0x222333);
 const fogBefore=scene.fog.density;fx.setWeather('fog');assert(fx.inspect().fogDensity>fogBefore);assert.equal(fx.inspect().particleCount,0);assert.equal(scene.getObjectByName('Weather / rainfall'),undefined);assert.equal(road.roughness,a.rg);assert.equal(road.onBeforeCompile,a.fn);assert.equal(fx.inspect().extraObjects,2);
 const srcCount=scene.getObjectsByProperty('isLight',true).length;fx.update(camera,p0,1/60);const beams=scene.getObjectByName('Weather / twin low beams in fog');assert(fx.inspect().fogBeams&&beams.isMesh&&!beams.isLight);assert.equal(scene.getObjectsByProperty('isLight',true).length,srcCount);near(beams.position.z,p0.z);near(beams.material.uniforms.wxLamp.value.x,1.852*.363);assert(beams.geometry.attributes.position.array.every(Number.isFinite));const faces=beams.geometry.index.count/3;
 assert(faces>=16&&faces<=192,'two softly shaded lobes stay within the fog draw budget');
 assert(beams.material.transparent&&!beams.material.depthWrite&&beams.material.forceSinglePass,'soft illumination uses one transparent pass, not opaque cone faces');
 const uv=beams.geometry.getAttribute('uv'),hand=beams.geometry.getAttribute('wxHand');
 for(const side of [-1,1]){const pts=[];for(let i=0;i<uv.count;i++)if(hand.getX(i)===side)pts.push([uv.getX(i),uv.getY(i)]);
  // Feathered sides need signed transverse coverage and multiple samples along the axis.
  assert(new Set(pts.map(p=>p[0])).size>=4&&new Set(pts.map(p=>p[1])).size>=5);
  for(const h of [-1,0,1])assert(pts.some(v=>Math.abs(v[1]-h)<1e-5));
 }
 for(const src of [beams.material.fragmentShader]){assert(src.includes('abs(wxUV.y)')&&src.includes('smoothstep(.54,.995,h)')&&src.includes('crossFade*depth'),'optical alpha must vanish at outer rims and far cap, not just fade by distance');}
 const fogVal=scene.fog.density;
 if(id==='alpine'){fx.setWeather('snow');const flakes=scene.getObjectByName('Weather / snowfall');assert(flakes?.isPoints);assert.equal(flakes.geometry.attributes.position.count,410);assert(flakes.material.uniforms.wxRoofY.value.toArray().every(v=>v>-500));assert(flakes.geometry.attributes.position.array.every(Number.isFinite));}
 fx.setWeather('clear');assert.deepEqual(base(),a);fx.setWeather('rain');
 // Simulate actual delayed Ginestre HDR update that resets lights, fog and sky.
 // When clearing, keep *new* author's values, not stale placeholders/old maps.
 if(id==='ginestre'){
  const probe=new T.DataTexture(),plate=new T.Texture();applyCoastalLight(T,{},scene,terrain,{plate,probe});const hx=scene.background;const hdr=scene.getObjectByName('Photographic sky • original 2K exposure');fx.refresh();assert.equal(scene.environment,probe);assert.equal(hdr.visible,false);near(scene.environmentIntensity,.72*.72);near(terrain.sun.intensity,2.36*.44);near(scene.fog.density,.0046);assert.notEqual(scene.background,hx);
  road.normalScale.set(.64,.64);fx.refresh();near(road.normalScale.x,.64*.63);
  fx.dispose();assert.equal(hdr.visible,true);assert.equal(scene.environment,probe);near(scene.environmentIntensity,.72);near(terrain.sun.intensity,2.36);assert.equal(terrain.sun.color.getHex(),0xffe2be);near(scene.fog.density,.00055);assert.equal(scene.background,hx);near(road.normalScale.x,.64);near(road.roughness,a.rg);
 }else{fx.dispose();assert.deepEqual(base(),a);}
 fx.dispose();assert.equal(fx.weather,'clear');assert.equal(headlight.intensity,3.08);
 sample.push({id,originalFog:a.f,rainFog:rn.fogDensity,fogFog:fogVal,originalRoughness:a.rg,rainRoad:.43,rainAir:'#'+dayOrNight,regionRemainsNight:rn.night,registeredSurfaces:rn.surfaceCount,weatherObjectsRain:3,weatherObjectsFog:2,visibleSprayWhenMoving:true,fogMeshNoAddedLight:true,twinnedBeamTriangles:faces,softFeatheredSide:true,ringRippleInRoadShader:true,rainDrops:rn.particleCount,snowTest:id==='alpine',clearRestored:true});
}
// A live-switch isn't exposed in the game, but optional lights/air can chain our
// wet shader. Returning to clear must not keep a disposed ripple texture or key.
{
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'city',quickArt:true}),terrain=createTerrain(T,scene,track,{quickArt:true,photographicSky:false});
 const m=track.root.children.find(o=>o.name==='Worn basalt asphalt / crowned & lightly damp').material;
 const {installHeightAtmosphere}=await import(archiveURL('src/render/height-atmosphere.mjs',source));
 const fx=applyWeather(T,scene,terrain,track,{weather:'rain'}),air=installHeightAtmosphere(T,scene,terrain,track,{weather:'rain'});
 const prev=m.onBeforeCompile,prevKey=m.customProgramCacheKey;m.onBeforeCompile=function(s,r){prev.call(this,s,r);s.fragmentShader+='\n// night wrapper retained';};m.customProgramCacheKey=function(){return prevKey.call(this)+'|night';};air.refresh();
 const compile=()=>{const s={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};m.onBeforeCompile(s,{});return s;};
 assert(compile().fragmentShader.includes('wxPool='));fx.setWeather('clear');air.setWeather('clear');const dry=compile();
 assert(dry.fragmentShader.includes('coastAirBlend')&&dry.fragmentShader.includes('// night wrapper retained'));
 assert(!dry.fragmentShader.includes('wxPool=')&&!dry.uniforms.wxFilmicNoise&&!m.customProgramCacheKey().includes('wetfilm-')&&!dry.fragmentShader.includes('wxSurface'));
 fx.setWeather('rain');air.setWeather('rain');const wet=compile();assert.equal(wet.fragmentShader.split('float wxPool=').length-1,1,'re-entering rain applies one film');
 air.dispose();fx.dispose();
}
const out={threeRevision:T.REVISION,renderer:'actual Three.js scenes and material hooks in Node; no GPU timing claim',circuits:sample};if(process.argv[3])await writeFile(process.argv[3],JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
