import {softenSunBoundary} from './sun-shadow.mjs';

/** Distance-and-altitude aerial perspective. Actual optical depth is integrated along each
 * view ray through a near-ground exponential aerosol layer and a thin upper-air background.
 * The region's photographic horizon and sun, not a new sky bill/texture, colour the haze.
 * No new lights, targets, draws or CPU frame hook. High quality samples the existing
 * static sunlight tile along short clear-air sightlines. */
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const shaderKey='|coast-height-air-v8';
const shaderSources=new Map();
const sourceId=fn=>{const src=String(fn);if(!shaderSources.has(src))shaderSources.set(src,shaderSources.size+1);return shaderSources.get(src);};
const PROFILE={
 // ground extinction / scale height metres / upper-air fraction / forward Mie lobe weight
 clear:[.00162,85,.18,.38], rain:[.0055,42,.16,.025],
 fog:[.0125,33,.19,.045], snow:[.0076,50,.19,.015]
};
// RGB chromaticities (Y=1) of the actual bundled *scene-linear RGBE HDRs*. Computed
// offline once, not a copy of the sky: robust median-bright band 3–18° above the
// horizon, excluding clipped sun/ground; from local CC0 capture, see QA sampler.
// Where mountain silhouettes are photographed we still retain the sky author's low tint.
const HDR_TINT={yunling:[.8468,1.0060,1.3919],ginestre:[.9073,1.0154,1.1208],alpine:[1.0019,.9923,1.0702],bayin:[.8468,1.0060,1.3919],city:[.7646,1.0513,1.1853],desert:[.8255,1.0280,1.2360],forest:[1.1147,1.0139,.5247],akina:[.7574,1.0970,.7535]};
// Layer depth and optical distances follow the actual route: sea-level salt
// aerosol and port smog stay low; the arid alluvial / steppe stages have a
// thin, warm mineral layer and cool upper haze; alpine ridges carry less air.
// Values set a *physical* scale height and upper-air floor, not a screen tint.
const MICRO={yunling:[72,.14,.8,.44,-.026],ginestre:[72,.16,1.04,.32,-.012],bayin:[52,.286,.97,.50,-.045],alpine:[73,.115,.70,.415,-.030],
 desert:[70,.19,1.47,.48,.032],city:[41,.17,1.37,.32,.030],forest:[54,.12,1.16,.39,-.017],akina:[39,.11,1.03,.025,-.090]};
// Measured sky visibility proxy from the actual packed CC0 PMREMs, not a map
// saturation preset. Fraction of inner zenith-face texels >30% of P85 linear Y
// (qa/survey-probe.py). Forest has dense overhead foliage, unlike open alpine/desert.
// In-scattering is weaker below such a canopy even when optical depth is the same.
// V96 used a single max(0.00162*micro, scene.fog.density) for these
// landscapes. It discarded each cartographer's clear visibility entirely.
// Convert the authored Three Exp2 coefficient to our exponential layer by
// matching transmission at a terrain landmark at distance 1/k: in both
// models that is T=1/e at the reference altitude. Rain/fog still own their
// respective driving visibility; do not tune away meteorological fog.
const MATCH_CLEAR_VISIBILITY=new Set(['alpine','desert','forest','ginestre','bayin','yunling']);
// Regional clear-air art direction. The shallow moisture / dust pocket
// and the air above it share the *same* extinction budget at road level.
// [depth of the well-mixed layer in m, share of the local aerosol].
const MIXED={
 yunling:[1050,.53],alpine:[1150,.64],bayin:[1020,.56],desert:[740,.51],ginestre:[620,.44],
 forest:[510,.42],city:[480,.47],akina:[680,.46]
};
const SKY_OPEN={ginestre:1,alpine:.973,desert:1,city:.646,bayin:.647,forest:.422,akina:.971};
export function heightAirOptics({baseY=0,scale=62,upper=.18,density=.002,gap=3}={},y0,y1,length){
 const a=clamp((y0-baseY)/scale,-1.35,12),b=clamp((y1-baseY)/scale,-1.35,12),dh=Math.abs(b-a);
 const mean=Math.exp(-Math.min(a,b))*(dh<.003?1-.5*dh+dh*dh/6:-Math.expm1(-dh)/dh);
 const tau=density*Math.max(0,length-gap)*(upper+(1-upper)*mean);return -Math.expm1(-Math.max(0,tau));
}
const atmosphereSource=`
uniform vec4 coastAirLayer;  // datum Y, inverse scale height, upper density ratio, clear metres
uniform vec3 coastAirSky;    // linear radiance, pre-exposed to the visible horizon
uniform vec3 coastAirLight;
uniform vec3 coastAirSunDir;
uniform float coastAirSunK;
uniform float coastAirShelter;
uniform float coastAirRho;
uniform float coastAirBeam;
uniform vec2 coastMixedAir;
#ifdef PASSING_FRONT
 uniform vec4 coastFront; // overcast, regional mist, wind drift x/z
 float frontCell(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec4 h=fract(dot(i,vec2(.1031,.0973))+vec4(0.,.1031,.0973,.2004));
  h*=h+33.33;
  vec2 rows=mix(fract(h.xz*h.xz),fract(h.yw*h.yw),f.x);
  return mix(rows.x,rows.y,f.y);
 }
#endif
float opticalMean(float a,float b){
 float dh=abs(b-a);
 return exp(-min(a,b))*(dh<.003?1.-.5*dh+dh*dh*.166667:(1.-exp(-dh))/max(dh,.00001));
}
vec3 coastAirBlend(vec3 surface,vec3 ray,float rho){
 float range=max(length(ray),.001);
 float cy=clamp((cameraPosition.y-coastAirLayer.x)*coastAirLayer.y,-1.35,12.);
 float py=clamp((cameraPosition.y+ray.y-coastAirLayer.x)*coastAirLayer.y,-1.35,12.);
 // Exact exponential integral between endpoints, with a nonsingular horizontal-ray limit.
 float mean=opticalMean(cy,py);
 float freeAir=0.;
 if(coastMixedAir.y>0.){
  float level=(cameraPosition.y-coastAirLayer.x)*coastMixedAir.x;
  float layer=opticalMean(clamp(level,-.6,12.),clamp(level+ray.y*coastMixedAir.x,-.6,12.));
  mean=mix(mean,layer,coastMixedAir.y);
  freeAir=layer*coastMixedAir.y*(1.-coastAirLayer.z);
 }
 float tau=max(range-coastAirLayer.w,0.)*rho*mix(mean,1.,coastAirLayer.z);
 #ifdef PASSING_FRONT
  // Integrate drifting banks rather than a grey layer at one fixed
  // distance. Two positions along a long ray sample the same world cell
  // field from every camera, independent of the forecast clock's driver.
  if(coastFront.x>.02&&range>22.){
   vec2 origin=cameraPosition.xz-coastFront.zw;
   float wide=frontCell((origin+ray.xz*.32)*.0044);
   float shelf=frontCell((origin+ray.xz*.76)*.0081+vec2(3.2,7.8));
   float cell=smoothstep(.18,.82,.56*wide+.44*shelf);
   tau*=1.+(.35*coastFront.x+.34*coastFront.y)*(cell-.5)*smoothstep(22.,103.,range);
  }
 #endif
 float f=1.-exp(-clamp(tau,0.,12.));
 float mu=max(0.,dot(ray/range,coastAirSunDir));float m2=mu*mu;
 float solar=m2*m2*(.48+.52*m2*m2)*coastAirSunK;
 vec3 air=mix(coastAirSky,coastAirLight,solar);
 // A finite stand or street canyon shades the near scattering volume; the sky
 // remains the far boundary condition. A view above the canopy is unshaded.
 float inStand=(1.-smoothstep(10.,110.,max(0.,ray.y)))*(1.-smoothstep(65.,330.,range));
 // A sky ray over a distant ridge crosses the same cloud deck. At
 // optical saturation the boundary must match the cloud, even uphill.
 air*=1.-coastAirShelter*inStand;
 if(coastAirBeam>0.){
  // Keep the existing reference visibility but split its optical depth.
  // Upper air is a mixture of aerosol and molecules. The molecular
  // share follows inverse wavelength to the fourth power at mean Y=1.
  float molecular=(.46*coastAirLayer.z+.32*freeAir)/mix(mean,1.,coastAirLayer.z);
  vec3 extinction=mix(vec3(1.),vec3(.51,1.013,2.316),molecular);
  vec3 fraction=1.-exp(-min(tau,12.)*extinction);
  float cosine=clamp(dot(ray/range,coastAirSunDir),-1.,1.);
  // Broad aerosol phase (g=.52) with a finite forward lobe.
  // A sky opening brightens the air in front of a distant slope. The
  // same segment below a tree canopy or in a rock shadow stays cooler.
  float base=1.2704-1.04*cosine;
  float haze=.48*inversesqrt(base)/base;
  float phase=mix(min(2.25,haze),.75*(1.+cosine*cosine),molecular);
  float direct=1.;
  #ifdef STATIC_SITE_LIGHT
   if(range>24.&&tau<2.)direct=columnSun(ray,range);
  #endif
  float single=1.-smoothstep(.12,2.,tau);
  // A ridge removes direct, warm in-scatter; the sky still lights the
  // column. Approach the measured dome colour as optical depth saturates.
  float lit=direct*coastAirBeam;
  vec3 beam=air*mix(1.,phase,coastAirBeam);
  vec3 vault=coastAirSky*vec3(.70,.95,1.22);
  vec3 scatter=mix(air,mix(vault*(1.-.47*coastAirBeam),beam,direct),single);
  scatter=mix(scatter,vault,molecular*single*(1.-.75*lit)*.58);
  #ifdef PASSING_FRONT
   // Join the solar scattering and overcast endpoints continuously.
   return mix(mix(surface,scatter,fraction),mix(surface,air,f),coastFront.x);
  #else
   return mix(surface,scatter,fraction);
  #endif
 }
 // In HDR this mix precedes the resolve. On the direct path both inputs
 // are display linear. Neither path mixes gamma-encoded values.
 return mix(surface,air,f);
}`;
export function installHeightAtmosphere(T,scene,terrain,track,{weather='clear'}={}){
 const air=terrain?.air,pars=air?air.code(atmosphereSource):atmosphereSource;
 const id=track?.circuitId||terrain?.climate||'ginestre',day=id==='akina'&&track?.day,night=id==='akina'&&!day;
 let mode=PROFILE[weather]?weather:'clear',dead=false,materials=new Map(),nodes=new Set(),pending=0;
 const activeSky=()=>scene.getObjectByName?.('Weather / cloud ceiling')?.material?.uniforms??null;
 let base=0;const levels=[];
 if(track?.sample&&track?.length)for(let i=0;i<48;i++){const a=track.sample(track.length*i/48);if(Number.isFinite(a?.y))levels.push(a.y);}
 if(levels.length){levels.sort((a,b)=>a-b);base=levels[Math.floor(levels.length*.32)];}
 const U={coastAirLayer:{value:new T.Vector4()},coastAirSky:{value:new T.Color()},coastAirLight:{value:new T.Color()},coastAirSunDir:{value:new T.Vector3(-.8,.13,-.58).normalize()},coastAirSunK:{value:0},coastAirShelter:{value:0},coastWxIBL:{value:new T.Vector4()},coastWxSky:{value:new T.Color()},coastAirRho:{value:.00162}};
 // Keep an independent snapshot and no mutation of the renderer fog's distance or sky.
 // Terrain's authored tint + HDR sample are stable even before asynchronous probe load.
 if(air)Object.assign(U,air.uniforms);
 const dynamic=weather==='dynamic';
 if(dynamic)U.coastFront={value:new T.Vector4()};
 U.coastAirBeam={value:0};
 U.coastMixedAir={value:new T.Vector2()};
 const colorA=new T.Color(),lamp=new T.Color(),dir=new T.Vector3();
 function lighting(){
  const p=PROFILE[mode],sky=terrain?.sky?.material?.uniforms,cloud=mode==='clear'?null:activeSky();
  const authored=cloud?.wxAir?.value??sky?.low?.value??scene.fog?.color??(scene.background?.isColor?scene.background:null);
  const keyDir=sky?.sdir?.value,key=terrain?.sun,light=key?.color;
  if(key?.position&&key?.target)dir.subVectors(key.position,key.target.position);else dir.set(-.8,.13,-.58);
  if(keyDir?.isVector3)U.coastAirSunDir.value.copy(keyDir).normalize();else if(dir.lengthSq()>1e-6)U.coastAirSunDir.value.copy(dir).normalize();
  const h=U.coastAirSky.value;if(authored?.isColor)h.copy(authored);else h.setHex(night?0x3b4963:0xb6c4ca);
  if(mode==='clear'){
   const src=day?[.88,1.015,1.15]:HDR_TINT[id]||HDR_TINT.ginestre,k=sky?.layerHaze?0:night?.085:id==='forest'?.10:.31;
   h.r*=1+k*(src[0]-1);h.g*=1+k*(src[1]-1);h.b*=1+k*(src[2]-1);
   // Regional sky shader is tone mapped; match its visible horizon instead of
   // forcing all hills to a generic grey. Coastal capture is a display-referred plate.
   if(!night&&id!=='ginestre')h.multiplyScalar(1.06);
   if(night)h.lerp(colorA.setHex(0x354e77),.33);
  }else if(!cloud){h.lerp(colorA.setHex(night?0x354c6a:mode==='snow'?0xafc1cc:0xa9b5be),.13);} // cloud horizon and distant scenery share ONE boundary colour
  if(light?.isColor)lamp.copy(light);else lamp.setHex(0xffd5a7);
  const lightY=lamp.r*.2126+lamp.g*.7152+lamp.b*.0722,airY=h.r*.2126+h.g*.7152+h.b*.0722;
  const target=U.coastAirLight.value.copy(lamp).multiplyScalar(airY/Math.max(.02,lightY)*(night?1.08:1.16));if(cloud)target.copy(h);
  if(!night&&mode==='clear')target.lerp(colorA.setRGB(airY*1.58,airY*.97,airY*.58),.45);
  const micro=day?[78,.24,1,.36,-.018]:MICRO[id]||MICRO.ginestre,clear=mode==='clear';
  // The fraction of radiance supplied by the beam falls as the sun
  // approaches the horizon. Storm, night and the bespoke Fruita profile
  // retain their own single-scattering model.
  U.coastAirBeam.value=clear&&!night&&!air?.code ?
   clamp(.74*Math.sqrt(Math.max(0,U.coastAirSunDir.value.y)),.19,.68):0;
  const mixed=MIXED[id];
  U.coastMixedAir.value.set(mixed?1/mixed[0]:0,mixed&&U.coastAirBeam.value>0?mixed[1]:0);
  if(clear){ // chromatic adaptation of captured illumination at the horizon
   const w=micro[4];h.r*=1+w;h.g*=1+.11*w;h.b*=1-w*.94;}
  if(clear&&sky?.seaHaze){
   sky.seaHaze.value.copy(h);
   sky.solarHaze.value.copy(target);
  }
  U.coastAirSunK.value=clear?micro[3]:(night?.025:p[3]);
  if(clear&&sky?.layerHaze){
   sky.layerHaze.value.copy(h);
   sky.solarHaze.value.copy(target);
   sky.forwardHaze.value=U.coastAirSunK.value;
  }
  const sc=clear?micro[0]:p[1]*(id==='city'?.66:id==='ginestre'?.78:1)*(night?1.09:1);
  // The sea-level marine layer originates at the rendered water plane, not
  // the 32nd percentile of a road that climbs the coastal bluff.
  const seaLevel=id==='ginestre'&&clear&&Number.isFinite(terrain?.sea?.position?.y)?terrain.sea.position.y:base;
  U.coastAirLayer.value.set(seaLevel,1/sc,clear?micro[1]:p[2],clear?6:2.2);
  U.coastAirShelter.value=(1-(day?.46:SKY_OPEN[id]??1))*(clear?.33:mode==='rain'?.81:.95);
  // Retain the real environmental texture, orientation and shadows. Its direct
  // sun highlights, however, cannot coexist with an unbroken, darker cloud deck.
  // No resample or texture swap, and no second IBL for clearcoat/anisotropy.
  const skyWX=cloud?.wxVapour?.value??h;
  U.coastWxSky.value.copy(h).lerp(skyWX,.25);
  const wxY=.2126*U.coastWxSky.value.r+.7152*U.coastWxSky.value.g+.0722*U.coastWxSky.value.b;
  U.coastWxIBL.value.set(!clear&&!!cloud?1:0,Math.max(.08,wxY)*(mode==='fog'?2.0:2.4),mode==='fog'?.30:.52,0);
  const adjust=clear?micro[2]:1;
  // Existing weather chooses strength per route. Use exactly one atmospheric integral.
  const authoredDensity=scene.fog?.isFogExp2?scene.fog.density:0;
  U.coastAirRho.value=clear?((day||MATCH_CLEAR_VISIBILITY.has(id)||id==='city'&&terrain?.sky?.userData.photographicSky)&&authoredDensity>0?authoredDensity:Math.max(p[0]*adjust,authoredDensity)):Math.max(p[0]*(night?.83:1),authoredDensity);
  air?.tune(U);
 }
 // Dynamic weather blends the same uniform objects used by every road,
 // foliage and land shader. Cache the fully loaded, dry column once.
 function changingAir(){
  const sky=U.coastAirSky.value.clone(),light=U.coastAirLight.value.clone(),layer=U.coastAirLayer.value.clone();
  const beam=U.coastAirBeam.value,sun=U.coastAirSunK.value,density=U.coastAirRho.value;
  const mixed=U.coastMixedAir.value.y;
  return (overcast,horizon,extinction,scale,mist,wind,clock)=>{
   U.coastFront.value.set(overcast,mist,wind[0]*clock,wind[1]*clock);
   U.coastAirSky.value.copy(sky).lerp(horizon,overcast);
   U.coastAirLight.value.copy(light).lerp(horizon,overcast);
   U.coastAirSunK.value=sun*(1-.89*overcast);
   U.coastAirBeam.value=beam*(1-overcast);
   // Aerosol in the warm mixed layer precipitates out. Retain a
   // shallower rain and ground-fog layer over high alpine switchbacks.
   U.coastMixedAir.value.y=mixed*(1-.54*overcast);
   U.coastAirLayer.value.y=layer.y+(1/scale-layer.y)*overcast;
   U.coastAirLayer.value.z=layer.z+(.30-layer.z)*overcast;
   U.coastAirRho.value=density+extinction;
  };
 }
 function patchShader(s,sea){
  if(dynamic)s.defines={...s.defines,PASSING_FRONT:1};
  const f=s.fragmentShader,v=s.vertexShader;
  if(f.includes('vec3 coastAirBlend('))return; // another material wrapper already chained ours
  if(sea){
   if(!f.includes('gl_FragColor=vec4(sea')||!f.includes('#include <colorspace_fragment>')||!f.includes('varying vec3 wp'))return;
   // Original Ligurian sea includes both its own distance fog and the rain patch.
   // Replace them, do not layer two fog equations over this already hazy water.
   s.fragmentShader=pars+'\n'+f.replace(/float air=clamp\(1\.-exp\(-\.00064[^\n]+/, '').replace(/float air=1\.-exp\(-pow\(\.00052[^\n]+\s+sea=mix\(sea,skyHorizon,air\*\.91\);/,'').replace(/float wxDepth=abs\(\(viewMatrix[^\n}]+;/,'').replace('#include <colorspace_fragment>','gl_FragColor.rgb=coastAirBlend(gl_FragColor.rgb,wp-cameraPosition,coastAirRho);\n#include <colorspace_fragment>\n');Object.assign(s.uniforms,U);return;
  }
  if(!v.includes('#include <fog_vertex>')||!v.includes('#include <fog_pars_vertex>')||!f.includes('#include <fog_fragment>')||!f.includes('#include <fog_pars_fragment>')||!f.includes('#include <colorspace_fragment>'))return;
  Object.assign(s.uniforms,U);
  s.vertexShader=v.replace('#include <fog_pars_vertex>','#include <fog_pars_vertex>\n#ifdef USE_FOG\nvarying vec3 coastRay;\n#endif')
   .replace('#include <fog_vertex>','#include <fog_vertex>\n#ifdef USE_FOG\n// Inverse view rotation; includes instancing, skinning, morphs, batching.\ncoastRay=mvPosition.xyz*mat3(viewMatrix);\n#endif');
  let body=f;
  if(f.includes('#include <envmap_physical_pars_fragment>')){
   const chunk=T.ShaderChunk.envmap_physical_pars_fragment,anchor='vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );';
   if(chunk.includes(anchor))body=body.replace('#include <envmap_physical_pars_fragment>','uniform vec4 coastWxIBL;\nuniform vec3 coastWxSky;\n'+chunk.replace(anchor,anchor+`
   if(coastWxIBL.x>.5){
    float lum=dot(envMapColor.rgb,vec3(.2126,.7152,.0722)),k=coastWxIBL.y;
    float excess=max(0.,lum-k),upper=smoothstep(-.07,.27,reflectVec.y);
    // Soft shoulder, continuous slope at k; upper solar peaks roll into an
    // overcast value. Dark reflected branches and lower ground remain intact.
    float capped=(lum-excess)+excess/(1.+excess/(k*1.30));
    vec3 newLight=envMapColor.rgb*(capped/max(lum,.0001));
    float gray=coastWxIBL.z*upper*smoothstep(k*.72,k*2.6,lum);
    newLight=mix(newLight,coastWxSky*(capped/max(.0001,dot(coastWxSky,vec3(.2126,.7152,.0722)))),gray);
    envMapColor.rgb=mix(envMapColor.rgb,newLight,upper);
   }`));
  }
  s.fragmentShader=body.replace('#include <fog_pars_fragment>','#include <fog_pars_fragment>\n#ifdef USE_FOG\nvarying vec3 coastRay;\n'+pars+'\n#endif')
   .replace('#include <fog_fragment>','// custom aerial perspective already applied in linear output space')
   .replace('#include <colorspace_fragment>','#ifdef USE_FOG\ngl_FragColor.rgb=coastAirBlend(gl_FragColor.rgb,coastRay,coastAirRho);\n#endif\n#include <colorspace_fragment>');
 }
 function patch(m,sea=false){
  if(!m||(!sea&&(m.fog!==true||m.isShaderMaterial||m.isMeshDepthMaterial||m.isMeshDistanceMaterial||m.isShadowMaterial)))return;
  const last=materials.get(m);
  if(last&&m.onBeforeCompile===last.seenFn&&m.customProgramCacheKey===last.seenKey)return;
  if(!last)m.addEventListener('dispose',forget);
  // Wet paint, the moving probe and the static survey wrap our hook in
  // turn. A refresh after a reparent must not wrap that chain again, or
  // grow the cache key and force a fresh program for every car change.
  if(m.customProgramCacheKey!==last?.key&&m.customProgramCacheKey().includes(shaderKey)){
   materials.set(m,{...last,seenFn:m.onBeforeCompile,seenKey:m.customProgramCacheKey});
   return;
  }
  const oldFn=last&&m.onBeforeCompile===last.fn?last.oldFn:m.onBeforeCompile,oldKey=last&&m.customProgramCacheKey===last.key?last.oldKey:m.customProgramCacheKey;
  const idKey=sourceId(oldFn);
  const fn=function(s,r){
   oldFn.call(this,s,r);patchShader(s,sea);
   // Keep the clearcoat insertion point for the rain-on-paint wrapper.
   // The high path also covers those materials at survey attachment.
   if(!this.isMeshPhysicalMaterial&&!sea)s.fragmentShader=softenSunBoundary(T,s.fragmentShader);
  };
  const key=function(){return oldKey.call(this)+shaderKey+idKey+(air?.key??'')+(dynamic?'|passing-front':'');};
  materials.set(m,{fn,key,oldFn,oldKey,seenFn:fn,seenKey:key});m.onBeforeCompile=fn;m.customProgramCacheKey=key;m.needsUpdate=true;
 }
 function forget({target:m}){
  const p=materials.get(m);
  m.removeEventListener('dispose',forget);
  if(m.onBeforeCompile===p.fn)m.onBeforeCompile=p.oldFn;
  if(m.customProgramCacheKey===p.key)m.customProgramCacheKey=p.oldKey;
  materials.delete(m);
 }
 function scan(o){
  if(!o||dead)return;
  if(!nodes.has(o)){nodes.add(o);o.addEventListener?.('childadded',added);o.addEventListener?.('childremoved',removed);}
  if(o.material&&o.renderOrder>-9000){const sea=o===terrain?.sea;if(Array.isArray(o.material))for(const m of o.material)patch(m,sea);else patch(o.material,sea);}
  for(const child of o.children||[])scan(child);
 }
 function added(e){scan(e.child);}
 function unwatch(o){if(!nodes.delete(o))return;o.removeEventListener?.('childadded',added);o.removeEventListener?.('childremoved',removed);for(const c of o.children||[])unwatch(c);}
 function removed(e){unwatch(e.child);}
 function refresh(){if(dead)return;lighting();scan(scene);}
 function dispose(){if(dead)return;dead=true;for(const o of nodes){o.removeEventListener('childadded',added);o.removeEventListener('childremoved',removed);}nodes.clear();
  for(const m of materials.keys()){forget({target:m});m.needsUpdate=true;}}
 const captured=terrain?.scansReady,road=track?.scansReady;
 for(const job of [captured,road])if(typeof job?.then==='function'){pending++;Promise.resolve(job).then(()=>{pending--;refresh();},()=>{pending--;});}
 refresh();
 return {mainDensity:U.coastAirRho,changingAir,refresh,dispose,setWeather(w){if(dead)return;mode=PROFILE[w]?w:'clear';refresh();},inspect(){return {active:!dead,weather:mode,region:id,count:materials.size,watchCount:nodes.size,pending,drawsAdded:0,density:U.coastAirRho.value,baseY:U.coastAirLayer.value.x,shelter:U.coastAirShelter.value,weatherProbeKnee:U.coastWxIBL.value.x?U.coastWxIBL.value.y:null,scale:1/U.coastAirLayer.value.y,direction:U.coastAirSunDir.value.toArray(),tint:U.coastAirSky.value.getHexString(),sunTint:U.coastAirLight.value.getHexString(),sunWeight:U.coastAirSunK.value};}};
}
