// Galvanized steel weathers to matte grey. Keep the captured sheet's
// microstructure and use its chroma to locate small areas of transferred oxide.
// Dust and salt are a separate dielectric layer concentrated in the lower fold.
const districts={
 yunling:{zinc:0xa5a9a4,deposit:0x968369,metal:.69,rough:.68,film:[.43,.18,.20,.17],seed:24.63},
 ginestre:{zinc:0xb9b8ae,deposit:0x9c9581,metal:.70,rough:.63,film:[.44,.15,.25,.68],seed:1.23},
 alpine:{zinc:0xbcc2c3,deposit:0xa4a69c,metal:.76,rough:.60,film:[.25,.09,.34,.37],seed:3.64},
 desert:{zinc:0xb6b0a3,deposit:0x9a7856,metal:.69,rough:.65,film:[.69,.14,.16,.08],seed:8.56},
 bayin:{zinc:0xacaea7,deposit:0x968e72,metal:.67,rough:.70,film:[.61,.17,.13,.13],seed:9.45},
 city:{zinc:0xa3adaf,deposit:0x626d70,metal:.73,rough:.59,film:[.39,.22,.31,.83],seed:11.68},
 forest:{zinc:0x7e847e,deposit:0x636858,metal:.64,rough:.78,film:[.53,.24,.16,.19],seed:16.82},
 akina:{zinc:0x7b837d,deposit:0x575d4b,metal:.55,rough:.79,film:[.37,.19,.28,.07],seed:21.71}
};

export function railProperties(id){
 const {zinc,metal,rough}=districts[id];
 return {color:zinc,metalness:metal,roughness:rough,envMapIntensity:id==='akina'?.61:.81};
}
export function finishRails(T,material,id){
 const {deposit,film,seed}=districts[id],old=material.onBeforeCompile,oldKey=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>oldKey+'|galvanized-sheet-3-'+id+'-'+(material.userData.railWear?'scan':'plain');
 material.onBeforeCompile=function(shader,renderer){
  old.call(this,shader,renderer);
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
   // Preserve only relative zinc grain. The replacement base map can come
   // from the surveyed rail hardware and has a warmer incident-light tint.
   float zincGrain=dot(texture2D(map,vMapUv).rgb,vec3(.21,.72,.07));
   diffuseColor.rgb*=clamp(.91+.15*zincGrain,.91,1.03);
  #endif`);
  const wear=this.userData.railWear;
  if(!wear)return;
  Object.assign(shader.uniforms,{
   railSheet:{value:wear},
   railSoil:{value:new T.Color(deposit)},
   railFilm:{value:new Float32Array(film)},
   railSeed:{value:seed}
  });
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute float railRunOrigin; varying float railRun;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nrailRun=railRunOrigin;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying float railRun;
   uniform sampler2D railSheet;
   uniform vec3 railSoil;
   uniform vec4 railFilm;
   uniform float railSeed;
   float railHash(float p){return fract(sin(p*12.9898+78.233)*43758.5453);}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    float station=vMapUv.x/.53;
    float fold=vMapUv.y/.52;
    // Existing seam fasteners are at runStart+5.8 + n*8.4 m. Side and
    // district seed avoid identical replacement panels across the road.
    float panel=(station-abs(railRun)+1.-5.8)/8.4;
    float phase=railSeed+railRun*.213;
    float index=floor(panel);
    float batch=railHash(index+phase);
    float prevBatch=railHash(index-1.+phase);
    float nextBatch=railHash(index+1.+phase);
    float aa=min(.45,max(.0004,fwidth(panel)));
    float edge=fract(panel);
    float batchBlend=mix(mix(.5*(prevBatch+batch),batch,smoothstep(0.,aa,edge)),.5*(batch+nextBatch),smoothstep(1.-aa,1.,edge));
    float renewed=smoothstep(1.-railFilm.z,.98,batchBlend);
    float segment=floor(station/26.);
    float saltCreek=mix(railHash(segment+phase*.52),railHash(segment+1.+phase*.52),smoothstep(0.,1.,fract(station/26.)));
    vec2 sheetUV=vec2(.5*station,.204*fold+.112*sin(station*.081+phase));
    vec4 scan=textureGrad(railSheet,sheetUV+vec2(phase*.37,phase*.29),dFdx(sheetUV),dFdy(sheetUV));
    float lower=1.-smoothstep(.04,.59,fold+.17*(scan.a-.77)+.17*(saltCreek-.4));
    float oxideSites=smoothstep(.057,.156,scan.r-scan.b);
    float filmPocket=smoothstep(.25,.77,saltCreek*.66+scan.a*.34);
    float deposited=lower*railFilm.x*filmPocket*(.72-.34*renewed);
    float oxidation=railFilm.y*oxideSites*(.20+.67*lower)*(.58+.42*filmPocket)*(1.-.89*renewed);
    float fineZinc=dot(scan.rgb,vec3(.21,.72,.07));
    float zincValue=clamp(.94+.45*(fineZinc-.16),.87,1.02)*mix(.91,1.10,renewed);
    // Oxidised rolled steel on the two wooded passes. The measured high
    // frequency value stays visible in the beam instead of saturating white.
    float grainResponse=mix(.45,1.,smoothstep(.64,.80,roughness));
    float spangle=clamp(.85+1.6*(fineZinc-.13),.70,1.19);
    diffuseColor.rgb*=zincValue*mix(1.,spangle,grainResponse);
    diffuseColor.rgb=mix(diffuseColor.rgb,railSoil,deposited);
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.02,.65,.43),oxidation);
    float carbonate=railFilm.w*lower*smoothstep(.49,.91,filmPocket)*(.20-.12*renewed);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.565,.56),carbonate);
    ${id==='akina'?`// Most bends use painted safety white. Individual sections still
    // expose plain zinc. Scratches are concentrated on the two proud folds.
    float paintRun=.82*smoothstep(.13,.39,railHash(floor(station/61.)+phase));
    float matching=smoothstep(.115,.24,batchBlend);
    float bottomDirt=1.-smoothstep(.05,.60,fold+.08*sin(station*.57)+.11*(scan.a-.67));
    float scarring=smoothstep(.05,.16,max(0.,scan.r-scan.b))*smoothstep(.13,.83,bottomDirt+.35);
    float enamel=paintRun*matching*(1.-.77*scarring);
    vec3 agedWhite=vec3(.61,.598,.555)*mix(.56,1.06,renewed+.26);
    agedWhite*=1.-bottomDirt*(.19+.24*filmPocket);
    diffuseColor.rgb=mix(diffuseColor.rgb,agedWhite,enamel);`:''}`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(mix(roughness,roughnessFactor,.24)+.19*(scan.a-.81)+.14*deposited+.10*oxidation+.15*carbonate-.14*renewed,.38,.92);
    ${id==='akina'?'roughnessFactor=mix(roughnessFactor,.61+.17*bottomDirt,enamel);':''}`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=clamp((metalnessFactor+.09*renewed)*(1.-.64*deposited-.68*oxidation-.72*carbonate),.26,.89);
    ${id==='akina'?'metalnessFactor=mix(metalnessFactor,.04,enamel);':''}`);
 };
}
