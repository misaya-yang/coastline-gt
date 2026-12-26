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
 float runoff=smoothstep(.38,.82,cavity+.35*shadow+.19*(bed.g-bed.r));
 float ledge=smoothstep(.32,.80,n.y+.30*(joint-luma));
 float growth=clamp(.80*runoff+.47*ledge*(1.-runoff),0.,1.);
 vec3 mineral=stone*vec3(.293,.313,.317)*clamp(.43+1.54*joint,.47,1.34);
 // The ash binding the top of each weathered joint warms brown. The
 // underside and the shaded, water-retaining pore grow darker green.
 vec3 rind=vec3(.092,.061,.039)*clamp(.31+2.28*luma,.41,1.74);
 vec3 moss=vec3(.041,.059,.021)*clamp(.48+1.98*luma,.51,1.46);
 vec3 mantle=mix(rind,moss,smoothstep(.26,.75,shadow+.41*runoff));
 return max(vec3(.007),mix(mineral,mantle,growth));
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
 material.customProgramCacheKey=()=>'Haruna-anchored-andesite-v3-'+wet;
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
   float seamSoil=smoothstep(.30,.81,slope.y+.25*(parent.g-parent.b));
   float filmed=smoothstep(.11,.68,.64*seamSoil+.40*(1.-openFace));
   vec3 scoria=parent*mix(vec3(.82,.84,.73),vec3(1.),openFace);
   diffuseColor.rgb=mix(scoria,lava,(.71-.43*filmed)*openFace);
   diffuseColor.rgb*=clamp(.74+dot(parent,vec3(.41,1.90,.31)),.69,1.32)*${wet?'.74':'1.'};
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor*${wet?'.71':'.93'}+.16*(1.-openFace),.43,.96);
  `).replace('#include <aomap_fragment>',`#include <aomap_fragment>
   reflectedLight.indirectDiffuse*=mix(.74,1.,openFace);
  `);
 };
 return material;
}
