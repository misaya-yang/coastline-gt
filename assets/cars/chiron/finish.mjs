import {laminatedGlazing,layeredEnamel,tyreRubber} from '../optical-materials.mjs';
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
 laminatedGlazing(m[11],'chiron-laminated-blue',{color:0x344252,opacity:.29,rough:.103,weathering:.00008});
 tyreRubber(m[6],'chiron-road-rubber',.36736,{dust:[.048,.040,.034],sidewall:.21,patchWidth:.75});
}
