import {forgedWheel,laminatedGlazing,layeredEnamel,opticalMaterial,tyreRubber} from '../optical-materials.mjs';

export function finishR8(m){
 m.reverse.color.setHex(0x988f87);m.reverse.roughness=.27;m.reverse.metalness=.28;
 // The yellow panel is pigmented lacquer. Only the mica below its polished
 // face carries metallic response. The black sideblade is woven composite.
 m.coat.color.setHex(0xde9b28);
 layeredEnamel(m.coat,'r8-yellow',{
  metal:.21,rough:.347,gloss:.111,coat:.94,flop:[1.057,.974,.91],
  peel:.000103,skyKnee:.39,skySpread:1.04,sillDust:.22
 });
 laminatedGlazing(m.glass,'r8-clear-tint',{color:0x2b3d43,opacity:.154,rough:.072,weathering:.000075});

 m.blade.color.setHex(0x333536);
 m.blade.metalness=.18;
 m.blade.roughness=.35;
 m.blade.clearcoat=.78;
 m.blade.clearcoatRoughness=.166;
 m.blade.envMapIntensity=.96;
 opticalMaterial(m.blade,'r8-carbon-sigma',{
  map_fragment:`
   // Sideblade cloth is laid against the side, longitudinal axis first.
   // As the ~3-mm weave undersamples, it collapses to even graphite.
   vec2 b=vec2(opticPoint.z+.11*opticPoint.y,opticPoint.y-.09*opticPoint.z)/.0038;
   vec2 footprint=fwidth(b);
   float weaveFade=1.-smoothstep(.28,.94,max(footprint.x,footprint.y));
   float warp=cos(6.2831853*b.x)*cos(3.141593*(b.x+b.y));
   float weft=cos(6.2831853*b.y)*cos(3.141593*(b.x-b.y));
   float braid=(warp*.52+weft*.48)*weaveFade;
   diffuseColor.rgb*=.94+.187*braid;`,
  roughnessmap_fragment:`roughnessFactor+=.045-.075*braid;`,
  lights_physical_fragment:`
   #ifdef USE_CLEARCOAT
    material.clearcoatRoughness+=.036-.035*braid;
   #endif`
 });

 forgedWheel(m.alloy,'r8-machined-edge',{radius:.32164,shoulder:.785,color:0x929698,finish:.33,satin:.065});
 tyreRubber(m.tyre,'r8-road-rubber',.32164,{dust:[.061,.051,.039],sidewall:.31,patchWidth:.68});
}
