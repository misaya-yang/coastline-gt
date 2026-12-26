import {terrainTile} from '../coastal-scans.mjs';

// Rock and grass retain the same metric UVs at both quality levels. The
// larger rock scree capture breaks up the cliff faces on the full tier.
const declaration=`
varying vec3 ylPosition, ylNormal;
varying vec4 ylHab;
uniform sampler2D ylTurf, ylTurfNR, ylRock, ylRockNR, ylCanopy;
#ifdef YL_MACRO
 uniform sampler2D ylScree;
#endif
vec3 ylWeights(vec3 n){
 vec3 w=n*n;
 w*=w;return w/max(.00001,w.x+w.y+w.z);
}
float ylLum(vec3 rgb){return dot(rgb,vec3(.22,.71,.07));}
vec3 ylStone(sampler2D tex,vec3 p,vec3 w){
 // The two vertical projections share the bedding dip.
 return texture2D(tex,p.zy).rgb*w.x+texture2D(tex,p.xz).rgb*w.y+texture2D(tex,p.xy).rgb*w.z;
}
`;
const surface=`
 vec3 ylN=normalize(ylNormal),ylW=ylWeights(ylN);
 float ylRange=distance(cameraPosition,ylPosition);
 float ylGain=1.-smoothstep(54.,174.,ylRange);
 // Three scales share the same strata and a non-periodic inclination.
 // Use the true world derivative of each warped coordinate for the mips.
 vec3 ylP=ylPosition;
 vec3 ylFold=sin(ylP.zyx*vec3(.081,.030,.038)+ylP.yzx*vec3(.047,.023,.059));
 ylP+=1.31*ylFold;
 ylP.y+=.23*ylP.x+.17*ylP.z;
 vec3 ylFace=ylStone(ylRock,ylP*.136,ylW);
 vec3 ylPhoto=ylStone(ylRockNR,ylP*.136,ylW);
 vec2 ylT=mat2(.208,.064,-.064,.208)*ylPosition.xz;
 vec3 ylGrass=texture2D(ylTurf,ylT).rgb;
 vec3 ylGrassNR=texture2D(ylTurfNR,ylT).rgb;
 float ylWide;
 #ifdef YL_MACRO
  vec3 ylQ=mat3(.79,.19,-.59,-.13,.98,.14,.60,-.04,.8)*ylP;
  float ylSeam=smoothstep(-.56,.64,ylFold.x+.51*ylFold.z-.24*ylFold.y);
  float ylCap=ylLum(ylStone(ylScree,(ylP+6.2*ylFold)*.017,ylW));
  float ylFan=ylLum(ylStone(ylScree,ylQ*.0081+.31,ylWeights(normalize(ylN+vec3(.09,.17,-.19)))));
  ylWide=clamp(mix(ylCap,ylFan,.22+.68*ylSeam)/.104,.29,1.97);
 #else
  ylWide=clamp(ylLum(texture2D(ylTurf,ylT*.055).rgb)/.32,.33,1.77);
 #endif
 float ylFines=clamp(ylLum(ylFace)/.31,.31,2.0);
 ylFines=mix(ylFines,1.,.39*smoothstep(34.,520.,ylRange));
 float ylTilt=1.-abs(ylN.y);
 float ylRubble=clamp(ylHab.y+smoothstep(.084,.36,ylTilt+.105*(ylWide-.96)+.061*(ylFines-.98))
                      +smoothstep(193.,379.,ylP.y-.23*ylP.x-.17*ylP.z)*.87,0.,1.);
 float ylWarm=clamp(ylHab.x+.105*(ylWide-1.)+.14*(ylFines-.99),.0,1.);
 vec3 ylGrassHue=mix(vec3(.058,.100,.047),vec3(.249,.201,.074),smoothstep(.16,.88,ylWarm));
 vec3 ylLoam=ylGrassHue*clamp(ylLum(ylGrass)/.312,.27,1.97);
 vec3 ylMineral=mix(vec3(.088,.093,.098),vec3(.235,.195,.145),ylWarm)*ylFines;
 float ylShelter=clamp(.62+.47*ylN.y-.09*ylFold.z,.56,1.);
 ylMineral*=ylShelter;
 float ylSnow=smoothstep(.05,.69,ylHab.z-1.09*ylTilt+.18*(1.-ylWide)+.095*(1.-ylFines));
 vec3 ylLand=mix(ylLoam,ylMineral,ylRubble)*mix(.65+.35*ylWide,.50+.50*ylWide,ylRubble);
 vec3 ylCover=mix(ylLand,vec3(.78,.83,.87)*(.91+.08*ylWide),ylSnow);
 float ylShade=texture2D(ylCanopy,ylPosition.xz/2400.+.5).r;
 diffuseColor.rgb=ylCover*(.60+.40*ylHab.w)*ylShade;
 #ifdef YL_RAIN
 diffuseColor.rgb*=mix(.70,.92,ylSnow);
 #endif
 vec3 ylRelief=mix(ylGrassNR,ylPhoto,ylRubble);
`;

export async function fitScans(T,material,low,wet,habitat){
 const [turf,turfNR,cliff,cliffNR,scree]=await Promise.all([
  terrainTile(T,'regions/bayin-albedo.webp'),terrainTile(T,'regions/bayin-relief.webp',false),
  terrainTile(T,'regions/bedrock-albedo.webp'),terrainTile(T,'regions/desert2-relief.webp',false),
  low?null:terrainTile(T,'regions/bayin-aerial-terrain.webp'),habitat
 ]);
 // Three's material properties do not enumerate samplers introduced by
 // onBeforeCompile. Release their ImageBitmaps when this world retires.
 const release=()=>{
  material.removeEventListener('dispose',release);
  for(const tile of [turf,turfNR,cliff,cliffNR,scree,material.userData.yunlingCanopy])tile?.dispose();
 };
 material.addEventListener('dispose',release);
 material.userData.vergeScan={map:cliff,neutral:.312,scale:.136};
 material.defines={...(low?{}:{YL_MACRO:1}),...(wet?{YL_RAIN:1}:{})};
 material.customProgramCacheKey=()=>'yunling/snow-trough';
 material.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{ylCanopy:{value:material.userData.yunlingCanopy},ylTurf:{value:turf},ylTurfNR:{value:turfNR},ylRock:{value:cliff},ylRockNR:{value:cliffNR},ylScree:{value:scree}});
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
   attribute vec4 watershed;
   varying vec3 ylPosition,ylNormal;
   varying vec4 ylHab;`).replace('#include <begin_vertex>',`#include <begin_vertex>
   ylPosition=position;ylNormal=normal;ylHab=watershed;`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+declaration)
   .replace('#include <color_fragment>','#include <color_fragment>\n'+surface)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=mix(.91,clamp(ylRelief.b,.48,1.),ylGain);
     #ifdef YL_RAIN
      roughnessFactor*=.82;
     #endif`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     vec2 ylXY=(ylRelief.xy-.5)*ylGain*(1.-.7*ylSnow);
     vec3 ylSlope=vec3(ylXY.x,0.,ylXY.y)*ylW.y+vec3(0.,ylXY.y,ylXY.x)*ylW.x+vec3(ylXY.x,ylXY.y,0.)*ylW.z;
     normal=normalize(normal+mat3(viewMatrix)*ylSlope*1.51);`);
 };
 material.needsUpdate=true;
}
