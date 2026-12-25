import {cabinSurface,forgedWheel,laminatedGlazing,layeredEnamel,tyreRubber} from '../optical-materials.mjs';

export function finishR35(m){
 // Deep blue pigment remains visible beneath compact, brighter reflections,
 // rather than making the dark chassis bright on its own at night.
 layeredEnamel(m[0],'r35-bayside-blue',{
  metal:.235,rough:.35,gloss:.108,coat:.94,flop:[.89,1.005,1.062],
  peel:.000075,skyKnee:.39,skySpread:1.15
 });
 laminatedGlazing(m[30],'r35-grey-green',{
  color:0x324447,opacity:.181,rough:.081,weathering:.000084,rearDiffusion:.034,specReturn:.49
 });
 m[29].color.setHex(0x474642);
 cabinSurface(m[15],'r35-seat-bolsters',{nap:.11,scale:143});
 cabinSurface(m[29],'r35-seat-microfibre',{nap:.24,scale:189});
 forgedWheel(m[21],'r35-dark-forged',{radius:.36273,shoulder:.72,color:0x555c64,finish:.34,satin:.039});
 tyreRubber(m[48],'r35-satin-rubber',.36273,{dust:[.043,.039,.035],sidewall:.21,patchWidth:.66});
}
