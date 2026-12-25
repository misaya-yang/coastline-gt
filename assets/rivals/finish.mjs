// High grade near-opponent finishes. Keep the same baked triangles and draws
// as the low grade and apply the original optical layouts in donor metres.
import {finishTailOptics} from '../cars/tail-optics.mjs';

const originalScale={
 '930':[.8805575,.9070834,.9333,.000015],
 amggt:[.7999427,.8460117,.8952195,-.001105],
 chiron:[.8364037,.864824,.8942758,.0006757],
 f40:[.808649,.8519615,.8982316,0],
 gt3:[.9179256,.9054971,.8930939,-.0000007],
 gtr:[.8188813,.8294599,.8400614,.0000029],
 r8:[.8301404,.8733056,.9164859,0],
 svj:[.8252381,.8210646,.8169037,0]
};

const boards={
 '930':{path:new URL('../cars/registration/930.webp',import.meta.url),width:.31,height:.098,y:.371,z:-2.157},
 amggt:{path:new URL('../cars/registration/amggt.webp',import.meta.url),width:.28,height:.093,y:.475,z:-2.18},
 chiron:{path:new URL('../cars/registration/chiron.webp',import.meta.url),width:.32,height:.105,y:.561,z:-1.950},
 gt3:{path:new URL('../cars/registration/gt3.webp',import.meta.url),width:.300,height:.104,y:.516,z:-2.20},
 gtr:{path:new URL('./gtr-registration.webp',import.meta.url),width:.420,height:.097,y:.571,z:-2.248},
 r8:{path:new URL('../cars/registration/r8.webp',import.meta.url),width:.343,height:.101,y:.584,z:-1.978},
 svj:{path:new URL('../cars/registration/svj.webp',import.meta.url),width:.276,height:.093,y:.646,z:-1.99}
};
const atlasCache=new WeakMap();
const shadeCache=new WeakMap();
function atlas(T,id,spec){
 if(!atlasCache.has(T))atlasCache.set(T,new Map());
 const models=atlasCache.get(T);
 if(!models.has(id)){
  const blank=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);blank.needsUpdate=true;
  const image={value:blank},active={value:0};
  if(typeof Image==='function'&&typeof globalThis.document?.createElementNS==='function'){
   new T.TextureLoader().load(spec.path.href,t=>{
    t.name=id+' / rival trim registration';
    t.colorSpace=T.SRGBColorSpace;
    t.anisotropy=4;
    image.value=t;active.value=1;blank.dispose();
   },undefined,()=>{});
  }
  models.set(id,{image,active});
 }
 return models.get(id);
}

function install(material,key,body){
 const previous=material.onBeforeCompile;
 const cache=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>cache+'|rival-finish:'+key;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  body(shader);
 };
}

export function refineRivalEnamel(material,id){
 material.envMapIntensity=id==='f40'?.77:.81;
 material.clearcoat=.72;
 material.specularIntensity=.84;
 material.clearcoatRoughness=id==='gtr'?.171:.149;
 install(material,'enamel-'+id,shader=>{
  shader.fragmentShader=shader.fragmentShader
   .replace('metalnessFactor=clamp(vSurfaceMR.x,0.0,1.0);',
    `metalnessFactor=clamp(vSurfaceMR.x*${id==='f40'?'.09':'.79'},0.0,.54);`)
   .replace('roughnessFactor=clamp(vSurfaceMR.y,0.055,1.0);',
    `roughnessFactor=clamp(vSurfaceMR.y + ${id==='gtr'?'.072':'.044'},.28,.88);`);
 });
}

export function refineRivalWheel(material){
 material.envMapIntensity=.77;
 install(material,'rotating-machined-alu',shader=>{
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 rivalWheel;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nrivalWheel=position;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec3 rivalWheel;')
   .replace('#include <color_fragment>',`#include <color_fragment>
     float r=length(rivalWheel.yz);
     float alloy=smoothstep(.27,.51,vSurfaceMR.x);
     float barrel=1.-smoothstep(.039,.133,abs(rivalWheel.x));
     float bead=smoothstep(.214,.277,r)*(1.-smoothstep(.279,.322,r));
     diffuseColor.rgb*=1.+alloy*(.09*bead-.27*barrel-.055);`)
   .replace('roughnessFactor=clamp(vSurfaceMR.y,0.055,1.0);',
     'roughnessFactor=clamp(vSurfaceMR.y+alloy*(.093+.16*barrel-.035*bead),.29,1.);')
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
     reflectedLight.indirectSpecular*=1.-alloy*(.13+.28*barrel);
   `);
 });
}

export function refineRivalGlazing(material){
 material.envMapIntensity=.87;
 material.clearcoatRoughness=.105;
 install(material,'glazing',shader=>{
  shader.fragmentShader=shader.fragmentShader
   .replace('metalnessFactor=clamp(vSurfaceMR.x,0.0,1.0);','metalnessFactor=min(.095,vSurfaceMR.x*.32);')
   .replace('roughnessFactor=clamp(vSurfaceMR.y,0.055,1.0);','roughnessFactor=clamp(vSurfaceMR.y*.68,.10,.28);');
 });
}

export function refineRivalBrake(material, id){
 if(['r8','gt3','amggt','chiron'].includes(id)){
  finishTailOptics(material,id);
  install(material,'lens-fit-'+id,shader=>{
   const [x,y,z,dz]=originalScale[id];
   shader.vertexShader=shader.vertexShader.replace('coastlineOpticalPoint = position;',
    `coastlineOpticalPoint = (position - vec3(0.,0.,${dz})) / vec3(${x},${y},${z});`);
  });
 }
}

export function markRivalTrim(T,material,id){
 material.envMapIntensity=.81;
 const plaque=boards[id];
 if(!plaque)return;
 const meters=originalScale[id];
 const [x,y,z,dz]=meters;
 const {image,active}=atlas(T,id,plaque);
 install(material,'registration-'+id,shader=>{
  shader.uniforms.rivalPlate=image;
  shader.uniforms.rivalPlateReady=active;
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 pRivalPlate;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    pRivalPlate=(position-vec3(0.,0.,${dz}))/vec3(${x},${y},${z});`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
    uniform sampler2D rivalPlate;
    uniform float rivalPlateReady;
    varying vec3 pRivalPlate;`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    // Project onto the existing homologated plate recess on the back end.
    // Brake and body surfaces live in separate batches and keep their finish.
    vec2 panel=vec2(.5-pRivalPlate.x/${plaque.width},.5+(pRivalPlate.y-${plaque.y})/${plaque.height});
    bool panelHit = pRivalPlate.z<${plaque.z} && all(lessThan(abs(panel-.5),vec2(.499)));
    if(panelHit&&rivalPlateReady>.5)diffuseColor.rgb=texture2D(rivalPlate,panel).rgb;
   `);
  if(id==='chiron'||id==='svj'){
   // Carbon and composite on the engine deck have no polished metal behind
   // the coat. Keep the separate Chiron C-line and the SVJ light surrounds.
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
      float rearDeck=(1.-smoothstep(.54,.70,abs(pRivalPlate.x)))*
                     smoothstep(.73,.92,pRivalPlate.y)*
                     (1.-smoothstep(-.78,-.59,pRivalPlate.z));
      diffuseColor.rgb*=1.-.36*rearDeck;`)
    .replace('roughnessFactor=clamp(vSurfaceMR.y,0.055,1.0);',
             'roughnessFactor=clamp(vSurfaceMR.y+.18*rearDeck,.11,1.);')
    .replace('metalnessFactor=clamp(vSurfaceMR.x,0.0,1.0);',
             'metalnessFactor=clamp(vSurfaceMR.x*(1.-.57*rearDeck),0.,1.);');
  }
 });
}

// Contact transmittance in underbody coordinates. Existing shadow geometry
// and draw call are shared. The tyre lobes follow each donor's measured stance.
export function rivalContactFinish(T,id,axle,original){
 if(!shadeCache.has(T))shadeCache.set(T,new Map());
 const variants=shadeCache.get(T);
 if(!variants.has(id)){
  const w=64,h=80,rgba=new Uint8Array(w*h*4);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const x=((i+.5)/w-.5)*2.9,z=((j+.5)/h-.5)*5.3;
   let opacity=.45*Math.exp(-1.17*((x/.71)**4+(z/1.81)**6));
   for(const [offset,r,station] of axle){
    const lateral=(Math.abs(x)-offset)/(.105 + r*.095),along=(z-station)/(.132+r*.18);
    opacity+=.46*Math.exp(-lateral*lateral-along*along);
   }
   rgba[(j*w+i)*4+3]=Math.round(255*Math.min(.86,opacity));
  }
  const map=new T.DataTexture(rgba,w,h);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  const material=original.clone();
  material.map=map;
  material.name=id+' / four tyre contact shadows';
  variants.set(id,material);
 }
 return variants.get(id);
}
