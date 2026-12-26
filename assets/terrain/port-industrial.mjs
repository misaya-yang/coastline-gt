import {installRailwayQuarter} from './port-industrial/railway-quarter.mjs';
import {installClassicViaduct} from './port-industrial/classic-viaduct.mjs';
import {grainGallery} from './port-industrial/grain-gallery.mjs';
import {canLoadCoastal} from './coastal-scans.mjs';
import {portConcreteTextures,portSheetTextures,portEnamelTextures} from './region-light.mjs';
import {brickWarehouseService,coldStoreLoading,reachStacker,weighbridge} from './port-industrial/fixtures.mjs';
import {createApronMarks} from './port-industrial/apron-marks.mjs';
import {buildMeridianQuay} from './port-quay.mjs';
import {installMeridianStreets} from './port-exchange.mjs';
import {northRailTransload} from './port-transload.mjs';
import {installMeridianServiceYards} from './port-industrial/service-yards.mjs';
import {buildMeridianMoles} from './port-industrial/mole.mjs';
import {installMeridianHardstand} from './port-industrial/hardstand.mjs';
import {installMeridianWorkingCourts} from './port-industrial/working-courts.mjs';
import {installMeridianRoadside} from './port-industrial/roadside.mjs';
import {installMeridianRenewal} from './port-industrial/renewal.mjs';

// Scene coordinates in metres. The machine is on the independent 1.435 m pier deck.
export const PORT_WORKING_SITES=Object.freeze([
  Object.freeze({kind:'stacker',x:-270.05,z:-109,y:1.435,yaw:-.072,near:68,range:230,pier:true}),
  Object.freeze({kind:'coldStore',x:56.8,z:-320.6,yaw:.038,near:82,range:254}),
  Object.freeze({kind:'scale',x:46.7,z:-234.3,yaw:Math.PI+.09,near:80,range:215}),
  Object.freeze({kind:'brickService',x:-237.65,z:-109.6,yaw:-Math.PI/2,near:66,range:160}),
]);

const factories={stacker:reachStacker,coldStore:coldStoreLoading,scale:weighbridge,brickService:brickWarehouseService};

function finishMaterial(T,name,roughness,metalness,envMapIntensity=.70){
  return new T.MeshStandardMaterial({name,vertexColors:true,roughness,metalness,envMapIntensity});
}

function usePhotographicFinish(material,albedo,packed,neutral,strength){
  material.customProgramCacheKey=()=>`meridian-industry-scan-${neutral}`;
  material.onBeforeCompile=shader=>{
    shader.uniforms.portIndustrialColor={value:albedo};
    shader.uniforms.portIndustrialFinish={value:packed};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
varying vec2 vPortIndustrialUV;
`).replace('#include <begin_vertex>',`#include <begin_vertex>
vPortIndustrialUV=uv;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
varying vec2 vPortIndustrialUV;
uniform sampler2D portIndustrialColor,portIndustrialFinish;
`).replace('#include <color_fragment>',`#include <color_fragment>
vec3 portScan=texture2D(portIndustrialColor,vPortIndustrialUV).rgb;
float portLuma=dot(portScan,vec3(.2126,.7152,.0722));
float portVariation=clamp(sqrt(max(.001,portLuma)/${neutral.toFixed(4)}),.51,1.27);
diffuseColor.rgb*=mix(.96,portVariation,${strength.toFixed(2)});
`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
vec3 portFinish=texture2D(portIndustrialFinish,vPortIndustrialUV).rgb;
roughnessFactor=mix(roughnessFactor,.42+.52*portFinish.b,.61);
`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  vec3 pDx=dFdx(-vViewPosition),pDy=dFdy(-vViewPosition);
  vec2 uvDx=dFdx(vPortIndustrialUV),uvDy=dFdy(vPortIndustrialUV);
  vec3 tDir=cross(pDy,normal)*uvDx.x+cross(normal,pDx)*uvDy.x;
  vec3 bDir=cross(pDy,normal)*uvDx.y+cross(normal,pDx)*uvDy.y;
  float uvHand=uvDx.x*uvDy.y-uvDx.y*uvDy.x<0. ? -1. : 1.;
  float amplitude=.48*(1.-smoothstep(26.,66.,length(vViewPosition)));
  vec2 portNormal=(portFinish.rg*2.-1.)*uvHand*amplitude*inversesqrt(max(.000001,max(dot(tDir,tDir),dot(bDir,bDir))));
  normal=normalize(normal+tDir*portNormal.x+bDir*portNormal.y);
`);
  };
  material.needsUpdate=true;
}

function portMaterials(T){
  const glass=finishMaterial(T,'Meridian / recessed vehicle and booth glass',.23,.28,.87);
  glass.side=T.DoubleSide;
  return {
    paint:finishMaterial(T,'Meridian / painted machinery and loading doors',.66,.19),
    sheet:finishMaterial(T,'Meridian / weathered cold-store cladding',.77,.16,.59),
    concrete:finishMaterial(T,'Meridian / dock concrete and foundations',.84,.01,.46),
    metal:finishMaterial(T,'Meridian / exposed pins and structural steel',.56,.49,.74),
    rubber:finishMaterial(T,'Meridian / dark tyres and dock seals',.88,.015,.40),
    signal:finishMaterial(T,'Meridian / reflector lenses',.33,.05),
    glass,
  };
}

function roadGap(track,x,z){
  if(!track)return Infinity;
  const at=track.sample(track.project(x,z).s);
  return Math.hypot(at.x-x,at.z-z);
}

function clearance(T,track,bounds,site){
  if(!track)return Infinity;
  const cos=Math.cos(site.yaw),sin=Math.sin(site.yaw),margin=new T.Vector2();
  const rows=Math.max(1,Math.ceil((bounds.max.z-bounds.min.z)/3.2));
  const columns=Math.max(1,Math.ceil((bounds.max.x-bounds.min.x)/3.2));
  let nearest=Infinity;
  for(let i=0;i<=columns;i++)for(let j=0;j<=rows;j++){
    margin.set(bounds.min.x+i*(bounds.max.x-bounds.min.x)/columns,bounds.min.z+j*(bounds.max.z-bounds.min.z)/rows);
    const x=site.x+cos*margin.x+sin*margin.y,z=site.z-sin*margin.x+cos*margin.y;
    nearest=Math.min(nearest,roadGap(track,x,z));
  }
  return nearest;
}

function meshMetrics(group){
  let draws=0,triangles=0;
  group.traverse(o=>{if(o.isMesh){draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
  return {draws,triangles};
}

/** Pass the actual rendered apron height function. Reuse a fixed pier datum for wheeled quay assets. */
export function installPortOperations(T,parent,{track,groundY=()=>0,low=false,wet=false,sites=PORT_WORKING_SITES,
  minClearance=(track?.width??7.5)+2.7,loadTextures=canLoadCoastal(),quayReady=true,elevator=null,cooler=null}={}){
  const group=new T.Group();group.name='Port Meridian / operating facilities';
  const stats={installed:[],skipped:[],textureCount:0};group.userData.portOperations=stats;
  const lowMaterials=portMaterials(T),highMaterials=low?lowMaterials:portMaterials(T),placed=[];
  const prepared=new Map();
  for(const input of sites){
    const site={yaw:0,near:76,range:225,...input};
    const factory=factories[site.kind];
    if(!factory||![site.x,site.z,site.yaw,site.near,site.range].every(Number.isFinite)||!(site.range>site.near&&site.near>0)){
      stats.skipped.push({kind:site.kind,reason:'invalid layout'});continue;
    }
    if(site.pier&&!quayReady){stats.skipped.push({kind:site.kind,reason:'pier unavailable'});continue;}
    const y=site.y??groundY(site.x,site.z);
    if(!Number.isFinite(y)){stats.skipped.push({kind:site.kind,reason:'invalid elevation'});continue;}
    if(!prepared.has(site.kind)){
      const replacement=site.kind==='coldStore'&&cooler&&!low?cooler:null;
      const far=replacement??factory(T,lowMaterials,false),detail=low||replacement?null:factory(T,highMaterials,true);
      const bounds=new T.Box3().setFromObject(far);if(detail)bounds.union(new T.Box3().setFromObject(detail));
      prepared.set(site.kind,{far,detail,bounds});
    }
    const {far,detail,bounds}=prepared.get(site.kind);
    const distance=clearance(T,track,bounds,site);
    if(distance<minClearance){stats.skipped.push({kind:site.kind,reason:'route clearance',distance});continue;}
    const node=new T.Group(),farNode=far.clone(),nearNode=detail?.clone();
    node.name=far.name;node.position.set(site.x,y,site.z);node.rotation.y=site.yaw;
    node.add(farNode);if(nearNode){nearNode.visible=false;node.add(nearNode);}
    group.add(node);
    placed.push({node,nearNode,farNode,site});
    stats.installed.push({kind:site.kind,x:site.x,y,z:site.z,yaw:site.yaw,distance,
      bounds:[bounds.min.toArray(),bounds.max.toArray()],far:meshMetrics(far),near:detail&&meshMetrics(detail)});
  }
  // Operating sites are non-indexed, material-batched kits with their
  // own near/far switch. The continuous waterfront uses indexed and
  // instanced meshes and independent visibility ranges.
  const district=new T.Group();district.name='Port Meridian / working waterfront';
  parent.add(district);district.add(group);
  const quay=quayReady&&track&&sites===PORT_WORKING_SITES?buildMeridianQuay(T,track,groundY,{
    low,loadTextures,moored:!!parent.getObjectByName('CC0 / Kestrel / cellular feeder')
  }):null;
  if(quay){
    district.add(quay.group);
    stats.boundaries=quay.edges.map(edge=>edge.userData.portBoundary);
  }
  const moles=quay?buildMeridianMoles(T,district,{low,loadTextures}):null;
  const hardstand=track&&sites===PORT_WORKING_SITES
    ?installMeridianHardstand(T,district,track,groundY,{low,wet,loadTextures})
    :null;
  const courtyards=track&&sites===PORT_WORKING_SITES
    ?installMeridianWorkingCourts(T,district,track,groundY,{low,wet,loadTextures})
    :null;
  const roadside=track&&track.layout!=='grand'&&sites===PORT_WORKING_SITES
    ?installMeridianRoadside(T,district,track,groundY,{low,wet,loadTextures})
    :null;
  const viaduct=track&&track.layout!=='grand'&&sites===PORT_WORKING_SITES&&canLoadCoastal()
    ?installClassicViaduct(T,district,track,{low,wet,loadTextures,groundY})
    :null;
  const gallery=quay&&elevator?grainGallery(T,highMaterials,track,elevator,{low}):null;
  if(gallery){district.add(gallery);stats.elevatorLink=gallery.userData.belt;}
  const streets=track&&sites===PORT_WORKING_SITES
    ?installMeridianStreets(T,district,track,groundY,{low,loadTextures})
    :null;
  if(streets)stats.streets=streets.stats;
  const transload=track&&sites===PORT_WORKING_SITES?northRailTransload(T,track,groundY,{low,loadTextures}):null;
  if(transload){
    district.add(transload);
    stats.railTransload=transload.userData.transload;
  }
  const yards=track&&sites===PORT_WORKING_SITES
    ?installMeridianServiceYards(T,district,track,groundY,{low,loadTextures,quayReady})
    :null;
  if(yards)stats.serviceYards=yards.sites;
  const marks=createApronMarks(T,placed,groundY,low);
  if(marks){group.add(marks);stats.apronMarks={patches:marks.userData.patches,draws:1,triangles:marks.geometry.index.count/3};}
  const railway=track&&sites===PORT_WORKING_SITES&&canLoadCoastal()
    ?installRailwayQuarter(T,district,track,groundY,{low,wet,scan:loadTextures})
    :null;
  const renewal=track&&sites===PORT_WORKING_SITES&&canLoadCoastal()
    ?installMeridianRenewal(T,district,{track,groundY,low,wet,shared:true,scan:loadTextures})
    :null;
  const manufacturing=track&&track.layout!=='grand'&&sites===PORT_WORKING_SITES&&canLoadCoastal()
    ?import('./port-campus/index.mjs').then(m=>m.installWorkingDistrict(T,district,{track,groundY,low,wet,scan:loadTextures}))
      .catch(error=>console.warn('Landward port buildings unavailable',error))
    :null;
  const highMaps=low||!loadTextures||!placed.length?[]:[
    portEnamelTextures(T)
      .then(([color,packed])=>{usePhotographicFinish(highMaterials.paint,color,packed,.0790,.69);stats.textureCount+=2;}),
    portConcreteTextures(T).then(([color,packed])=>{
      usePhotographicFinish(highMaterials.concrete,color,packed,.2620,.72);stats.textureCount+=2;
    }),
    portSheetTextures(T).then(([color,packed])=>{
      usePhotographicFinish(highMaterials.sheet,color,packed,.0396,.72);stats.textureCount+=2;
    }),
  ];
  const ready=Promise.allSettled([...highMaps,streets?.ready,moles?.ready,hardstand?.ready,courtyards?.ready,roadside?.ready,viaduct?.ready,renewal,railway,manufacturing]).then(()=>stats);

  function update(camera){
    if(!camera?.position)return;
    quay?.update(camera.position);
    hardstand?.update(camera.position);
    courtyards?.update(camera.position);
    roadside?.update(camera.position);
    viaduct?.update(camera);
    if(gallery)gallery.visible=camera.position.distanceToSquared(gallery.position)<380*380;
    streets?.update(camera.position);
    yards?.update(camera.position);
    if(transload)transload.visible=(camera.position.x-transload.position.x)**2+(camera.position.z-transload.position.z)**2<245**2;
    for(const {node,nearNode,farNode,site} of placed){
      const dx=camera.position.x-site.x,dz=camera.position.z-site.z,d2=dx*dx+dz*dz;
      node.visible=d2<=site.range**2;
      if(!nearNode)continue;
      const switchAt=site.near+(nearNode.visible?5:-5);
      nearNode.visible=node.visible&&d2<=switchAt**2;
      farNode.visible=!nearNode.visible;
    }
  }
  return {group,district,update,ready,stats};
}
