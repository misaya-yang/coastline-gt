import {meridianRoadsideArt} from './works.mjs';

export const renewalSites = Object.freeze([
 {id:'hoist',name:'Old quay / freight transfer bank and chain hoist',s:389,d:-30,range:200,shared:true},
 {id:'rail',name:'North freight / wagon bogie workshop',s:1026,d:32,range:254},
 {id:'tide',name:'North flats / tide control house and accumulator tower',s:1527,d:-38,range:330},
 {id:'hull',name:'South shore / launch repair cradle and transfer gantry',s:4286,d:-37,range:320},
 {id:'transit',name:'South return / bonded distribution shed',x:-115,z:-603,yaw:Math.PI+.17,range:503,
  replaces:'Outer industrial lots / split-bay transit shed'},
]);

export function placement(track,site){
 if(site.x!==undefined)return [site.x,site.z,site.yaw];
 const p=track.sample(site.s);
 return [p.x+Math.cos(p.yaw)*site.d,p.z-Math.sin(p.yaw)*site.d,p.yaw-Math.sign(site.d)*Math.PI/2];
}

export function surveyPortFootprint(T,track,ground,models,x,z,yaw){
 const local = new T.Box3().makeEmpty();
 for(const group of models)for(const mesh of group.children)local.union(mesh.geometry.boundingBox);
 return surveyPortBounds(track,ground,local,x,z,yaw);
}

export function surveyPortBounds(track,ground,local,x,z,yaw){
 const sin = Math.sin(yaw),cos = Math.cos(yaw);
 const lerp=(a,b,t)=>a+(b-a)*t;
 let min = Infinity,max = -Infinity,clearance = Infinity;
 for(let a=0;a<=6;a++)for(let b=0;b<=6;b++){
  const u = lerp(local.min.x,local.max.x,a/6),v = lerp(local.min.z,local.max.z,b/6);
  const qx = x+u*cos+v*sin,qz = z-u*sin+v*cos;
  const road = track.project(qx,qz);
  clearance = Math.min(clearance,Math.hypot(road.x-qx,road.z-qz));
  const y = ground(qx,qz);
  min = Math.min(min,y);max = Math.max(max,y);
 }
 return {min,max,clearance,bounds:[local.min.toArray(),local.max.toArray()]};
}

// The procedural estuary batches own their geometry but share materials.
// Leave the hidden surveyed lot in place for diagnostics. Clear both LOD
// levels so a camera-independent sky or reflection pass cannot see it.
export function retireEstuaryLot(lot){
 if(!lot?.isLOD)return;
 lot.visible=false;
 lot.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
 lot.clear();
 lot.levels.length=0;
}

export async function installMeridianRenewal(T,parent,{track,groundY,low=false,wet=false,shared=false,scan=true}){
 const group = new T.Group();
 group.name = 'Port Meridian / district renewal';
 const stats = {sites:[],skipped:[]};
 group.userData.renewal = stats;
 const assets = meridianRoadsideArt(T,wet,{low,scan});
 const plans = renewalSites.filter(site=>!!site.shared===shared);
 await Promise.all(plans.map(async site=>{
  try{
   const far = assets.load(`renewal-${site.id}-far`);
   const near = low ? null : assets.load(`renewal-${site.id}-near`);
   const models = (await Promise.all([far,near])).filter(Boolean);
   const [x,z,yaw] = placement(track,site);
   const surveyData = surveyPortFootprint(T,track,groundY,models,x,z,yaw);
   if(!Number.isFinite(surveyData.min)||surveyData.clearance<track.width+3.2||surveyData.max-surveyData.min>1.02){
    stats.skipped.push({id:site.id,reason:'foundation or road envelope',...surveyData});return;
   }
   const position = new T.Vector3(x,groundY(x,z),z);
   const lod = new T.LOD();
   lod.name = site.name;lod.position.copy(position);lod.rotation.y = yaw;
   for(const model of models)for(const mesh of model.children)if(low)mesh.castShadow = false;
   if(models[1])lod.addLevel(models[1],0);
   lod.addLevel(models[0],models[1]?106:0,.12);
   lod.addLevel(new T.Group(),site.range,.12);
   group.add(lod);
   if(site.replaces){
    const seed = parent.children.find(child=>child.name===site.replaces&&Math.hypot(child.position.x-x,child.position.z-z)<.1);
    retireEstuaryLot(seed);
   }
   stats.sites.push({id:site.id,position:position.toArray(),yaw,levels:lod.levels.length,...surveyData});
  }catch(error){stats.skipped.push({id:site.id,reason:String(error)});}
 }));
 await assets.ready;
 parent.add(group);
 return group;
}
