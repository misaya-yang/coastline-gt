// Local, selective CC0 high-resolution PBR and HDR. Never called in the critical boot path.
import {coastalTexture,terrainTile} from './coastal-scans.mjs';
import {decodeRegionalAtlas} from './region-cubeuv.mjs';
import {mesaBandsGLSL} from './landform-surface.mjs';
import {aerialTerrain,aerialTerrainGLSL,loadAerialTerrain} from './aerial-terrain.mjs';
const photos=new WeakMap();
function regionTex(T,file,color,repeat=false){
 let pack=photos.get(T);
 if(!pack){pack=new Map();photos.set(T,pack);}
 const k=file+':'+color+':'+repeat;
 if(pack.has(k))return pack.get(k);
 const load=repeat?terrainTile:coastalTexture;
 const open=load(T,file,color).then(t=>{
  t.addEventListener('dispose',()=>{if(pack.get(k)===open)pack.delete(k);});
  return t;
 }).catch(e=>{pack.delete(k);throw e;});
 pack.set(k,open);
 return open;
}
export function portConcreteTextures(T){
 return Promise.all([regionTex(T,'regions/city-albedo.webp',true,true),regionTex(T,'regions/city-relief.webp',false,true)]);
}
export function portSheetTextures(T){
 return Promise.all([regionTex(T,'regions/city2-albedo.webp',true,true),regionTex(T,'regions/city2-relief.webp',false,true)]);
}
export function portEnamelTextures(T){
 return Promise.all([regionTex(T,'port-industrial/stacker-paint.webp',true,true),
  regionTex(T,'port-industrial/stacker-relief.webp',false,true)]);
}
export function portBrickTextures(T,low){
 return Promise.all([regionTex(T,'port-industrial/works-brick-color.webp',true,true),
  low?null:regionTex(T,'port-industrial/works-brick-finish.webp',false,true)]);
}
const surfaces={
 bayin:{scales:[.24,.31],neutral:[.310,.071],env:.72},alpine:{scales:[.30,.33],neutral:[.098,.38],env:.90},desert:{scales:[.36,.22],neutral:[.127,.072],env:.84},city:{scales:[.24,.24],neutral:[.262,.262],env:.68},
 forest:{scales:[.46,.28],neutral:[.239,.145],env:.48},akina:{scales:[.30,.21],neutral:[.243,.18],env:.47}
};
export async function captureRegion(T,scene,sky,id){
 const opt=surfaces[id],root=new URL('./regions/',import.meta.url);
 const probe=async()=>{
  const r=await fetch(new URL(id+'-cubeuv.rgb9e5.gz',root),{signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('HDR HTTP '+r.status);
  let b=new Uint8Array(await r.arrayBuffer());if(b[0]===31&&b[1]===139)b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return decodeRegionalAtlas(T,b,id);
 };
 const mountProbe=probe().then(env=>{
  scene.environment=env;scene.environmentIntensity=opt.env;
  return env;
 });
 const mountPlate=async()=>{
  if(id==='city'){
   const plate=await regionTex(T,'regions/city-sky.webp',true);
   plate.wrapS=T.RepeatWrapping;plate.name=id+' photographic upper hemisphere';
   sky.material.uniforms.plate={value:plate};
   sky.material.defines={...sky.material.defines,HAS_SKY_PLATE:1};sky.material.needsUpdate=true;
   return plate;
  }
  // Rain and fog have their own sky. Route/weather selections reload the page.
  if(id==='akina'||sky.visible===false)return null;
  const {mountRegionalSky}=await import('../lighting/sky/regional-sky.mjs');
  return mountRegionalSky(T,sky,id,file=>regionTex(T,'../lighting/sky/'+file,false));
 };
 return Promise.all([mountProbe,mountPlate().catch(()=>null)]);
}
export function regionalMaterialFiles(id){return [id,id+'2'];}
export async function paintRegion(T,id,groundMat,props){
 const P=surfaces[id],sets=regionalMaterialFiles(id),measured=id==='bayin'||id==='akina';
 const aerialSettings=aerialTerrain[id];
 const aerialJob=aerialSettings?loadAerialTerrain(T,id).catch(e=>{
  console.warn('Regional aerial terrain unavailable',e);
  return null;
 }):Promise.resolve(null);
 const maps=await Promise.all(sets.flatMap(s=>[regionTex(T,'regions/'+s+'-albedo.webp',true,true),regionTex(T,'regions/'+s+'-relief.webp',false,true)]));
 const [a,b,c,d]=maps;groundMat.userData.vergeScan={map:a,scale:P.scales[0],neutral:P.neutral[0]};const dual=id!=='city',pass96=id==='alpine'||id==='desert';
 // City's second material is corrugated sheet: metal mustn't bleed into terrain.
 if(props?.sheet&&id==='city')applyConstruction(T,props.sheet,c,d,.5,.52,true);
 if(props?.workshop&&id==='city')props.workshop.userData.setConcreteMaps(a,b);
 // A vertical face must never stretch the horizontal grass, snow or hardstand.
 // Reuse the locally bundled measured cliff pair; city keeps corrugated sheet for
 // buildings only. The extra fetch happens after first play, not in the road boot.
 const [cliff,cliffNR]=id==='desert'?[c,d]:id==='akina'
  ?await Promise.all([regionTex(T,'regions/bedrock-albedo.webp',true,true),regionTex(T,'regions/bedrock-normal.webp',false,true)])
  :await Promise.all([regionTex(T,'regions/desert2-albedo.webp',true,true),regionTex(T,'regions/desert2-relief.webp',false,true)]);
 const aerial=await aerialJob;
 if(id==='alpine')for(const map of maps)map.anisotropy=8;
 const landform=pass96||id==='bayin';
 groundMat.name=id+' survey / slope splat + triplanar scanned cliff';
 groundMat.customProgramCacheKey=()=>id+(aerial?'-aerial-slope-geology':landform?'-landform-curvature':measured?'-slope-habitat-palette-r96c':'-survey-triplanar-r95');
 const soilCode={alpine:'smoothstep(.53,.78,vColor.g)',desert:'smoothstep(.025,.24,angleProxy+.12*grit+.10*smoothstep(23.,58.,wp.y))',city:'0.',forest:'smoothstep(.015,.24,angleProxy+.075*grit-.055)',akina:'smoothstep(.075,.48,angleProxy+.09*grit)*(.42+.32*smoothstep(-.34,.39,grit))',bayin:'clamp(.32*smoothstep(.11,.35,angleProxy+.040*grit)+.35*smoothstep(78.,244.,wp.x)*(1.-smoothstep(148.,276.,wp.z))+.12*smoothstep(.72,.94,grit),0.,1.)'}[id];
 groundMat.onBeforeCompile=s=>{
 Object.assign(s.uniforms,{gA:{value:a},gB:{value:b},gC:{value:dual?c:a},gD:{value:dual?d:b},clA:{value:cliff},clR:{value:cliffNR}});
 if(aerial)Object.assign(s.uniforms,{terrainAerial:{value:aerial},terrainAerialInfo:{value:new T.Vector3(aerialSettings.span,aerialSettings.luminance,aerialSettings.relief)}});
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vTerrainWP;varying vec3 vTerrainWN;'+(measured?'\nattribute vec2 survey95;varying vec2 vSurvey95;':'')).replace('#include <begin_vertex>','#include <begin_vertex>\nvTerrainWP=(modelMatrix*vec4(position,1.)).xyz;vTerrainWN=normalize(mat3(modelMatrix)*normal);'+(measured?'vSurvey95=survey95;':''));
 if(landform)s.vertexShader=s.vertexShader
   .replace('#include <common>','#include <common>\nattribute float landformCurvature; varying float vLandCurvature;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvLandCurvature=landformCurvature;');
 s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
`+(measured?'varying vec2 vSurvey95;':'')+`
`+(landform?'varying float vLandCurvature;':'')+`
varying vec3 vTerrainWP,vTerrainWN;uniform sampler2D gA,gB,gC,gD,clA,clR;
float rgHash(vec2 q){vec3 f=fract(vec3(q.xyx)*.1031);f+=dot(f,f.yzx+33.33);return fract((f.x+f.y)*f.z);}
float rgNoise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(rgHash(i),rgHash(i+vec2(1,0)),f.x),mix(rgHash(i+vec2(0,1)),rgHash(i+1.),f.x),f.y);}
`+(id==='alpine'?`
float rgAlpineSnow(float elevation,float slope,float warmAspect,float curvature,float drift,float range) {
 float retention=1.-smoothstep(.13,.49,slope);
 float resolved=1.-.74*smoothstep(330.,805.,range);
 // The outer survey mesh has wider triangles. Their interpolated curvature
 // may mark a catchment, but individual faces cannot determine its snowline.
 float catchment=19.*clamp(curvature,-.35,.35)*retention*resolved;
 float frozenShelf=elevation-109.*slope+retention*(15.-30.*warmAspect)+catchment+drift;
 float continuousSnow=smoothstep(110.,193.,frozenShelf);
 return continuousSnow*mix(.63,1.,max(retention,smoothstep(177.,242.,elevation)));
}
`:'')+(aerial?(id==='desert'?'':'\n#define AERIAL_MOUNTAIN\n')+aerialTerrainGLSL:'')+(pass96?`// Stochastic triangular patches. Affine derivatives stay continuous (no mip seams).
vec3 rgBreak96(sampler2D src,vec2 uv){
 vec2 skew=mat2(1.,0.,.57735027,1.15470054)*uv*.72,cell=floor(skew),f=fract(skew);
 float tri=step(1.,f.x+f.y);vec2 c0=cell+tri,c1=cell+vec2(1.,0.),c2=cell+vec2(0.,1.);
 vec3 w=mix(vec3(1.-f.x-f.y,f.x,f.y),vec3(f.x+f.y-1.,1.-f.y,1.-f.x),tri);w=w*w*(3.-2.*w);w/=dot(w,vec3(1.));
 vec2 o0=vec2(rgHash(c0+9.7),rgHash(c0+81.3)),o1=vec2(rgHash(c1+9.7),rgHash(c1+81.3)),o2=vec2(rgHash(c2+9.7),rgHash(c2+81.3));
 vec2 dx=dFdx(uv),dy=dFdy(uv);
 return textureGrad(src,uv+o0,dx,dy).rgb*w.x+textureGrad(src,uv+o1,dx,dy).rgb*w.y+textureGrad(src,uv+o2,dx,dy).rgb*w.z;
}
`:'')+(id==='desert'?mesaBandsGLSL:'')+`
mat3 rgBasis(vec3 n,vec3 eye,vec2 uv){vec3 a=dFdx(eye),b=dFdy(eye);vec2 c=dFdx(uv),d=dFdy(uv);vec3 e=cross(b,n),f=cross(n,a),t=e*c.x+f*d.x,m=e*c.y+f*d.y;float k=inversesqrt(max(1e-10,max(dot(t,t),dot(m,m))));return mat3(k*t,k*m,n);}
vec3 rgNorm(vec2 enc,float amp){vec2 xy=(enc*2.-1.)*amp;return vec3(xy,sqrt(max(.03,1.-dot(xy,xy))));}
`).replace('#include <color_fragment>',`#include <color_fragment>
vec3 wp=vTerrainWP,terrainAxis=normalize(vTerrainWN);float angleProxy=1.-abs(terrainAxis.y);
float broadN=rgNoise(wp.xz*.017+vec2(23.32,-7.13)),fineN=rgNoise(wp.xz*.058+wp.y*.010),grit=.64*(broadN*2.-1.)+.36*(fineN*2.-1.);
vec2 pu=vec2(wp.x*.92+wp.z*.21,wp.z*.92-wp.x*.21`+(id==='alpine'||id==='akina'?'':'+wp.y*.31')+`)*`+P.scales[0]+`;
vec2 pv=`+(id==='akina'?'vec2(.72*wp.x-.69*wp.z,.69*wp.x+.72*wp.z)':id==='alpine'?'vec2(wp.x*.36-wp.z*.93,wp.x*.93+wp.z*.36)':'vec2(wp.x*.36-wp.z*.76,wp.x*.51+wp.z*.46+wp.y*.75)')+`*`+P.scales[1]+`;
float soil=`+soilCode+`;`+(pass96?`vec3 aa=rgBreak96(gA,pu),bb=rgBreak96(gC,pv);`:`vec3 aa=texture2D(gA,pu).rgb,bb=texture2D(gC,pv).rgb;`)+`
vec2 twin=vec2(pu.y*.739-pu.x*.656,pu.y*.656+pu.x*.739)*.742+vec2(13.47,3.59);
`+(pass96?'':`aa=mix(aa,texture2D(gA,twin).rgb,.67*smoothstep(.24,.80,broadN));`)+`
float da=dot(aa,vec3(.23,.68,.09)),db=dot(bb,vec3(.23,.68,.09));
vec3 al=mix(aa/max(.045,da),vec3(1.),`+(id==='bayin'?.85:.49)+`)*clamp(.42+.58*da/`+P.neutral[0]+`,.28,1.86);
vec3 bl=mix(bb/max(.045,db),vec3(1.),.57)*clamp(.47+.53*db/`+P.neutral[1]+`,.34,1.72);
float cliffMix=smoothstep(`+(id==='alpine'?'.054,.242':id==='akina'?'.072,.300':'.180848,.3707')+`,angleProxy);
vec2 bx=vec2(terrainAxis.x<0.?wp.z:-wp.z,wp.y)*.193,by=vec2(wp.x,terrainAxis.y<0.?wp.z:-wp.z)*.193,bz=vec2(terrainAxis.z<0.?-wp.x:wp.x,wp.y)*.193;
vec3 basisW=pow(abs(terrainAxis),vec3(4.));basisW/=max(.001,basisW.x+basisW.y+basisW.z);vec3 terrainBase=diffuseColor.rgb*mix(al,bl,soil);
if(cliffMix>.0001){vec3 cliffColor=texture2D(clA,bx).rgb*basisW.x+texture2D(clA,by).rgb*basisW.y+texture2D(clA,bz).rgb*basisW.z;
float lm=dot(cliffColor,vec3(.2126,.7152,.0722));vec3 clHue=mix(cliffColor/max(.025,lm),vec3(1.),`+(id==='desert'?.33:.70)+`);vec3 rockBase=`+({bayin:'vec3(.196,.205,.199)',akina:'vec3(.123,.146,.133)',alpine:'vec3(.214,.226,.228)',city:'vec3(.185,.190,.184)',forest:'vec3(.114,.144,.117)',desert:'vec3(.372,.203,.123)'})[id]+`;`+(id==='bayin'||id==='alpine'?`float snowRibbon=smoothstep(178.,319.,wp.y+70.*grit+43.*terrainAxis.z)*(1.-smoothstep(.49,.76,angleProxy));rockBase=mix(rockBase,vec3(.67,.72,.72),snowRibbon*.85);`:'')+`terrainBase=mix(terrainBase,rockBase*clHue*clamp(lm*7.0+.39,.32,1.75),cliffMix);}
`+(id==='bayin'||id==='alpine'?`// Two distinct projection scales: metre-sized detail at the car, 45–92 m rock
// strata beyond it. This prevents a far cliff resolving to a single flat mip.
float folds=rgNoise(wp.xz*.0081+wp.y*.002+.49*rgNoise(wp.xz*.023));
float farR=smoothstep(82.,204.,wp.y)*smoothstep(146.,475.,length(vViewPosition));
if(farR>.002){vec3 cr=texture2D(clA,bx*.095).rgb*basisW.x+texture2D(clA,by*.095).rgb*basisW.y+texture2D(clA,bz*.095).rgb*basisW.z;
float L=dot(cr,vec3(.213,.715,.072));float strata=.55+1.0*smoothstep(.024,.21,L);float couloir=rgNoise(vec2(.016*(wp.x+.73*wp.z)+folds*.44,.033*wp.y+.006*wp.x));float ribs=1.-abs(2.*couloir-1.);
vec3 bed=mix(vec3(.092,.118,.139),vec3(.267,.264,.228),.67*folds+.33*couloir)*strata;
float snowHill=smoothstep(`+(id==='bayin'?'156.,245.':'166.,310.')+`,wp.y+47.*terrainAxis.z+(ribs-.59)*60.+(folds-.51)*40.-95.*smoothstep(.29,.68,angleProxy));vec3 snowRock=mix(bed,vec3(.59,.655,.70)*(.84+.16*couloir),snowHill);
terrainBase=mix(terrainBase,snowRock,farR*`+(id==='bayin'?'(.89*(1.-vSurvey95.x))':'.89')+`);}
`:'')+(id==='alpine'?`// A 10–40m material scale remains legible on the actual Galibier apron.
float ledge96=smoothstep(.045,.34,angleProxy),s96=.022*(wp.x+.67*wp.z)+.013*wp.y;
float joints96=rgNoise(vec2(s96,.065*wp.y-.014*wp.z)+.35*broadN);float slits96=smoothstep(.19,.42,joints96)*(1.-smoothstep(.54,.86,joints96));
vec3 ss96=texture2D(clA,basisW.x>basisW.z?bx*.255+vec2(3.6,1.7):bz*.255+vec2(1.4,7.6)).rgb;
float rough96=smoothstep(.025,.21,dot(ss96,vec3(.21,.72,.07)));vec3 face96=mix(vec3(.115,.139,.151),vec3(.295,.279,.237),.58*rough96+.42*joints96)*(.70+.31*slits96+.18*rough96);
float drift96=smoothstep(117.,203.,wp.y+29.*terrainAxis.z-63.*angleProxy+21.*joints96);
terrainBase=mix(terrainBase,face96,.65*ledge96*(1.-drift96)*smoothstep(17.,120.,length(vViewPosition)));
vec3 apron96=mix(vec3(.69,.75,.65),vec3(1.10,1.00,.78),smoothstep(.15,.75,.63*broadN+.37*rgNoise(wp.xz*.047+vec2(.031*wp.y,2.04))));
terrainBase*=mix(vec3(1.),apron96,(1.-ledge96)*(1.-drift96)*.56);
`:id==='desert'?`// Oxidation streaks and diagonal cross-beds, not a stack of uniform stripes.
float dg96=rgNoise(vec2(.019*wp.x+.031*wp.z,-.022*wp.x+.018*wp.z)+.73*grit);
float bed96=rgNoise(vec2(.038*wp.z+.024*wp.x,.16*wp.y+.017*wp.x-.008*wp.z)+.60*dg96);
float foot96=smoothstep(.085,.34,angleProxy),wash96=smoothstep(.38,.78,.62*dg96+.38*fineN);
terrainBase*=mix(mix(vec3(.90,.80,.72),vec3(1.14,1.10,.91),wash96),mix(vec3(.72,.63,.60),vec3(1.12,1.01,.91),smoothstep(.20,.78,bed96)),.83*foot96);
`:'')+(id==='bayin'?`#ifndef BAYIN_CATCHMENT
// Tussock / earth colour islands follow the down-slope direction, not the square
// 12–40 m vertex lattice. These survive the distant mip of the photographed grass.
float pasture=(1.-smoothstep(79.,142.,wp.y))*(1.-smoothstep(.12,.28,angleProxy))*(1.-.67*soil);float fleece=rgNoise(vec2(.047*wp.x+.019*wp.z,-.022*wp.x+.050*wp.z)+.95*folds);float coat=smoothstep(.19,.81,.53*folds+.47*fleece);
float tussock=rgNoise(vec2(.54*wp.x+.14*wp.z,.67*wp.z-.13*wp.x)+1.1*fleece),litter=texture2D(gA,pu*.34+vec2(8.12,13.15)).g;
terrainBase*=mix(vec3(1.),mix(vec3(.74,.93,.78),vec3(1.13,1.08,.81),coat)*(.84+.19*fleece+.17*tussock)*(.87+.25*clamp(litter/.31,0.,1.)),.94*pasture);
// Alluvial mosaics: the green slope fills most of the driver's frame 100–180 m
// after the gravel transition. Soil/grass patch colour survives trilinear filtering
// through *local* large-scale scanned vegetation, soil and grazed hillock shadows.
vec3 scannedLong=texture2D(gA,vec2(wp.x*.047+wp.z*.019,-wp.x*.022+wp.z*.038)+.41*folds).rgb;
float str=rgNoise(vec2(.025*wp.x+.119*wp.z,-.076*wp.x+.017*wp.z)+vec2(4.81*folds,1.29*coat));
float moist=smoothstep(.39,.76,.38*coat+.34*fleece+.28*str),straw=smoothstep(.44,.76,.45*(1.-fleece)+.32*str+.23*tussock);
float band=dot(scannedLong,vec3(.21,.72,.07));vec3 sward=mix(vec3(.71,.86,.69),vec3(1.14,1.05,.76),straw);sward*=mix(1.12,.62,moist);sward*=.77+.42*smoothstep(.06,.40,band);
terrainBase*=mix(vec3(1.),sward,pasture*.79);
 // Contiguous grassland moisture catchments: low thalwegs host a darker sage
 // meadow, convex exposed flanks dry to ochre. Directional rills fragment each one
 // without tiling dots on a virtual grid. Base stone & grass remain the actual scans.
 float rift=abs(2.*rgNoise(vec2(.013*wp.x-.027*wp.z,.052*wp.x+.019*wp.z)+vec2(2.4*fleece,1.63*folds))-1.);
 float silt=smoothstep(.31,.83,.47*folds+.24*coat+.29*str),basinWet=(1.-smoothstep(.055,.25,rift))*(.51+.40*silt);
 vec3 grazed=mix(vec3(.66,.78,.62),vec3(1.40,1.18,.79),smoothstep(.32,.72,silt+.15*(band-.17)));
 terrainBase*=mix(vec3(1.),grazed*(1.-.37*basinWet)+vec3(.012,.018,.014)*basinWet,pasture*.74);
 // Distinguish blue-green damp fescue, spring pasture, and dead oatgrass by
 // hydrology and solar aspect. PBR lighting, fog and the sky stay independently coloured.
 float incident=clamp(dot(terrainAxis,normalize(vec3(-.69,.53,-.27))),0.,1.);
 float dry=clamp(.19+.46*silt+.30*straw+.25*incident-.52*basinWet,0.,1.);
 vec3 meadowHue=mix(vec3(.44,1.06,.86),vec3(.73,1.11,.55),smoothstep(.11,.59,dry));
 meadowHue=mix(meadowHue,vec3(1.16,.99,.64),smoothstep(.62,.92,dry));
 float meanPasture=max(.002,dot(terrainBase,vec3(.2126,.7152,.0722)));
 vec3 measuredMeadow=meanPasture*meadowHue/dot(meadowHue,vec3(.2126,.7152,.0722));
 terrainBase=mix(terrainBase,measuredMeadow,pasture*.68);
 #endif

`:id==='akina'?`
// Alluvium in hollows, root cover on stable ground, isolated exposed andesite
// on abrupt convex slopes. The cliff atlas uses orthogonal projections; none
// add height to a ground coordinate, which would stretch on a steep bank.
float duff=rgNoise(wp.xz*.117),moss=rgNoise(vec2(.175*wp.x+.041*wp.z,.114*wp.z-.068*wp.x)-.052*wp.y+.73*duff);
float bank=smoothstep(.055,.37,angleProxy);
float fall=rgNoise(vec2(.044*wp.x+.038*wp.z,.18*wp.y-.049*wp.z)+.51*fineN);
float hollow=mix(.43,vSurvey95.y,smoothstep(.015,.89,vSurvey95.x));
float canopy=smoothstep(.21,.78,.48*broadN+.37*moss+.31*hollow-.23*bank);
float rockPocket=smoothstep(.28,.76,.38*fall+.37*fineN+.25*duff+.22*bank-.33*hollow);
vec3 mesoUVW=wp*.071+vec3(.34*fall,.22*broadN,.28*duff);
vec3 rockUVTex=texture2D(clA,mesoUVW.zy+vec2(1.31,2.57)).rgb*basisW.x+
 texture2D(clA,mesoUVW.xz+vec2(3.94,2.19)).rgb*basisW.y+
 texture2D(clA,mesoUVW.xy+vec2(4.21,.87)).rgb*basisW.z;
float detailLuma=dot(rockUVTex,vec3(.213,.715,.072));
float stone=smoothstep(.118,.365,detailLuma);
float aggregate=smoothstep(.04,.29,.52*db+.48*da);
// Andesite on the weathered cliff varies from cool iron-gray fractures to
// dusty warmer tops. Thick tephra remains a matte, umber-black soil.
vec3 exposedStone=mix(vec3(.029,.036,.034),vec3(.122,.121,.109),.75*stone+.25*rockPocket);
vec3 tephra=mix(vec3(.017,.014,.010),vec3(.070,.051,.034),.51*aggregate+.49*duff);
vec3 green=mix(vec3(.021,.036,.017),vec3(.058,.100,.041),.48*moss+.52*broadN);
vec3 hLandCover=mix(tephra,green,.42+.51*canopy);
vec3 banks=mix(hLandCover,exposedStone,bank*(.17+.73*rockPocket)*(1.-.42*canopy));
// The central saddle has an undulating tuff / lava contact. Use the
// face projection to keep the fractured mineral bands and the accumulated
// moss at their measured metre scale on the steep flanks.
float flank=smoothstep(-140.,-80.,wp.x)*(1.-smoothstep(95.,143.,wp.x))*
 smoothstep(-147.,-99.,wp.z)*(1.-smoothstep(-38.,-8.,wp.z));
float bedH=wp.y-.196*wp.x+.073*wp.z;
float ashJoint=rgNoise(vec2(.074*wp.x+.10*wp.z,.26*bedH+.91*fall));
float seepage=smoothstep(.37,.73,.31*fall+.23*ashJoint+.42*moss+.16*hollow);
float basalAsh=flank*smoothstep(.04,.20,angleProxy);
vec3 joint=vec3(.047,.046,.034)*(.49+.74*ashJoint+.75*stone);
vec3 overhang=mix(joint,vec3(.081,.083,.069),.43*detailLuma);
vec3 tuff=mix(overhang,vec3(.026,.044,.017),seepage*.89);
banks=mix(banks,tuff,basalAsh*(.42+.21*rockPocket+.25*seepage));
terrainBase=mix(terrainBase,banks,mix(.89,.96,bank));
`:'')+(measured?`
 // Survey macro materials: snow settles in concave sheltered headwalls, not on every
 // rock above a horizontal white band. Channel/aspect are interpolated real DEM values.
 if(vSurvey95.x>.001){
 float hollow=vSurvey95.y,altitude=wp.y;float folds95=rgNoise(wp.xz*.013+wp.y*.005+1.2*rgNoise(wp.xz*.033));float mottle=rgNoise(wp.xz*.083+.6*folds95);
 vec3 col95=diffuseColor.rgb;float Tlevel=smoothstep(48.,220.,altitude),scarp=smoothstep(.10,.42,angleProxy);
 vec3 bed95=texture2D(clA,bx*.073).rgb*basisW.x+texture2D(clA,by*.073).rgb*basisW.y+texture2D(clA,bz*.073).rgb*basisW.z;
 float lum95=dot(bed95,vec3(.21,.72,.07));
 `+(id==='bayin'?`float channel=smoothstep(.026,.38,vLandCurvature),ridge=1.-smoothstep(-.42,-.041,vLandCurvature);
 // SRTM-derived catchments retain soil below the treeline. Hard faces and
 // dry divides expose dark source rock, and high sheltered channels retain snow.
 float dryAspect=smoothstep(-.34,.54,dot(terrainAxis.xz,vec2(-.83,-.41)));
 float headwater=smoothstep(112.,247.,altitude);
 float wetness=clamp(.42*hollow+.41*channel+.18*(1.-dryAspect),0.,1.);
 float stony=clamp(smoothstep(68.,218.,altitude)*(.24+.76*scarp)+scarp*.22+ridge*.21-.26*channel,0.,1.);
 float deadGrass=clamp(.26+.32*folds95+.23*dryAspect+.19*mottle-.35*channel,0.,1.);
 vec3 upland=mix(vec3(.112,.155,.081),vec3(.265,.214,.114),deadGrass);
 upland=mix(upland,vec3(.063,.110,.070),.76*wetness);
 vec3 mineral=texture2D(clA,basisW.x>basisW.z?bx*.24+vec2(4.2,1.91):bz*.24+vec2(2.1,6.3)).rgb;
 float shale=smoothstep(.025,.22,.54*lum95+.46*dot(mineral,vec3(.213,.715,.072)));
 float joints=rgNoise(vec2(.038*wp.x+.017*wp.z,.019*wp.y-.012*wp.x+.036*wp.z)+.61*folds95);
 float ledge=smoothstep(.30,.71,.47*dryAspect+.33*ridge+.20*joints);
 vec3 dryBed=mix(vec3(.132,.111,.072),vec3(.211,.168,.109),.61*shale+.39*ledge);
 vec3 shadedBed=mix(vec3(.056,.063,.052),vec3(.117,.121,.092),.54*shale+.46*joints);
 vec3 bed=mix(shadedBed,dryBed,ledge*(1.-.60*wetness));
 // Finer ochre talus settles below dry faults, with narrow dark wet ground
 // in the actual thalweg. A pale band must not light up every drainage line.
 float talus=channel*(1.-headwater)*smoothstep(.16,.40,angleProxy)*
   smoothstep(.38,.76,.47*joints+.31*dryAspect+.22*folds95)*(1.-.77*wetness);
 bed=mix(bed,vec3(.193,.157,.101)*(.82+.27*shale),.69*talus);
 vec3 highLand=mix(upland,bed,stony);
 float snow95=smoothstep(205.,298.,altitude+91.*(wetness-.37)-112.*scarp-34.*dryAspect+17.*joints);
 snow95*=mix(.10,1.,smoothstep(.18,.62,wetness+.20*(1.-angleProxy)-.58*scarp));
 highLand=mix(highLand,mix(vec3(.48,.54,.59),vec3(.74,.77,.78),wetness),snow95);
 terrainBase=mix(terrainBase,highLand,vSurvey95.x*smoothstep(36.,116.,altitude)*.97);
 `:`vec3 woods=mix(vec3(.024,.043,.029),vec3(.072,.105,.058),.24+.57*folds95+.15*mottle);vec3 rock=mix(vec3(.047,.056,.054),vec3(.138,.141,.121),smoothstep(.12,.35,lum95));vec3 side95=mix(woods,rock,scarp*.66*(1.-.52*hollow));side95*=mix(1.04,.73,hollow);terrainBase=mix(terrainBase,side95,vSurvey95.x*.90);`)+`
 }
 `:'')+(pass96?`// Distant ground should read as country, not macro photographs printed on a plane.
vec2 u96=vec2(dot(wp.xz,vec2(.041,.014)),dot(wp.xz,vec2(-.012,.061)))+vec2(.013,-.009)*wp.y;
vec2 bend96=vec2(broadN,fineN)*1.36;
float swale96=rgNoise(u96+bend96),veins96=rgNoise(mat2(.55,.83,-.83,.55)*u96*2.36+3.1*bend96);
float patch96=smoothstep(.18,.79,.64*swale96+.36*veins96),stepBack96=smoothstep(18.,70.,length(vViewPosition));
`+(id==='alpine'?`// Short Galibier grass: yellowed wind-dried ridges, darker sheltered sod, exposed blue schist.
float sunAspect96=dot(terrainAxis,vec3(-.514,.569,.642));
float hollow96=smoothstep(.022,.32,vLandCurvature);
float nose96=1.-smoothstep(-.38,-.058,vLandCurvature);
float warmFace96=smoothstep(-.34,.60,dot(terrainAxis.xz,vec2(-.63,.77)));
float sod96=smoothstep(.20,.72,.40*swale96+.14*veins96+.20*fineN+.38*hollow96-.25*warmFace96);
vec3 meadow96=mix(vec3(.242,.173,.088),vec3(.075,.133,.066),sod96);
float limestone96=smoothstep(.26,.71,.42*swale96+.21*veins96+.22*warmFace96+.15*nose96-.15*hollow96);
vec3 gritRock96=mix(vec3(.090,.106,.115),vec3(.245,.211,.165),limestone96);
float cliff96=smoothstep(.055,.399,angleProxy+.056*(veins96-.5)+.072*nose96-.042*hollow96);
vec3 ground96=mix(meadow96,gritRock96,cliff96);
float driftOffset=18.*(swale96-.50)+10.*(veins96-.50);
float snow96=rgAlpineSnow(wp.y,angleProxy,warmFace96,vLandCurvature,driftOffset,length(vViewPosition));
float chip96=clamp(dot(terrainBase,vec3(.213,.715,.072))/max(.041,dot(diffuseColor.rgb,vec3(.213,.715,.072))),.59,1.35);
float snowLight96=smoothstep(.26,.77,sunAspect96);
vec3 snowBed96=mix(vec3(.40,.515,.62),vec3(.83,.824,.767),snowLight96)*(.89+.13*swale96);
// A second, deformed projection of the actual grass/scree scan at 8–17 m spans.
 // The short-scale texture alone mips to grey at the hairpin; the macro sod alone looks airbrushed.
 // Orthogonal projections for the middle-distance blend. Do not add altitude
 // to a planar UV: on particular slopes that made uphill fibres nearly singular.
 vec2 turfUV97=mat2(.88,.48,-.48,.88)*wp.xz*.17+vec2(.65*swale96,.76*veins96);
 float sample97=mix(dot(texture2D(gA,turfUV97).rgb,vec3(.213,.715,.072)),.045+.154*rough96,cliff96);
 float fragments97=smoothstep(.042,.169,sample97),runoff97=rgNoise(vec2(.18*wp.x+.11*wp.z,.057*wp.z-.048*wp.x+.037*wp.y)+vec2(1.42*veins96,.72*swale96));
 float talus96=smoothstep(.046,.20,angleProxy)*(1.-smoothstep(.32,.58,angleProxy))*
   (.18+.82*hollow96)*smoothstep(.22,.74,.42*runoff97+.34*swale96+.24*warmFace96);
 float scree97=smoothstep(.43,.73,.46*fragments97+.31*runoff97+.18*rough96+.13*nose96)*
   (.21+.30*cliff96+.56*talus96+.17*(1.-sod96))*(1.-snow96);
 ground96=mix(ground96,mix(vec3(.100,.109,.104),vec3(.238,.200,.151),.73*fragments97+.27*warmFace96),scree97);
 float cut97=(.76+.37*fragments97+.19*runoff97)*mix(.90,1.06,slits96);
 vec3 field96=mix(ground96*cut97,snowBed96*(.96+.074*fragments97),snow96);
 field96*=mix(chip96,.90+.19*patch96,stepBack96);
 terrainBase=mix(terrainBase,field96,mix(.54,.82,stepBack96));`:`// Red Mesa: warm alluvial fans below exposed sandstone and varnished caprock.
float channel=smoothstep(.04,.41,vLandCurvature);
float crest=1.-smoothstep(-.43,-.04,vLandCurvature);
float courses=mesaCaprock(wp);
float bank=smoothstep(.018,.22,angleProxy+.044*crest-.038*channel);
float exposed=smoothstep(16.,46.,wp.y)*clamp(.88*bank+.17*courses+.34*crest-.47*channel,0.,1.);
// One oblique lookup recalls metre-wide joints and oxidised patches once the
// close Rock Face scan has mipmapped to about a single colour.
vec2 rockUV=(basisW.x>basisW.z?bx:bz)*.33+vec2(.7,1.9);
float face=smoothstep(.028,.245,dot(texture2D(clA,rockUV).rgb,vec3(.213,.715,.072)));
float smear=smoothstep(.34,.76,.51*patch96+.32*bed96+.17*face);
float flecks=smoothstep(.041,.23,da);
float dryWash=smoothstep(.31,.76,.49*wash96+.29*channel+.22*face);
vec3 fan=mix(vec3(.344,.176,.070),vec3(.461,.278,.126),dryWash);
fan*=.89+.17*flecks+.10*face;
vec3 rock=mix(vec3(.179,.083,.038),vec3(.349,.159,.068),face)*(.92+.17*smear);
vec3 cap=mix(vec3(.110,.049,.025),vec3(.247,.112,.048),face);
float varnish=courses*smoothstep(.33,.76,.52*dg96+.29*face+.19*crest)*(.33+.48*bank);
rock=mix(rock,cap,varnish);
vec3 field=mix(fan,rock,exposed);
float aggregate=clamp(dot(terrainBase,vec3(.213,.715,.072))/max(.041,dot(diffuseColor.rgb,vec3(.213,.715,.072))),.61,1.43);
terrainBase=mix(terrainBase,field*mix(aggregate,.93+.17*smear,stepBack96),.77+.17*stepBack96);`):'')+`diffuseColor.rgb=terrainBase*(.90+.17*broadN+.043*fineN);
`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
vec3 ra=texture2D(gB,pu).rgb,rb=texture2D(gD,pv).rgb;float fade=1.-smoothstep(38.,137.,length(vViewPosition));vec3 crX=vec3(.5,.5,.80),crY=crX,crZ=crX;
if(cliffMix>.0001){crX=texture2D(clR,bx).rgb;crY=texture2D(clR,by).rgb;crZ=texture2D(clR,bz).rgb;}
roughnessFactor=clamp(.45+.53*mix(mix(ra.b,rb.b,soil),`+(id==='akina'?'.87':'dot(vec3(crX.b,crY.b,crZ.b),basisW)')+`,cliffMix),.43,.99);`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
vec3 vb=normal;vec3 fieldN=mix(rgBasis(vb,-vViewPosition,pu)*rgNorm(ra.rg,.48*fade),rgBasis(vb,-vViewPosition,pv)*rgNorm(rb.rg,.52*fade),soil);
vec3 wallN=rgBasis(vb,-vViewPosition,bx)*rgNorm(crX.rg,.60*fade)*basisW.x+rgBasis(vb,-vViewPosition,by)*rgNorm(crY.rg,.60*fade)*basisW.y+rgBasis(vb,-vViewPosition,bz)*rgNorm(crZ.rg,.60*fade)*basisW.z;
normal=normalize(mix(fieldN,wallN,cliffMix));`);
 if(aerial){
  // Keep the existing route palette and close material response. This scan
  // contributes its median-normalized colour variation and displacement at metres
  // to tens of metres, where the existing scans would reduce to a single mip.
  const weight={forest:'.84-.29*cliffMix',desert:'.66+.27*exposed',
   bayin:'(.29+.50*smoothstep(.060,.33,angleProxy))*(1.-.40*smoothstep(.045,.35,vLandCurvature))',
   alpine:'(.21+.36*cliff96*limestone96+.33*talus96+.19*scree97)*(1.-.96*snow96)'}[id];
  const distantStart={forest:185,desert:570,bayin:410,alpine:420}[id];
  const normalWeight={forest:'.76',desert:'.48+.50*exposed',bayin:'.58+.40*smoothstep(.080,.31,angleProxy)',
   alpine:'.22+.69*smoothstep(.22,.58,cliff96)'}[id];
  s.fragmentShader=s.fragmentShader
   .replace('diffuseColor.rgb=terrainBase*',`
    vec4 aerialSample=aerialTriplanar(wp,basisW);
    float aerialRange=length(vViewPosition);
    float aerialDetailFade=mix(1.,.33,smoothstep(`+distantStart+`.,`+(distantStart+850)+`.,aerialRange));
    float aerialWeight=(`+weight+`)*mix(.58,1.,smoothstep(8.,40.,aerialRange))*aerialDetailFade;
    float aerialLuma=dot(aerialSample.rgb,vec3(.2126,.7152,.0722));
    float aerialRangeColor=clamp(1.+1.32*(aerialLuma/terrainAerialInfo.y-1.),.42,1.72);
    vec3 aerialHue=mix(vec3(1.),clamp(aerialSample.rgb/max(aerialLuma,.022),.65,1.36),`+(id==='desert'?'.07':'.19')+`);
    terrainBase*=mix(vec3(1.),aerialRangeColor*aerialHue,aerialWeight);
    float aerialNormalWeight=(`+normalWeight+`)*smoothstep(31.,105.,aerialRange)*(1.-smoothstep(445.,990.,aerialRange));
    float aerialHeight=(aerialSample.a*2.-1.5)*terrainAerialInfo.z*aerialWeight*aerialNormalWeight;
    diffuseColor.rgb=terrainBase*`)
   .replace('normal=normalize(mix(fieldN,wallN,cliffMix));',
    'normal=aerialReliefNormal(normalize(mix(fieldN,wallN,cliffMix)),-vViewPosition,aerialHeight);');
 }
 };
 if(id==='forest'||id==='city'){const grd=await import('./alder-ground.mjs');if(id==='forest')grd.alderGround(T,groundMat);else grd.portApron(T,groundMat);}
 groundMat.needsUpdate=true;return true;
}
function applyConstruction(T,m,col,rel,rep,h,metric=false){
 m.map=col;m.customProgramCacheKey=()=> 'construction-v9-r'+rep+'-'+metric;m.onBeforeCompile=s=>{s.uniforms.detailRel={value:rel};
 if(metric)s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vConstructionSpan;').replace('#include <begin_vertex>',`#include <begin_vertex>
 vec3 span=vec3(1.);
 #ifdef USE_INSTANCING
 span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 #endif
 vConstructionSpan=vec2(abs(normal.x)>.5?span.z:span.x,abs(normal.y)>.5?span.z:span.y);`);
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D detailRel;'+(metric?'\nvarying vec2 vConstructionSpan;':'')).replace('#include <map_fragment>',`vec2 prUV=vMapUv*`+rep.toFixed(2)+(metric?'*vConstructionSpan':'')+`;vec3 surf=texture2D(map,prUV).rgb;diffuseColor.rgb*=.36+surf*1.75;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
vec3 rr9=texture2D(detailRel,prUV).rgb;roughnessFactor=.44+rr9.b*.53;`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
vec2 st=rr9.xy*2.-1.;normal=normalize(normal+getTangentFrame(-vViewPosition,normal,prUV)*vec3(st*`+h.toFixed(2)+`,0.));`);};
 // Request three's derivative tangent-frame helper. A packed relief map is decoded above.
 m.normalMap=rel;m.normalScale=new T.Vector2(0,0);m.needsUpdate=true;
}
export async function limewash(T,m){const [a,b]=await Promise.all([regionTex(T,'regions/coast2-albedo.webp',true,true),regionTex(T,'regions/coast2-relief.webp',false,true)]);applyConstruction(T,m,a,b,1.5,.36);return true;}

export async function paveBayin(T,m,type='gravel'){
 const [a,b]=await Promise.all([regionTex(T,'regions/bayin2-albedo.webp',true,true),regionTex(T,'regions/bayin2-relief.webp',false,true)]);const compact=type==='packedGravel';applyConstruction(T,m,a,b,compact?.51:.82,compact?.28:.70);m.color.setHex(compact?0xc1ad89:0xc7af8a);
 // The source is ferruginous brown. The compact canyon road is washed gravel,
 // not pink sand. Retain measured stone contrast and its normal/roughness.
 const old=m.onBeforeCompile,baseKey=m.customProgramCacheKey.bind(m);m.customProgramCacheKey=()=>baseKey()+'-pale-aggregate-r96c-'+type;
 m.onBeforeCompile=s=>{old(s);s.fragmentShader=s.fragmentShader.replace('diffuseColor.rgb*=.36+surf*1.75;',`float aggregate=dot(surf,vec3(.2126,.7152,.0722));vec3 greystone=mix(vec3(aggregate),surf,${compact?'.12':'.28'});diffuseColor.rgb*=.27+1.82*greystone;`);};m.needsUpdate=true;return true;}
