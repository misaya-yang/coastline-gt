import {canLoadCoastal,coastalTexture} from '../coastal-scans.mjs';

export async function ranchFinishes(T,low,wet){
 const material=(params)=>new T.MeshStandardMaterial({vertexColors:true,envMapIntensity:.47,...params});
 const timber=material({roughness:wet?.86:.92}),
  roof=material({roughness:wet?.74:.87,metalness:.25,envMapIntensity:.72}),
  plaster=material({roughness:wet?.88:.97,side:T.DoubleSide}),
  stone=material({roughness:.95,side:T.DoubleSide}),
  dark=material({roughness:.86}),
  iron=material({roughness:.79,metalness:.34});
 const mats={timber,roof,plaster,stone,dark,iron};
 if(!canLoadCoastal())return {mats};
 const texture=(src,color=true)=>coastalTexture(T,src,color,true).catch(()=>null);
 const [wood,woodNR,tin,lime,rock,soil]=await Promise.all([
  texture('bayin/shelter-timber.webp'),
  low?null:texture('bayin/shelter-timber-surface.webp',false),
  texture('../road/galvanized-wear.webp'),texture('regions/coast2-albedo.webp'),
  texture('regions/desert2-albedo.webp'),texture('path-color.webp')
 ]);
 project(timber,'timber',wood,2,woodNR);
 project(roof,'roof',tin,.53);
 project(plaster,'plaster',lime,.54);
 project(stone,'stone',rock,.51);
 return {mats,soil};
}

function project(mat,kind,scan,scale,relief=null){
 if(!scan)return;
 mat.customProgramCacheKey=()=>`fruita-scan-${kind}-${!!relief}`;
 mat.onBeforeCompile=shader=>{
  shader.uniforms.ranchScan={value:scan};
  if(relief)shader.uniforms.ranchRelief={value:relief};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>',`#include <common>
    varying vec3 vRanchP,vRanchN;
    ${relief?'varying vec3 vRanchX,vRanchZ;':''}`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    vRanchP=position;vRanchN=normal;
    ${relief?'vRanchX=modelMatrix[0].xyz;vRanchZ=modelMatrix[2].xyz;':''}`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec3 vRanchP,vRanchN;uniform sampler2D ranchScan;
    ${relief?'uniform sampler2D ranchRelief;varying vec3 vRanchX,vRanchZ;':''}
    vec4 ranchProjection(sampler2D t,vec3 p,vec3 w){
     return texture2D(t,p.zy+vec2(.34,.68))*w.x +
      texture2D(t,p.xz+vec2(.24,.39))*w.y +
      texture2D(t,p.xy+vec2(.75,.19))*w.z;
    }`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec3 rw=pow(abs(normalize(vRanchN)),vec3(7.));rw/=max(dot(rw,vec3(1.)),.0001);
    vec3 rp=vRanchP*${scale.toFixed(3)};
    vec4 stock=ranchProjection(ranchScan,rp,rw);
    float gray=dot(stock.rgb,vec3(.2126,.7152,.0722));
    ${relief?`
     vec3 rx=texture2D(ranchRelief,rp.zy+vec2(.34,.68)).rgb;
     vec3 ry=texture2D(ranchRelief,rp.xz+vec2(.24,.39)).rgb;
     vec3 rz=texture2D(ranchRelief,rp.xy+vec2(.75,.19)).rgb;
    `:''}
    ${kind==='roof'?`
      float downslope=smoothstep(.52,4.20,abs(vRanchP.x));
      float runoff=smoothstep(.31,.68,.54+.19*sin(vRanchP.z*1.32+vRanchP.x*.39)+
       .13*sin(vRanchP.z*3.65-vRanchP.x*.21));
      float weather=runoff*mix(.13,.74,downslope)*smoothstep(.047,.27,gray);
      diffuseColor.rgb*=mix(.67,1.19,smoothstep(.051,.39,gray));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.27,.81,.63),weather);
     `:kind==='timber'?`
      diffuseColor.rgb*=mix(.60,1.41,smoothstep(.029,.24,gray));
      diffuseColor.rgb*=mix(.62,1.,smoothstep(.1,1.05,vRanchP.y));
      diffuseColor.rgb*=mix(vec3(1.),clamp(stock.rgb/max(gray,.021),.64,1.5),.17);
     `:`
      diffuseColor.rgb*=mix(.68,1.21,smoothstep(.046,.44,gray));
      diffuseColor.rgb*=mix(.63,1.,smoothstep(-.19,1.23,vRanchP.y));
     `}
   `)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    ${relief?'roughnessFactor=mix(roughnessFactor,dot(vec3(rx.b,ry.b,rz.b),rw),.45);':
     kind==='roof'?'roughnessFactor=mix(roughnessFactor,stock.a,.41);':''}
   `);
  if(relief)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec2 sx=rx.rg-.5,sy=ry.rg-.5,sz=rz.rg-.5;
    vec3 nudge=vec3(0.,sx.y,sx.x)*rw.x+vec3(sy.x,0.,sy.y)*rw.y+vec3(sz.x,sz.y,0.)*rw.z;
    vec3 dv=mat3(viewMatrix)*(nudge.x*vRanchX+vec3(0.,nudge.y,0.)+nudge.z*vRanchZ);
    normal=normalize(normal+.41*(dv-normal*dot(normal,dv)));
   `);
 };
 mat.needsUpdate=true;
}
