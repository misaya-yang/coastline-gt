// Widely spaced juvenile broadleaf stands in the lower desert washes. The
// full photographed source crowns differ in asymmetry, bole and branch count.
import {mountPlantBatches} from './index.mjs';

import {riverPlantSites} from './river-sites.mjs';
export {riverPlantSites} from './river-sites.mjs';

export async function plantRiver(T,parent,{track,ground,near,low=false}){
 const rows=riverPlantSites({track,ground,near,low});
 return mountPlantBatches(T,parent,rows,{
  file:'geometry-river.json',label:'Red Mesa / riparian broadleaf stands',ranges:{river:237},tiers:{river:65},low
 });
}
