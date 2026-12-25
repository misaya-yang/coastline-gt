// Original relief stamped into the curved sidewall. The tread and casing
// wear follow wheel space. Contact shading follows the deformed ground patch.
import {finishWheelMetal} from './tyre-hardware.mjs';

const reliefFiles = {
  r8:new URL('./tyre-relief/r8.webp',import.meta.url),
  amggt:new URL('./tyre-relief/amggt.webp',import.meta.url),
  gt3:new URL('./tyre-relief/gt3.webp',import.meta.url),
  chiron:new URL('./tyre-relief/chiron.webp',import.meta.url),
  gtr:new URL('./tyre-relief/gtr.webp',import.meta.url),
  svj:new URL('./tyre-relief/svj.webp',import.meta.url)
};
const atlasesByNamespace = new WeakMap();

function atlas(T, model){
  if(!atlasesByNamespace.has(T)) atlasesByNamespace.set(T,new Map());
  const all=atlasesByNamespace.get(T);
  if(!all.has(model)){
    const placeholder=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);
    placeholder.needsUpdate=true;
    const texture={value:placeholder};
    if(typeof Image==='function'&&typeof document?.createElementNS==='function'){
      new T.TextureLoader().load(reliefFiles[model].href,img=>{
        img.name=model+' / moulded front and rear sidewalls';
        img.wrapS=T.RepeatWrapping;
        img.flipY=false;
        img.anisotropy=4;
        texture.value=img;
        placeholder.dispose();
      },undefined,()=>{});
    }
    all.set(model,texture);
  }
  return all.get(model);
}

const surfaceGLSL = `
  varying vec3 tyreLocal;
  varying vec2 tyreContact;
  uniform sampler2D tyreStamp;
  uniform vec4 tyreShape;
  vec3 reliefNormal(vec3 n,float h){
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 rx=cross(dy,n),ry=cross(n,dx);
    float det=dot(dx,rx);
    return normalize(n*max(abs(det),1.e-9)-sign(det)*(dFdx(h)*rx+dFdy(h)*ry));
  }
`;

export function makeTyreFinish(T, model){
  const byMaterial=new Map();
  const byHardware=new Map();
  return (wheel,corner)=>{
    const original=wheel.material;
    if(!original?.isMeshStandardMaterial) return;
    const box=wheel.geometry.boundingBox;
    const halfWidth=(box.max.x-box.min.x)*.5;
    const centerX=(box.max.x+box.min.x)*.5;
    const shape=new T.Vector4(corner.r,halfWidth,corner.axle==='front'?.5:0,centerX);
    if(!byMaterial.has(original))byMaterial.set(original,new Map());
    const axleFinishes=byMaterial.get(original);
    const key=shape.toArray().map(n=>n.toFixed(4)).join('/');
    if(!axleFinishes.has(key)){
      const material=original.clone();
      const stamped=Boolean(reliefFiles[model]);
      material.roughness=.87;
      material.metalness=0;
      material.envMapIntensity*=.73;
      material.onBeforeCompile=function(shader,renderer){
        original.onBeforeCompile.call(this,shader,renderer);
        const flex=wheel.geometry.hasAttribute('coastWheelIndex');
        if(stamped)shader.uniforms.tyreStamp=atlas(T,model);
        shader.uniforms.tyreShape={value:shape};
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>','#include <common>\nvarying vec3 tyreLocal;\nvarying vec2 tyreContact;')
          .replace('#include <begin_vertex>','#include <begin_vertex>\ntyreLocal=position;')
          .replace('#include <project_vertex>',`
            tyreContact=${flex?'vec2(dot(transformed,coastUp),coastLoad/coastRadius)':
              'vec2((mat3(modelMatrix)*transformed).y,0.)'};
            #include <project_vertex>`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+surfaceGLSL)
          .replace('#include <map_fragment>',`#include <map_fragment>
            vec2 casingRadial=tyreLocal.yz;
            float casingRadius=length(casingRadial)/tyreShape.x;
            float casingAxle=tyreLocal.x-tyreShape.w;
            float casingSection=abs(casingAxle)/tyreShape.y;
            float casingSide=smoothstep(.72,.96,casingSection)*smoothstep(.754,.799,casingRadius)*(1.-smoothstep(.930,.982,casingRadius));
            ${stamped?`
            float casingAtlasY=clamp((casingRadius-.744)/.244,0.,1.);
            float casingAngle=atan(casingRadial.y*sign(casingAxle),casingRadial.x)*.15915494+.5;
            // Explicit longitudinal derivatives cross the angular seam with
            // no jump to the coarsest mip.
            vec2 casingAngleDiff=vec2(dFdx(casingAngle),dFdy(casingAngle));
            casingAngleDiff-=round(casingAngleDiff);
            vec2 casingAtlasUv=vec2(casingAngle,tyreShape.z+.011+.477*casingAtlasY);
            float casingMould=textureGrad(tyreStamp,casingAtlasUv,vec2(casingAngleDiff.x,.477*dFdx(casingAtlasY)),vec2(casingAngleDiff.y,.477*dFdy(casingAtlasY))).r*casingSide;`:
            'float casingMould=0.;'}
            float casingShoulder=smoothstep(.878,.978,casingRadius)*smoothstep(.57,.96,casingSection);
            float casingCap=smoothstep(.915,.991,casingRadius)*(1.-smoothstep(.68,.97,casingSection));
            float casingBead=(smoothstep(.802,.814,casingRadius)-smoothstep(.826,.838,casingRadius))*casingSide;
            vec3 tyreFootprint=fwidth(tyreLocal);
            float casingGrain=sin(dot(tyreLocal,vec3(1059.,282.,509.)))*
              cos(dot(tyreLocal,vec3(385.,711.,-645.)));
            casingGrain*=1.-smoothstep(.51,2.7,length(tyreFootprint)*770.);
            float casingScrub=.5+.5*sin(dot(tyreLocal,vec3(99.,218.,-176.)))*
              cos(dot(tyreLocal,vec3(245.,-172.,229.)));
            casingScrub=mix(casingScrub,.5,smoothstep(.49,2.9,length(tyreFootprint)*232.));
            float casingArch=smoothstep(.19,.93,tyreContact.x/tyreShape.x)*smoothstep(.79,.99,casingRadius);
            float casingInside=(1.-smoothstep(.48,.99,casingSection))*casingArch;
            float casingContactPatch=(1.-smoothstep(-.96,-.73,tyreContact.x/tyreShape.x))*
              smoothstep(.007,.058,tyreContact.y);
            diffuseColor.rgb*=.91+.20*casingMould+.09*casingBead+.09*casingGrain;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.065,.055,.045),
              (.24*casingShoulder+.115*casingCap+.065*casingSide)*(.33+.67*casingScrub));
            diffuseColor.rgb*=1.-.31*casingInside-.15*casingContactPatch*casingCap;
          `)
          .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
            roughnessFactor=clamp(mix(roughnessFactor,.834,.53)+.067*casingShoulder-.095*casingCap+
              .071*casingScrub*casingShoulder-.089*casingMould-.062*casingBead+.057*casingGrain-.026*casingContactPatch*casingCap,.56,.98);`)
          .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
            normal=reliefNormal(normal,.00023*casingMould+.00013*casingBead+
              (.000098*casingShoulder+.000043)*casingGrain+.00017*casingScrub*casingShoulder);`)
          .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
            reflectedLight.indirectSpecular*=1.-.53*casingInside-.40*casingContactPatch;
            reflectedLight.indirectDiffuse*=1.-.28*casingInside-.19*casingContactPatch;`);
      };
      material.customProgramCacheKey=()=>original.customProgramCacheKey()+'|road-tyre/'+Number(stamped);
      axleFinishes.set(key,material);
    }
    wheel.material=axleFinishes.get(key);
    for(const mesh of wheel.parent.children){
      if(mesh===wheel||!mesh.material?.isMeshStandardMaterial)continue;
      const label=mesh.name;
      const type=/disc hat/i.test(label)?'hat':/\b(?:disc|discs|rotor)\b/i.test(label)?'steel':'face';
      const source=mesh.material;
      const metalBox=mesh.geometry.boundingBox;
      const radius=Math.max(Math.abs(metalBox.min.y),Math.abs(metalBox.max.y),.02);
      const width=Math.max(Math.abs(metalBox.min.x),Math.abs(metalBox.max.x),.02);
      if(!byHardware.has(source))byHardware.set(source,new Map());
      const profiles=byHardware.get(source),variant=type+'/'+radius.toFixed(4)+'/'+width.toFixed(4);
      if(!profiles.has(variant)){
        const metal=source.clone();
        metal.customProgramCacheKey=()=>source.customProgramCacheKey();
        metal.onBeforeCompile=function(shader,renderer){source.onBeforeCompile.call(this,shader,renderer);};
        profiles.set(variant,finishWheelMetal(metal,type,radius.toFixed(4),width.toFixed(4)));
      }
      mesh.material=profiles.get(variant);
    }
  };
}
