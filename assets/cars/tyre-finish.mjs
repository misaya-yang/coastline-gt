// Original relief stamped into the curved sidewall. Lettering and lip details
// sample in cylindrical wheel space and rotate with the tread. The atlas is
// only loaded for the selected car, independently of the tyre-flex geometry.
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
  uniform sampler2D tyreStamp;
  uniform vec3 tyreShape;
  vec3 reliefNormal(vec3 n,float h){
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 rx=cross(dy,n),ry=cross(n,dx);
    float det=dot(dx,rx);
    return normalize(n*max(abs(det),1.e-9)-sign(det)*(dFdx(h)*rx+dFdy(h)*ry));
  }
`;

export function makeTyreFinish(T, model){
  if(!reliefFiles[model]) return null;
  const byMaterial=new Map();
  return (wheel,corner)=>{
    const original=wheel.material;
    if(!original?.isMeshStandardMaterial) return;
    const box=wheel.geometry.boundingBox;
    const halfWidth=Math.max(Math.abs(box.min.x),Math.abs(box.max.x));
    const shape=new T.Vector3(corner.r,halfWidth,corner.axle==='front'?.5:0);
    if(!byMaterial.has(original))byMaterial.set(original,new Map());
    const axleFinishes=byMaterial.get(original);
    const key=corner.axle+' '+shape.x.toFixed(4)+' '+shape.y.toFixed(4);
    if(!axleFinishes.has(key)){
      const material=original.clone();
      material.roughness=.82;
      material.metalness=0;
      material.onBeforeCompile=function(shader,renderer){
        original.onBeforeCompile(shader,renderer);
        shader.uniforms.tyreStamp=atlas(T,model);
        shader.uniforms.tyreShape={value:shape};
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>','#include <common>\nvarying vec3 tyreLocal;')
          .replace('#include <begin_vertex>','#include <begin_vertex>\ntyreLocal=position;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+surfaceGLSL)
          .replace('#include <map_fragment>',`#include <map_fragment>
            vec2 radial=tyreLocal.yz;
            float r=length(radial)/tyreShape.x;
            float y=clamp((r-.744)/.244,0.,1.);
            float a=atan(radial.y*sign(tyreLocal.x),radial.x)*.15915494+.5;
            float side=smoothstep(.65,.96,abs(tyreLocal.x)/tyreShape.y)*
                      smoothstep(.754,.799,r)*(1.-smoothstep(.939,.980,r));
            // Explicit longitudinal derivatives cross the angular seam with
            // no jump to the coarsest mip. The atlas edges tile in angle.
            vec2 da=vec2(dFdx(a),dFdy(a));
            da-=round(da);
            vec2 uv=vec2(a,tyreShape.z+.011+.477*y);
            float mould=textureGrad(tyreStamp,uv,vec2(da.x,.477*dFdx(y)),vec2(da.y,.477*dFdy(y))).r*side;
            float shoulder=smoothstep(.89,.989,r);
            float bead=smoothstep(.803,.819,r)*(1.-smoothstep(.83,.848,r))*side;
            float scrub=.5+.5*sin(dot(tyreLocal,vec3(617.,198.,402.)))*cos(dot(tyreLocal,vec3(350.,227.,620.)));
            scrub=mix(scrub,.5,smoothstep(.23,1.2,max(length(dFdx(tyreLocal)),length(dFdy(tyreLocal)))*214.));
            diffuseColor.rgb*=.87+.19*scrub+.22*mould+.09*bead;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.046,.035,.026),shoulder*(.05+.08*scrub));`)
          .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
            roughnessFactor+=.087*shoulder-.145*mould-.040*bead+.070*(scrub-.5);`)
          .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
            normal=reliefNormal(normal,.00029*mould+.00010*bead+.000037*scrub);`);
      };
      material.customProgramCacheKey=()=>original.customProgramCacheKey()+'|molded-tyre';
      axleFinishes.set(key,material);
    }
    wheel.material=axleFinishes.get(key);
  };
}
