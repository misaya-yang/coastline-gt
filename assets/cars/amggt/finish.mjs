import {forgedWheel,laminatedGlazing,layeredEnamel,tyreRubber} from '../optical-materials.mjs';

export function finishAMG(m){
 // The tour's green paint has a warm metallic flop, unlike the solid yellow
 // Audi. Keep the narrow warm evening glint from filling the entire flank.
 layeredEnamel(m.coat,'amg-emerald-metallic',{
  metal:.27,rough:.381,gloss:.118,coat:.86,flop:[1.038,.997,.897],
  peel:.000078,skyKnee:.39,skySpread:1.39,solarSpread:1.79
 });
 laminatedGlazing(m.glass,'amg-neutral-glass',{
  color:0x343c3d,opacity:.35,rough:.118,weathering:.000093,rearDiffusion:.044
 });
 forgedWheel(m.alloy,'amg-smoke-finish',{radius:.33561,shoulder:.72,color:0x75756c,finish:.346,satin:.052});
 tyreRubber(m.tyre,'amg-coated-rubber',.33561,{dust:[.041,.037,.033],sidewall:.26,patchWidth:.72});
}
