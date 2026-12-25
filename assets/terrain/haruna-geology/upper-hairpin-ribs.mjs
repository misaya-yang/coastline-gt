import {hairpinRibs} from './upper-hairpin-plan.mjs';
import {mountHarunaLavaFaces} from './east-ribs.mjs';

export function installHarunaHairpinRibs(T,group,ground,material,low){
 return mountHarunaLavaFaces(T,group,ground,material,low,{
  anchors:hairpinRibs,stem:'upper-hairpin-ribs',label:'Haruna upper hairpin / bedded lava escarpment',
 });
}
