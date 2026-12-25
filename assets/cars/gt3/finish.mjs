import {forgedWheel,laminatedGlazing,layeredEnamel,tyreRubber} from '../optical-materials.mjs';

export function finishGT3(m){
 // Metallic jade stays distinct from the platinum-satin forged wheels
 // and the textured moulding on the airfoil and diffuser.
 const jade={metal:.23,rough:.365,gloss:.142,coat:.91,flop:[.91,1.055,.96],
  peel:.000133,skyKnee:.255,skySpread:1.66};
 layeredEnamel(m[0],'gt3-jade-shell',jade);
 layeredEnamel(m[6],'gt3-jade-aero',{...jade,gloss:.153,peel:.000155});
 laminatedGlazing(m[5],'gt3-laminated-glass',{
  color:0x303e42,opacity:.29,rough:.107,weathering:.00013,rearDiffusion:.047,solarSpread:3.1
 });
 forgedWheel(m[3],'gt3-satin-platinum',{radius:.342,shoulder:.755,color:0x90918d,finish:.397,satin:.025});
 tyreRubber(m[1],'gt3-road-rubber',.342,{dust:[.058,.051,.044],sidewall:.24,patchWidth:.62});
 m[17].metalness=.12;
 m[17].roughness=.48;
}
