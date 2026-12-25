import {cabinSurface,laminatedGlazing,layeredEnamel,tyreRubber} from '../optical-materials.mjs';
import {prePregCarbon} from '../surface-finish.mjs';

export function finishChiron(m){
 // The polished C line separates two lacquered colors. The exposed cloth on
 // the diffuser is a different surface and does not tint the painted panels.
 layeredEnamel(m[0],'chiron-french-blue',{
  metal:.23,rough:.34,gloss:.107,coat:.97,flop:[.90,.98,1.045],
  peel:.000057,skyKnee:.39,skySpread:1.62
 });
 layeredEnamel(m[1],'chiron-atlantic-blue',{
  metal:.16,rough:.35,gloss:.127,coat:.91,flop:[.91,.99,1.09],
  peel:.000079,skyKnee:.29,skySpread:1.81
 });
 m[2].color.setHex(0x282e36);
 m[2].metalness=.18;
 prePregCarbon(m[2],'chiron-blue-graphite',{pitch:.0039,satin:.24});
 m[4].color.setHex(0x50463d);m[4].roughness=.82;m[4].envMapIntensity=.46;
 m[5].color.setHex(0x334459);m[5].roughness=.76;m[5].envMapIntensity=.41;
 cabinSurface(m[4],'chiron-saddle-leather',{nap:.049,scale:157});
 cabinSurface(m[5],'chiron-blue-piping',{nap:.066,scale:177});
 laminatedGlazing(m[11],'chiron-laminated-blue',{
  color:0x293d51,opacity:.161,rough:.066,weathering:.000059,specReturn:.29
 });
 tyreRubber(m[6],'chiron-road-rubber',.36736,{dust:[.048,.040,.034],sidewall:.21,patchWidth:.75});
}
