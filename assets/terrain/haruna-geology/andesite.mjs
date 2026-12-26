// A contact is measured along Y against the drawn terrain, in metres.
// Both the standing rock and the slope use the same world-space parent
// material at that intersection, independent of the scan's own unwrap.
import {coastalTexture} from '../coastal-scans.mjs';

const faces=new WeakMap();
export function harunaStonePhoto(T,scene){
 if(!faces.has(scene))faces.set(scene,coastalTexture(T,'regions/bedrock-albedo.webp',true,true));
 return faces.get(scene);
}

export const parentRock= `
vec3 harunaParent(sampler2D photograph,vec3 p,vec3 n) {
 // On steep surfaces, preserve horizontal joins instead of stretching the
 // ground's duff map. A common dip carries the projection across a contact.
 vec3 uvw=p*.161;
 uvw.y+=.052*uvw.x-.076*uvw.z;
 vec3 w=n*n;
 w*=w;
 w/=max(.0001,w.x+w.y+w.z);
 vec3 stone=texture2D(photograph,uvw.zy+vec2(.81,.14)).rgb*w.x+
            texture2D(photograph,uvw.xz).rgb*w.y+
            texture2D(photograph,uvw.xy+vec2(.31,.72)).rgb*w.z;
 float luma=dot(stone,vec3(.213,.715,.072));
 // Read the same rock photograph at a wider physical scale, in a second
 // oblique frame. Dark inclusions hold moisture and a thinner moss crust.
 // Both UV sets are continuous across the terrain / fitted scan contact.
 vec2 outcrop=vec2(.037*p.x+.031*p.z,.044*p.y-.016*p.z+.022*p.x);
 vec3 bed=texture2D(photograph,outcrop).rgb;
 float joint=dot(bed,vec3(.213,.715,.072));
 float cavity=1.-smoothstep(.125,.316,.47*luma+.53*joint);
 float shadow=smoothstep(-.32,.81,n.y-.54*n.x-.43*n.z);
 float growth=smoothstep(.17,.79,cavity+.45*shadow+.21*(bed.g-bed.r));
 vec3 mineral=stone*vec3(.298,.313,.301)*clamp(.43+1.54*joint,.47,1.34);
 vec3 moss=vec3(.030,.044,.017)*clamp(.48+1.98*luma,.51,1.46);
 return max(vec3(.007),mix(mineral,moss,.73*growth));
}
`;

// Detached scanned blocks expose the same mineral as the intact benches.
// Retain the moss pigment and pores of each scan rather than using the
// dark brown of the source stone as a second, unrelated bedrock.
export function harunaTalusMaterial(material,photo,wet){
 material.name='Haruna / detached andesite and shaded moss';
 material.roughness=wet?.80:.94;
 material.customProgramCacheKey=()=>'Haruna-talus-'+wet;
 material.onBeforeCompile=shader=>{
  shader.uniforms.harunaStone={value:photo};
  const vars='varying vec3 vTalusPosition, vTalusSlope;';
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+vars)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    vTalusPosition=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
    vTalusSlope=inverseTransformDirection(transformedNormal,viewMatrix);
   `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    ${vars}
    uniform highp sampler2D harunaStone;
    ${parentRock}
   `).replace('#include <color_fragment>',`#include <color_fragment>
    vec3 face=normalize(vTalusSlope);
    vec3 bed=harunaParent(harunaStone,vTalusPosition,face);
    float grain=dot(diffuseColor.rgb,vec3(.213,.715,.072));
    float growth=smoothstep(.77,1.29,diffuseColor.g/max(.005,diffuseColor.r));
    vec3 mineral=bed*clamp(.64+6.*grain,.63,1.51);
    vec3 moss=diffuseColor.rgb*vec3(.79,1.05,.72);
    diffuseColor.rgb=mix(mineral,moss,.14+.62*growth)*${wet?'.76':'1.'};
   `);
 };
 return material;
}

export function harunaFaceMaterial(source,photo,wet){
 const material=source.clone();
 material.name='Haruna / andesite with ash and lichen in the recesses';
 material.envMapIntensity=wet?.42:.29;
 material.normalScale.setScalar(.71);
 material.aoMapIntensity=.61;
 // The baked CLDG faces carry UV, position and normal only. Default vertex
 // colour would zero out the photo on the baked faces of a Standard material.
 material.vertexColors=false;
 material.customProgramCacheKey=()=>'Haruna-anchored-andesite-v2-'+wet;
 material.onBeforeCompile=shader=>{
  shader.uniforms.harunaStone={value:photo};
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
  attribute float seam;
  varying vec4 vHarunaRock;
  varying vec3 vHarunaRockNormal;
  `).replace('#include <begin_vertex>',`#include <begin_vertex>
   vHarunaRock=vec4((modelMatrix*vec4(position,1.)).xyz,seam);
   vHarunaRockNormal=mat3(modelMatrix)*normal;
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
  varying vec4 vHarunaRock;
  varying vec3 vHarunaRockNormal;
  uniform highp sampler2D harunaStone;
  ${parentRock}
  `).replace('#include <color_fragment>',`#include <color_fragment>
   vec3 slope=normalize(vHarunaRockNormal);
   vec3 parent=harunaParent(harunaStone,vHarunaRock.xyz,slope);
   float openFace=smoothstep(-.12,.84,vHarunaRock.w);
   float pore=dot(diffuseColor.rgb,vec3(.213,.715,.072));
   vec3 lava=mix(diffuseColor.rgb,vec3(pore),.43)*vec3(.61,.70,.68);
   vec3 scoria=parent*mix(vec3(.66,.72,.57),vec3(1.),openFace);
   diffuseColor.rgb=mix(scoria,lava,.64*openFace);
   diffuseColor.rgb*=clamp(.74+dot(parent,vec3(.41,1.90,.31)),.69,1.32)*${wet?'.74':'1.'};
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor*${wet?'.71':'.93'}+.16*(1.-openFace),.43,.96);
  `).replace('#include <aomap_fragment>',`#include <aomap_fragment>
   reflectedLight.indirectDiffuse*=mix(.74,1.,openFace);
  `);
 };
 return material;
}
