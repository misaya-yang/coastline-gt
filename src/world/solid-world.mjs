import {createSolidGrid} from './solid-grid.mjs';
import {collectPoles} from './solid-poles.mjs';
import {collectRocks} from './solid-rocks.mjs';
import {collectStructures,portApronSurface} from './solid-structures.mjs';
import {collectTrunks} from './solid-trunks.mjs';

// Build once per course after streamed geometry and authored transforms
// have arrived. Drivers (including rivals and later vehicle changes) read
// the same immutable footprints. Neither camera visibility nor weather is
// an input to contact detection.
export function installWorldSolids(T,track,terrain){
 if(track.worldSolids)return track.worldSolids;
 const index=createSolidGrid(track);
 // The ski valley includes a second, displaced cover mesh. Only the
 // successfully installed tiles supply its surface. Keep the authored
 // grade intact for all generators and on-road tyre contact.
 const base=terrain.renderedGroundY??terrain.groundY;
 for(const root of [track.root,terrain.group])root?.updateWorldMatrix(true,true);
 const surface=track.circuitId==='city'?portApronSurface(T,terrain.group,base,index):base?.contactSurface??base;
 const world={group:terrain.group,renderedGroundY:surface};
 collectTrunks(T,track,world,index);
 collectPoles(T,track,world,index);
 collectStructures(T,track,world,index);
 collectRocks(T,track,world,index);
 if(surface)track.groundY=surface;
 track.worldSolids=index;
 return index;
}
