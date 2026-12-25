import {workshop} from './fabrication.mjs';

const factories={
 ginestre:async kit=>(await import('./arcade.mjs')).arcade(kit),
 forest:async kit=>(await import('./truss.mjs')).creekTruss(kit),
 desert:async kit=>(await import('./mine.mjs')).mine(kit),
 alpine:async kit=>(await import('./skyways.mjs')).cableway(kit),
 bayin:async kit=>(await import('./skyways.mjs')).transmission(kit),
};

export async function buildGrandPlace(T,terrain,track,{low=false,weather='clear'}={}){
 const fn=factories[track.circuitId];
 if(!fn||track.layout!=='grand')return null;
 const root=new T.Group();
 root.name=track.name+' / long alignment';
 const ground=terrain.renderedGroundY||terrain.groundY;
 const kit=workshop(T,root,{track,low,ground,wet:weather==='rain'});
 const animator=await fn(kit);
 await kit.complete();
 terrain.group.add(root);
 return {root,update:animator?.update};
}
