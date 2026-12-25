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
 return max(vec3(.014),stone*vec3(.345,.351,.334)*clamp(.66+1.12*luma,.49,1.5));
}
`;

export function harunaFaceMaterial(source,photo,wet){
 const material=source.clone();
 material.name='Haruna / andesite with ash and lichen in the recesses';
 material.envMapIntensity=wet?.42:.29;
 material.normalScale.setScalar(.71);
 material.aoMapIntensity=.61;
 // The baked CLDG faces carry UV, position and normal only. Default vertex
 // colour would zero out the photo on the baked faces of a Standard material.
 material.vertexColors=false;
 material.customProgramCacheKey=()=>'Haruna-anchored-andesite-v1-'+wet;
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
   vec3 scoria=parent*mix(vec3(.71,.76,.64),vec3(1.),openFace);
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
