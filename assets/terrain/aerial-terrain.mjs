// World dimensions and scene-linear median luminances of the CC0 captures.
// Source and packed file checksums live in regions/AERIAL-SOURCES.json.
import {terrainTile} from './coastal-scans.mjs';

export const aerialTerrain = Object.freeze({
  forest:{span:15,luminance:.12082,relief:.16},
  desert:{span:25,luminance:.13241,relief:.24},
  bayin:{span:50,luminance:.10002,relief:.62},
  alpine:{span:90,luminance:.04310,relief:.32},
});

const aerialCache=new WeakMap();
export function loadAerialTerrain(T,id) {
  let maps=aerialCache.get(T);
  if(!maps){maps=new Map();aerialCache.set(T,maps);}
  if(maps.has(id))return maps.get(id);
  const task=terrainTile(T,'regions/'+id+'-aerial-terrain.webp',true).then(tex=>{
    tex.addEventListener('dispose',()=>{if(maps.get(id)===task)maps.delete(id);});
    tex.anisotropy=8;
    return tex;
  },error=>{
    maps.delete(id);
    throw error;
  });
  maps.set(id,task);
  return task;
}

// Gorge rock uses the same 50 m photograph as the adjoining valley terrain.
// Keep shots looking across the whole valley legible without seven-metre repeats.
export function paintGorgeRocks(mat,scan,face,relief) {
  const surveyedFace=Boolean(face&&relief);
  mat.customProgramCacheKey=()=>surveyedFace?'bayin-canyon-photo-bedding':'bayin-canyon-orthogonal-shale';
  mat.onBeforeCompile=s=>{
    s.uniforms.gorgeScan={value:scan};
    if(surveyedFace){
      s.uniforms.gorgeFace={value:face};
      s.uniforms.gorgeRelief={value:relief};
    }
    s.vertexShader=s.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 gorgeP,gorgeN;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ngorgeP=(modelMatrix*vec4(position,1.)).xyz;gorgeN=mat3(modelMatrix)*normal;');
    s.fragmentShader=s.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec3 gorgeP,gorgeN;uniform sampler2D gorgeScan;
        ${surveyedFace?'uniform sampler2D gorgeFace,gorgeRelief;':''}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 w=pow(abs(normalize(gorgeN)),vec3(4.));w/=max(.001,w.x+w.y+w.z);
        vec3 p=gorgeP*.02;
        vec3 stone=w.x*texture2D(gorgeScan,p.zy+vec2(.29,.81)).rgb+
          w.y*texture2D(gorgeScan,p.xz).rgb+w.z*texture2D(gorgeScan,p.xy+vec2(.61,.15)).rgb;
        float m=dot(stone,vec3(.2126,.7152,.0722));
        float scale=clamp(.35+5.6*m,.43,1.48);
        vec3 mineral=mix(vec3(1.),clamp(stone/max(.022,m),.71,1.22),.33);
        float exposed=1.-smoothstep(.23,.79,abs(normalize(gorgeN).y));
        diffuseColor.rgb*=scale*mineral*mix(vec3(1.),vec3(.87,.79,.70),exposed*.78);
        ${surveyedFace?`
        // Orthogonal world-space projections carry the coarse 50 m face into
        // the centimetre fractures in the second rock scan.
        float faceRange=length(vViewPosition);
        float closeFace=1.-smoothstep(94.,256.,faceRange);
        const mat2 tiltedBed=mat2(.982,.189,-.189,.982);
        vec3 detail=gorgeP*.32;
        vec2 uvX=tiltedBed*detail.zy+vec2(.28,.17);
        vec2 uvY=tiltedBed*detail.xz+vec2(.31,.53);
        vec2 uvZ=tiltedBed*detail.xy+vec2(.71,.09);
        vec3 closeStone=texture2D(gorgeFace,uvX).rgb*w.x+
         texture2D(gorgeFace,uvY).rgb*w.y+texture2D(gorgeFace,uvZ).rgb*w.z;
        float grain=dot(closeStone,vec3(.2126,.7152,.0722));
        diffuseColor.rgb*=mix(1.,mix(.48,1.42,smoothstep(.03,.38,grain)),closeFace*.84);
        `:''}
      `);
    if(surveyedFace)s.fragmentShader=s.fragmentShader
     .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec2 hx=transpose(tiltedBed)*(texture2D(gorgeRelief,uvX).rg*2.-1.);
      vec2 hy=transpose(tiltedBed)*(texture2D(gorgeRelief,uvY).rg*2.-1.);
      vec2 hz=transpose(tiltedBed)*(texture2D(gorgeRelief,uvZ).rg*2.-1.);
      vec3 drop=vec3(0.,hx.y,hx.x)*w.x+vec3(hy.x,0.,hy.y)*w.y+vec3(hz.x,hz.y,0.)*w.z;
      vec3 faceDelta=mat3(viewMatrix)*drop;
      normal=normalize(normal+closeFace*.67*(faceDelta-normal*dot(normal,faceDelta)));`);
  };
  mat.needsUpdate=true;
}

export const aerialTerrainGLSL = `
uniform sampler2D terrainAerial;
uniform vec3 terrainAerialInfo;

vec4 aerialTriplanar(vec3 point, vec3 weights) {
  vec3 p=point/terrainAerialInfo.x;
  // Soft offsets break the periodic corners of the captured field without
  // jumps in the texture-coordinate derivatives used by the mip sampler.
  vec2 offset=vec2(rgNoise(p.xz*.57+vec2(7.9,-1.1)),rgNoise(p.xz*.49+vec2(-2.2,5.8)))*.69;
  #ifdef AERIAL_MOUNTAIN
  // Different axes expose different fractures in the photographed rock.
  // Apply gentle world-space folds before sampling. Their smooth derivatives
  // keep the native mipmap and the albedo and height channels aligned.
  float fold=rgNoise(p.xz*.38+vec2(.38*p.y,-.21*p.y));
  vec3 q=p+vec3(.29*fold+.17*offset.y,.32*(fold-.5)-.16*offset.x,.22*offset.x-.25*offset.y);
  return weights.x*texture2D(terrainAerial,mat2(.67,.742,-.742,.67)*q.zy+offset.yx+vec2(.27,.62))
    +weights.y*texture2D(terrainAerial,mat2(.929,-.37,.37,.929)*q.xz+offset)
    +weights.z*texture2D(terrainAerial,mat2(.88,-.475,.475,.88)*q.xy-offset.yx+vec2(.58,.16));
  #else
  mat2 rotation=mat2(.902,.431,-.431,.902);
  return weights.x*texture2D(terrainAerial,rotation*p.zy+offset+vec2(.27,.62))
    +weights.y*texture2D(terrainAerial,rotation*p.xz+offset)
    +weights.z*texture2D(terrainAerial,rotation*p.xy+offset+vec2(.58,.16));
  #endif
}

vec3 aerialReliefNormal(vec3 base,vec3 viewPoint,float height){
  vec3 deltaX=dFdx(viewPoint),deltaY=dFdy(viewPoint);
  vec3 u=cross(deltaY,base),v=cross(base,deltaX);
  float det=dot(deltaX,u);
  vec3 gradient=sign(det)*(dFdx(height)*u+dFdy(height)*v)/max(abs(det),1e-6);
  // Packed height has finite precision. A steep gradient inferred from one
  // grazing pixel must not show as a bright line across an entire polygon.
  return normalize(base-gradient*inversesqrt(1.+32.*dot(gradient,gradient)));
}
`;
