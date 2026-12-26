import {installHarunaTeahouse} from '../haruna-teahouse.mjs';
import {installHarunaStructures} from '../haruna-architecture/structures.mjs';
import {installHarunaRetaining} from '../haruna-retaining.mjs';
import {mountHarunaMirrors} from '../haruna-mirrors.mjs';

export function planWayside(track,ground){
 function base(key,s,d,width,depth,radius){
  const a=track.sample(s);
  const u=Math.cos(a.yaw),v=-Math.sin(a.yaw),x=a.x+d*u,z=a.z+d*v;
  let support=-Infinity;
  for(const i of [-width,0,width])for(const j of [-depth,0,depth])
   support=Math.max(support,ground(x+i*u-j*v,z+i*v+j*u));
  return {x,z,s,y:support+.105,yaw:a.yaw,key,radius};
 }
 const sites=[base('waterTower',148,-15.2,1.85,4.5,7),
              base('ridgeLookout',901,17.2,2.9,6.1,13),
              base('teaHouse',46,15.9,3.6,3.65,9)];
 const mirrors=track.gutterRanges.map(({id,apex,side})=>({
  station:apex,site:base('Outer mirror '+id,apex,-side*10.23,.09,.09,2.3)
 }));
 return {sites,mirrors,reservations:[...sites,...mirrors.map(m=>m.site)]};
}

export async function installWayside(T,group,{track,index,field,low,wet,plan,landmarks}){
 const {sites,mirrors}=plan,ground=field.ground;
 for(const site of sites)landmarks[site.key]=site;
 const facing=mountHarunaMirrors(T,group,track,mirrors,low);
 const datum={near:(x,z)=>({d:track.width+index(x,z).d})};
 const banks=installHarunaRetaining(T,group,{track,groundY:ground,datum});
 const shop=installHarunaTeahouse(T,group,sites[2],ground,{low,day:track.day});
 const bridge=await installHarunaStructures(T,group,{track,ground,sites,wet,low});
 await Promise.all([shop.ready,bridge?.ready,banks.ready]);
 return camera=>{
  shop.group.visible=shop.group.position.distanceToSquared(camera.position)<320*320;
  bridge?.update(camera);banks.update(camera);facing.update(camera);
 };
}
