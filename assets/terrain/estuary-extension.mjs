import {meridianRoadsideArt} from './port-industrial/works.mjs';
import {readSurvey95} from './survey-relief.mjs';
import {installOuterHeadlands} from './port-industrial/outer-headlands.mjs';
import {lightWorkingQuays} from './port-industrial/quay-light.mjs';
import {growBank} from './port-industrial/embankment.mjs';
import {canLoadCoastal} from './coastal-scans.mjs';
import {assembly} from './port-industrial/geometry.mjs';
import {estuaryMaterials,loadEstuarySurfaces} from './estuary-surfaces.mjs';
import {buildEstuaryDyke} from './estuary-dyke.mjs';
import {buildGrainReach} from './estuary-grain.mjs';
import {buildEstuaryBerths} from './estuary-berths.mjs';
import {buildEstuaryHarbour} from './estuary-harbour.mjs';
import {buildEstuaryYard} from './estuary-yard.mjs';
import {buildWorkingReaches} from './estuary-working-reaches.mjs';
import {buildPortRailAndMaterialsDistricts} from './estuary-rail-and-materials.mjs';
import {buildEastCanal,buildEstuaryPonds,buildEstuaryWorks} from './estuary-works.mjs';
import {buildLaunchApron} from './port-industrial/launch-apron.mjs';
import {installMeridianRenewal} from './port-industrial/renewal.mjs';
import {buildCanalArmour} from './port-industrial/canal-bank.mjs';
import {buildInnerHarbourGround,installInnerHarbour} from './port-industrial/inner-harbour.mjs';

// Start with the port, then allow only a short grace period after the
// working districts are ready. An absent or late DEM uses the coastal profile.
export function startHeadlandSurvey(){
  const abort=new AbortController();
  const survey=readSurvey95('bayin',abort.signal).catch(()=>null);
  return async ()=>{
    let timer;
    const deadline=new Promise(resolve=>{
      timer=setTimeout(()=>{abort.abort();resolve(null);},240);
    });
    try{return await Promise.race([survey,deadline]);}
    finally{clearTimeout(timer);}
  };
}

function clearEnvelope(T,track,bounds,origin,yaw){
  const [x,z]=origin;
  const originRoad=track.project(x,z);
  const outerRadius=Math.hypot(Math.max(Math.abs(bounds.max.x),Math.abs(bounds.min.x)),
    Math.max(Math.abs(bounds.max.z),Math.abs(bounds.min.z)));
  const assured=Math.hypot(x-originRoad.x,z-originRoad.z)-outerRadius;
  if(assured>=track.width+4.4)return assured;
  const cos=Math.cos(yaw),sin=Math.sin(yaw),p=new T.Vector2();
  const width=bounds.max.x-bounds.min.x,depth=bounds.max.z-bounds.min.z;
  const nx=Math.max(1,Math.ceil(width/4)),nz=Math.max(1,Math.ceil(depth/4));
  let clearance=Infinity;
  for(let a=0;a<=nx;a++)for(let b=0;b<=nz;b++){
    p.set(bounds.min.x+width*a/nx,bounds.min.z+depth*b/nz);
    const px=x+cos*p.x+sin*p.y,pz=z-sin*p.x+cos*p.y,road=track.project(px,pz);
    clearance=Math.min(clearance,Math.hypot(px-road.x,pz-road.z));
  }
  return clearance;
}

function fittingBounds(T,node){
  const bounds=new T.Box3();
  for(const mesh of node.children)bounds.union(mesh.geometry.boundingBox);
  return bounds;
}

// PWR1 encodes positions within 32 m of the origin. One local frame per
// half keeps both match planes within 1 mm, including the skew at midspan.
async function installEastLink(T,parent,wet,low,scan){
  const art=meridianRoadsideArt(T,wet,{low,scan});
  const bank=new T.Group();
  bank.name='East Cut / steel bowstring crossing';
  const halves=await Promise.all([-1,1].map(async sign=>{
    const id='east-link-'+(sign===1?'north':'south');
    const [far,near]=await Promise.all([art.load(id+'-far'),low?null:art.load(id+'-near')]);
    const lod=new T.LOD();
    lod.name='East Cut / '+id;
    lod.position.set(843+4.4*sign,16,158+20*sign);
    if(near)lod.addLevel(near,0);
    lod.addLevel(far,near?145:0,.12);
    lod.addLevel(new T.Group(),926,.09);
    return lod;
  }));
  await art.ready;
  bank.add(...halves);
  parent.add(bank);
}

export async function installEstuary(T,parent,{track,groundY,low=false,weather='clear',wind,scan=canLoadCoastal()}){
  if(track.circuitId!=='city'||track.layout!=='grand')return null;
  const group=new T.Group();
  group.name='Meridian Freight Belt / eastern reclaimed shore';
  const materials=estuaryMaterials(T,weather==='rain',wind,low);
  group.apronFinishes=materials;
  const sites=[];
  const stats={sites,skipped:[],scans:0};
  group.userData.estuary=stats;
  const ground=groundY.rendered||groundY;
  function attach(name,origin,yaw,build,{near=134,bridge=false,range=0,shadows=true,silhouette=false,datum}={}){
    const [x,z]=origin,y=datum??ground(x,z);
    if(!Number.isFinite(y))return;
    const make=detail=>{
      const kit=assembly(T,materials,{segments:detail?20:10});
      build(kit,detail,y);
      return kit.finish(name);
    };
    const fitting=make(false),detail=low||silhouette?null:make(true);
    const bounds=fittingBounds(T,fitting);
    if(detail)bounds.union(fittingBounds(T,detail));
    if(bounds.isEmpty())return;
    const gap=bridge?null:clearEnvelope(T,track,bounds,origin,yaw);
    if(gap!==null&&gap<track.width+4.4){
      stats.skipped.push({name,x,z,gap});
      for(const model of [fitting,detail])model?.traverse(o=>o.geometry?.dispose());
      return;
    }
    const lod=new T.LOD();
    lod.name=name;lod.position.set(x,y,z);lod.rotation.y=yaw;
    if(detail)lod.addLevel(detail,0);
    lod.addLevel(fitting,detail?near:0,.10);
    lod.addLevel(new T.Group(),Math.max(range,420,bounds.getSize(new T.Vector3()).length()*1.65+415),.16);
    for(const model of [fitting,detail])for(const mesh of model?.children??[]){
      mesh.castShadow=shadows&&bounds.max.y>.93&&/concrete|sheet|enamel|iron/.test(mesh.name.split(' / ').at(-1));
    }
    group.add(lod);
    sites.push({name,x,y,z,yaw,gap,bridge,span:[bounds.min.toArray(),bounds.max.toArray()]});
  }
  attach.group=group;
  attach.waterMaterial=materials.water;
  attach.reedMaterial=materials.reeds;
  const context={T,place:attach,attach,ground,track,low};
  buildEstuaryYard(context);
  buildEstuaryWorks(context);
  buildEastCanal(context);
  buildCanalArmour(context);
  buildEstuaryPonds(context);
  buildEstuaryDyke(context);
  buildEstuaryHarbour(context);
  const finishSurvey=scan?startHeadlandSurvey():null;
  buildEstuaryBerths(context);
  buildGrainReach(context);
  buildLaunchApron(context);
  buildWorkingReaches(context);
  buildPortRailAndMaterialsDistricts(context);
  buildInnerHarbourGround(context);
  parent.add(group);
  const arch=canLoadCoastal()?installEastLink(T,group,weather==='rain',low,scan)
    .catch(e=>console.warn('East Cut / using the lower viaduct',e)):null;
  const planting=growBank(T,group,track,ground,low).catch(e=>console.warn('Inner dyke trees unavailable',e));
  const renewal=canLoadCoastal()?installMeridianRenewal(T,group,{track,groundY:ground,low,wet:weather==='rain',scan}):null;
  const districts=canLoadCoastal()?installInnerHarbour(T,group,{track,ground,low,wet:weather==='rain',scan,place:attach}):null;
  const manufacturing=canLoadCoastal()?import('./port-campus/index.mjs')
    .then(m=>m.installWorkingDistrict(T,group,{track,groundY:ground,low,wet:weather==='rain',scan}))
    .catch(e=>console.warn('Landward port buildings unavailable',e)):null;
  if(scan&&!low){
    const ranges=await loadEstuarySurfaces(T,materials);
    stats.scans=ranges.filter(v=>v.status==='fulfilled').length;
  }
  await Promise.all([renewal,planting,districts,arch,manufacturing]);
  if(scan&&!low)group.bindQuayGround=lightWorkingQuays(T,group,materials);
  installOuterHeadlands(T,group,low,await finishSurvey?.());
  return group;
}
