import {rainfall} from './rainfall.mjs';
import {installWaterFilm} from './water-film.mjs';
import {createWheelSpray} from './wheel-spray.mjs';
import {setCanyonPaintRain,setForestPaintRain} from './rain-on-paint.mjs';

// The rain sky, direct key and ground bounce are all authored together in
// scene.mjs. Keep the regular circuit's daylight wet-coat overrides out of
// the pass so they cannot undo the material response of this road.
export function startStorm(T,scene,track,car,{low,resolve,regional=false,stormLight,bankClock,dynamic=false}){
 const film=installWaterFilm(T,track,{low:low||!resolve,regional});
 const canyon=!regional;
 function paint(next){
  if(canyon)setCanyonPaintRain(next,!low);
  if(regional&&track.circuitId==='forest')setForestPaintRain(next);
 }
 paint(car);
 const spray=createWheelSpray(T,scene,track,car,{low,canyon,stormLight});
 const rain=rainfall(T,scene,low,track,{canyon,bankClock,dynamic});
 const stains=new Set();
 if(!regional&&!dynamic)track.root.traverse(o=>{
  const m=o.material;
  if(!m?.isMeshStandardMaterial||stains.has(m)||!/timing paint|gypsum-white paint|stencilled|tar-filled/i.test(o.name))return;
  stains.add(m);m.color.multiplyScalar(.7);m.roughness=Math.min(.53,m.roughness);
 });
 let elapsed=0;
 return {
  prepareCar:paint,
  setCar(next){paint(next);spray.setCar(next);},
  reset(){spray.reset?.();},
  dispose(){film.dispose?.();spray.dispose();},
  get pickup(){return spray.pickup;},
  update(camera,state,dt,calm,driving){
   if(dynamic)elapsed=calm?0:state.weatherTime;
   else if(!calm)elapsed+=dt;
   film.update(elapsed,state);
   rain(camera,state,elapsed,calm);
   spray.update(camera,state,dt,calm||!driving||dynamic&&state.wetness<.002);
  }
 };
}
