import {meridianRoadsideArt} from './works.mjs';
import {plantReserveBanks} from './embankment.mjs';
import {buildRefineryHeaders} from './refinery-heads.mjs';
import {installSlipway,buildSlipRunways} from './slipway.mjs';
import {surveyPortFootprint,retireEstuaryLot} from './renewal.mjs';
import {edgeLine,footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {shippingBox} from '../estuary-yard.mjs';
import {freightLead,transferPortal} from '../estuary-rail-and-materials.mjs';
import {buildTransitBelt,transitBeltBuildings} from './transit-belt.mjs';
import {buildSouthernWard,southWardBuildings} from './southern-ward.mjs';
import {buildWestFreightHarbour,westFreightBuildings} from './west-freight-harbour.mjs';
import {buildReturnDistrict,returnDistrictBuildings} from './city-return-district.mjs';
import {buildEastBasinDistrict,eastBasinBuildings} from './east-basin-district.mjs';
import {buildNorthWard,northWardBuildings} from './north-ward.mjs';
import {buildNorthBasinDistricts,northBasinBuildings} from './north-basins.mjs';
import {buildNorthReturnWard,northReturnBuildings} from './north-return-ward.mjs';

const brick=0x9c826d,concrete=0xa29b85,steel=0x707e75;
const oxide=0x8b674e,road=0x686d64,verge=0x757650;
const cargo=[0x95705b,0x838d7b,0x657a78,0x8e835e];
const quarter=Math.PI/2;

export const innerHarbourBuildings=Object.freeze([
 {id:'reefer-maintenance',kind:'open-workshop',title:'Reefer maintenance hall',point:[624,861],yaw:-.68},
 {id:'inland-consolidation',kind:'quay-store',title:'Inland consolidation depot',point:[655,797],yaw:.82},
 {id:'carrier-break-room',kind:'market-hall',title:'Carrier offices and canteen',point:[801,740],yaw:-quarter},
 {id:'consolidation-dispatch',kind:'open-workshop',title:'Transfer rail and trailer inspection hall',point:[734,723],yaw:-.57},
 {id:'port-authority-release',kind:'quay-store',title:'Old goods release house at the east gate',point:[836,582],yaw:2.64},
 {id:'town-side-goods',kind:'quay-store',title:'Town-side bonded staging house',point:[575,675],yaw:1.25},
 {id:'transfer-terraces',kind:'worker-street',title:'Former railway staff cottages',point:[531,653],yaw:.17},
 {id:'inner-bonded-berth',kind:'quay-store',title:'Old bonded quay shed',point:[967,-154],yaw:-quarter},
 {id:'viaduct-fitter',kind:'open-workshop',title:'Viaduct workshop with open repair bays',point:[936,-197],yaw:-.63},
 {id:'dock-engine-house',kind:'pump-exchange',title:'Dock engine house and compressor room',point:[879,-183],yaw:.31},
 {id:'tank-metering-house',kind:'dispatch',pack:'east-basin',title:'Tank metering and wagon instrumentation hall',
  point:[853,-266],yaw:-1.21,range:715},
 {id:'electric-repair',kind:'pump-exchange',title:'Mercantile electric repair works',point:[564,-511],yaw:quarter},
 {id:'machine-foundry',kind:'open-workshop',title:'Later fabrication hall and court',point:[566,-573],yaw:1.36},
 {id:'parts-warehouse',kind:'quay-store',title:'Reclaimed goods and stores',point:[546,-656],yaw:quarter},
 {id:'dock-court-market',kind:'market-hall',title:'South dyke market house',point:[-69,-691],yaw:.31},
 {id:'western-workers-homes',kind:'worker-street',title:'West steps and workers row',point:[-170,-691],yaw:-.21},
 {id:'pond-workers-homes',kind:'worker-street',title:'Pond gardens and workers row',point:[-137,-685],yaw:.32},
 {id:'south-workers-homes',kind:'worker-street',title:'Cottages by the shipyard gate',point:[16,-698],yaw:2.96},
 {id:'civic-return',kind:'market-hall',title:'Old return street hall',point:[72,-688],yaw:2.67},
 ...transitBeltBuildings,
 ...southWardBuildings,
 ...westFreightBuildings,
 ...returnDistrictBuildings,
 ...eastBasinBuildings,
 ...northWardBuildings,
 ...northBasinBuildings,
 ...northReturnBuildings
]);

export const innerHarbourPack=plan=>`${plan.pack??'inner'}-${plan.kind}`;

export async function installInnerHarbour(T,parent,{track,ground,wet=false,low=false,scan=true}){
 const art=meridianRoadsideArt(T,wet,{low,scan});
 const district=new T.Group(),stats={sites:[],skipped:[]};
 district.name='Meridian / working wards and dock streets';
 district.userData.innerHarbour=stats;
 // Publish each finished site through its own combined batch. All instances
 // of one building type share the same decoded mesh buffers and textures.
 const slipway=installSlipway(T,district,art,{track,ground,low});
 await Promise.all(innerHarbourBuildings.map(async plan=>{
  const [x,z]=plan.point;
  try{
   const kind=innerHarbourPack(plan);
   // Never load a close tier for a parcel beyond its switching
   // distance plus camera offset. The distant pack retains open bays.
   const at=track.project(x,z);
   const farOnly=low||Math.hypot(x-at.x,z-at.z)>121;
   const [far,near]=await Promise.all([art.load(kind+'-far'),farOnly?null:art.load(kind+'-near')]);
   const models=near?[far,near]:[far];
   const footprint=surveyPortFootprint(T,track,ground,models,x,z,plan.yaw);
   const {min,max,clearance}=footprint;
   if(!Number.isFinite(min)||min<.72||max-min>1.34||clearance<track.width+4.4){
    stats.skipped.push({id:plan.id,reason:'road envelope or footing grade',...footprint});
    return;
   }
   const lod=new T.LOD();
   lod.name=plan.title;
   lod.position.set(x,max-.10,z);
   lod.rotation.y=plan.yaw;
   // The lighter model contains full-depth wall openings, support bases and
   // the same roof outline. Window bars and hardware are near-only meshes.
   for(const model of models)for(const part of model.children)part.castShadow=!low&&part.castShadow;
   if(near)lod.addLevel(near,0);
   lod.addLevel(far,near?104:0,.14);
   lod.addLevel(new T.Group(),plan.range??475,.15);
   district.add(lod);
   if(plan.replaces){
    const prior=plan.replacesName??'Outer industrial lots / split-bay transit shed';
    const seed=parent.children.find(child=>child.name===prior
      &&Math.hypot(child.position.x-plan.replaces[0],child.position.z-plan.replaces[1])<.1);
    retireEstuaryLot(seed);
   }
   stats.sites.push({id:plan.id,position:lod.position.toArray(),...footprint});
  }catch(error){
   stats.skipped.push({id:plan.id,reason:String(error)});
  }
 }));
 stats.slipway=await slipway;
 await art.ready;
 if(stats.skipped.length)console.warn('Port district placements unavailable',stats.skipped);
 parent.add(district);
 return district;
}

function serviceStreet({place,ground},name,points,{width=8.3,pedestrian=false}={}){
 const heading=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1]);
 const corner=(a,b)=>Math.tan(Math.atan2(Math.sin(a-b),Math.cos(a-b))*.5);
 for(let index=1;index<points.length;index++){
  const a=points[index-1],b=points[index],bearing=heading(a,b);
  const [x0,z0]=a,[x1,z1]=b;
  const length=Math.hypot(x1-x0,z1-z0);
  const origin=[(x0+x1)*.5,(z0+z1)*.5];
  const entry=index>1?corner(heading(points[index-2],a),bearing):0;
  const exit=index<points.length-1?corner(heading(b,points[index+1]),bearing):0;
  place(name,origin,bearing,(k,detail,y)=>{
   const at=localGround(ground,origin,bearing,y),half=width*.5;
   const beginning=-length*.5,end=length*.5;
   const atLift=(x,z,lift)=>{
    const junction=z===beginning?entry:z===end?exit:0;
    const n=z-x*junction;
    return [x,at(x,n)+lift,n];
   };
   for(let z=beginning;z<end-.01;z+=4.9){
    const next=Math.min(end,z+4.9);
    const top=(x,q,lift=.127)=>atLift(x,q,lift);
    const left=top(-half,z),right=top(half,z),left1=top(-half,next),right1=top(half,next);
    const tone=pedestrian?0x9a917f:road;
    k.face('concrete',tone,[left,left1,top(0,next,.18),top(0,z,.18)]);
    k.face('concrete',0x777b6e,[top(0,z,.18),top(0,next,.18),right1,right]);
    for(const x of [-half,half]){
     const side=Math.sign(x);
     k.beam('concrete',concrete,atLift(x,z,.18),atLift(x,next,.18),.30,.39);
     if(pedestrian){
      const far=x+side*1.43;
      const pts=[top(x,z,.21),top(x,next,.21),top(far,next,.20),top(far,z,.20)];
      k.face('concrete',0x98947f,side===1?pts:pts.reverse());
     }
     if(detail&&pedestrian&&Math.round(z*3)%4===0){
      k.slab('iron',steel,[x+side*.22,at(x,z)+.154,z],[.31,.038,.59]);
     }
    }
   }
   // Keep old lane paint in the same pavement batch on all road segments.
   if(!pedestrian)for(let z=beginning+.73;z<end-.42;z+=7.6){
    const n=Math.min(end-.37,z+3.78);
    k.beam('concrete',0xab9e71,atLift(0,z,.207),atLift(0,n,.207),.119,.019);
   }
  },{near:123,range:380,shadows:false});
 }
}

const quayAccess=[[969,-89],[947,-118],[946,-155],[913,-178],[888,-184],[853,-207]];
const northAccess=[[584,867],[615,840],[638,822],[656,773],[629,749],[618,721]];
const northCarrierAccess=[[828,826],[823,779],[808,756],[812,721],[807,691]];
const beltAccess=[[811,746],[778,740],[760,731],[734,702],[704,678],[714,652],[747,632],
 [767,619],[795,608],[814,594],[827,574],[857,552],[890,530],[914,519]];
const townFreightAccess=[[613,745],[615,708],[599,688],[582,656],[553,643],[526,646]];
const releaseAccess=[[639,572],[676,552],[716,531],[749,509],[783,488]];
const repairAccess=[[558,-476],[542,-526],[537,-579],[548,-616],[551,-664]];
const workersAccess=[[-185,-723],[-182,-700],[-152,-695],[-130,-677],[-97,-668],[-80,-677]];
const cottageAccess=[[-80,-677],[-49,-677],[-18,-690],[15,-685],[48,-681],[74,-670]];

function holdingCourt({place,ground},{name,point,yaw,width,length,cargoYard,near=150}){
 place(name,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  const span=width*.5,run=length*.5;
  shoreSlabs(k,at,{left:-span,right:span,start:-run,end:run,light:true});
  edgeLine(k,at,-span+2.15,-run+.34,run-.23,0xaa9c6d);
  for(const v of [-.38,-.12,.18,.37]){
   const z=v*length;
   const x=span-1.6;
   const f=footing(k,at,x,z,.86,1.22,.21);
   k.beam('iron',steel,[x,f-.007,z],[x,f+5.86,z],.152);
   k.beam('iron',steel,[x,f+5.79,z],[x-2.28,f+6.10,z],.087);
   if(detail)k.slab('iron',concrete,[x-2.39,f+6.07,z],[.41,.14,.32]);
  }
  if(cargoYard){
   for(const [i,v] of [-.28,.04,.34].entries())for(const dx of [.11,.26,.40]){
    const x=width*dx,z=length*v+(dx-.26)*3.03;
    const f=footing(k,at,x,z,2.79,12.5,.17);
    shippingBox(k,x,f,z,cargo[(i+Math.round(dx*11))%cargo.length],detail&&dx<.2);
    if(i!==1&&dx>.20)shippingBox(k,x+.04,f+2.591,z-.05,cargo[(i+2)%cargo.length],false);
   }
  }else{
   for(const [j,z] of [-.33,-.07,.24].map(v=>v*length).entries()){
    const x=span*.46,f=footing(k,at,x,z,5.69,9.23,.24);
    for(const u of [-2.83,2.83]){
     k.slab('concrete',concrete,[x,f+.18,z+u],[5.42,.35,.54]);
    }
    for(let i=0;i<5;i++){
     const d=x-1.86+i*.93;
     k.round('iron',i%3===j?oxide:steel,[d,f+.74,z-3.97],[d,f+.74,z+3.97],.39);
    }
    if(detail)for(const u of [-2.08,2.08]){
     k.beam('iron',oxide,[x-2.26,f+1.10,z+u],[x+2.25,f+1.10,z+u],.075,.13);
    }
   }
  }
 },{near,range:505,shadows:false});
}

function dockHeaders({place,ground},point,name,length,yaw){
 place(name,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  const half=length*.5,heights=[3.78,4.51,5.20],w=1.82;
  function pipePos(x,z,h){
   return [x,at(0,z)+h,z];
  }
  for(let z=-half+1.6;z<half;z+=10.5){
   for(const x of [-w,w]){
    const y=footing(k,at,x,z,.82,1.02,.31);
    const end=pipePos(x,z,5.01);
    k.beam('iron',steel,[x,y-.024,z],end,.20,.31);
    k.beam('iron',steel,[x,y+1.94,z],pipePos(x*.52,z,4.55),.109,.171);
   }
   k.beam('iron',oxide,pipePos(-w,z,4.38),pipePos(w,z,4.38),.18,.25);
  }
  for(const [i,h] of heights.entries()){
   const x=(i-1)*.94,r=.37-i*.044;
   for(let z=-half;z<half-.2;z+=7.5){
    const n=Math.min(half,z+7.5);
    k.round('iron',i===1?0xa7a595:steel,pipePos(x,z,h),pipePos(x,n,h),r);
    if(detail)k.round('iron',oxide,pipePos(x,z+.19,h),pipePos(x,z+.245,h),r+.087);
   }
   for(const t of [-1,1]){
    k.round('iron',steel,pipePos(x,t*half,h),pipePos(x,t*(half+1.15),h-.91),r);
    k.round('iron',steel,pipePos(x,t*(half+1.15),h-.91),pipePos(x,t*(half+1.15),.31),r);
   }
  }
 },{near:146,range:520,shadows:false});
}

function transferBench({place,track,ground}){
 const atRoad=(s,d)=>{
  const q=track.sample(s);
  return [q.x+Math.cos(q.yaw)*d,q.z-Math.sin(q.yaw)*d];
 };
 for(let start=2102;start<2282;start+=20){
  const finish=start+20,mid=start+10,origin=atRoad(mid,-16.2),yaw=track.sample(mid).yaw;
  place('North transfer belt / retained inspection walkway above the marshalling loop',origin,yaw,(k,detail,y)=>{
   const c=Math.cos(yaw),sn=Math.sin(yaw);
   const point=(s,d)=>{
    const [worldX,worldZ]=atRoad(s,d),x=worldX-origin[0],z=worldZ-origin[1];
    return [x*c-z*sn,ground(worldX,worldZ)-y,x*sn+z*c];
   };
   const lift=(q,h)=>[q[0],q[1]+h,q[2]];
   const setLevel=(q,h)=>[q[0],h,q[2]];
   const cross=s=>{
    const a=point(s,-12.86),b=point(s,-17.8),c=point(s,-19.66);
    const level=Math.max(track.sample(s).y-y-.24,a[1]+.10);
    return [setLevel(a,level),setLevel(b,level-.12),lift(b,-.17),lift(c,.131),lift(a,-.09)];
   };
   for(let s=start;s<finish-.01;s+=4){
    const n=Math.min(finish,s+4),[a,b,toe,ditch,bed]=cross(s),[an,bn,t2,d2,b2]=cross(n);
    k.face('concrete',0x8f8a77,[b,bn,an,a]);
    k.face('concrete',0x867e69,[b,toe,t2,bn]);
    k.face('concrete',0x756f60,[ditch,d2,t2,toe]);
    k.face('concrete',0x857e6c,[a,an,b2,bed]);
    k.beam('concrete',0x999280,lift(a,.037),lift(an,.037),.25,.19);
    k.beam('concrete',concrete,lift(b,.067),lift(bn,.067),.39,.22);
    k.slab('iron',oxide,lift(b,.19),[.191,.12,.207]);
    k.beam('iron',steel,lift(b,.17),lift(b,1.15),.086,.101);
    k.beam('iron',steel,lift(b,1.13),lift(bn,1.13),.069);
    if(detail)k.beam('iron',steel,lift(b,.6),lift(bn,.6),.052);
   }
  },{near:115,range:374,shadows:false});
 }
}

function northTransferBelt(context){
 const {place,ground}=context;
 serviceStreet(context,'North transfer belt / inside freight distributor',beltAccess,{width:8.6});
 serviceStreet(context,'North transfer belt / bonded west service street',townFreightAccess,{width:10.1});
 serviceStreet(context,'North transfer / outbound works and bonded release road',releaseAccess,{width:9.7});
 transferBench(context);
 // This siding ends behind the waiting line. Freight reaches the downslope
 // floor through the portal and moves east through the inspected-truck lane.
 const interchange=[701,666],axis=-1.09;
 place('North transfer belt / rail-to-trailer apron and shared lifting tracks',interchange,axis,(k,detail,y)=>{
  const at=localGround(ground,interchange,axis,y);
  shoreSlabs(k,at,{left:-13.2,right:15.4,start:-34,end:34,light:true});
  freightLead(k,at,[-6.11,4.69],-33.8,33.6,{
   cars:[[-6.11,-17.08,0],[-6.11,4.63,2],[4.69,22.68,4]],detail
  });
  transferPortal(k,at,{x:-1.11,z:-.36,span:24.1,top:11.8,paint:0x9f8454,truss:true,detail});
  edgeLine(k,at,-10.27,-30.1,30.1,0xb0a27b);
  for(const z of [-24.3,5.45,28.13]){
   const f=footing(k,at,12.4,z,2.57,6.85,.29);
   k.slab('concrete',0x9c9380,[12.4,f+.27,z],[2.49,.50,6.75]);
   k.slab('rubber',0x525951,[11.17,f+.13,z],[.16,.38,4.36]);
   for(const q of [-2.35,2.35])k.round('enamel',oxide,[11.61,f+.31,z+q],[11.61,f+1.15,z+q],.11);
  }
 },{near:140,range:514,shadows:false});

 const trailer=[723,701],bearing=-2.19;
 place('North transfer belt / apron lane to covered inspection stands',trailer,bearing,(k,detail,y)=>{
  const at=localGround(ground,trailer,bearing,y);
  shoreSlabs(k,at,{left:-11.75,right:9.52,start:-26,end:30});
  edgeLine(k,at,-8.15,-23.5,29.7,0xa39b72);
  for(const [i,z] of [-16.3,-2.95,13.1,25.2].entries()){
   const x=5.3,base=footing(k,at,x,z,1.52,1.73,.30),h=at(0,z)+5.14;
   k.beam('iron',steel,[x,base-.01,z],[x,h-.20,z],.32,.37);
   k.beam('iron',oxide,[x,base+1.61,z],[x-3.74,h-.27,z],.13,.21);
   k.beam('iron',steel,[x-5.93,h,z],[x+2.58,h,z],.25,.43);
   const c=i%2?0x849082:0x747e72;
   k.slab('sheet',c,[x-1.48,h+.19,z],[8.47,.19,i===3?7.23:11.32],[0,0,.032]);
   if(i!==1){
    const f=footing(k,at,-5.69,z,2.76,8.81,.17);
    k.slab('concrete',concrete,[-5.69,f+.235,z],[2.71,.47,8.73]);
    for(const u of [-2.43,2.51])k.slab('rubber',0x5d6258,[-4.34,f+.29,z+u],[.114,.29,.38]);
   }
  }
 },{near:151,range:472,shadows:false});

 const receiving=[669.9,653.4],dockYaw=-.16;
 place('North transfer belt / lower weighhouse and covered load checking lanes',receiving,dockYaw,(k,detail,y)=>{
  const at=localGround(ground,receiving,dockYaw,y);
  shoreSlabs(k,at,{left:-7.75,right:9.21,start:-22,end:24,light:true});
  edgeLine(k,at,-4.79,-20.42,22.99,0xaa996f);
  // The taller inspection canopy spans an operable drive-through and
  // stands on a reinforced bench immediately below the road embankment.
  const eave=at(0,1.3)+8.18,positions=[-15.56,-5.43,7.53,18.81];
  for(const z of positions){
   const f=footing(k,at,5.72,z,2.27,1.89,.54);
   k.slab('concrete',concrete,[5.72,f+.53,z],[1.321,1.05,.93]);
   k.beam('iron',steel,[5.72,f+.978,z],[5.72,eave-.07,z],.397,.529);
   k.beam('iron',oxide,[5.72,eave-2.58,z],[2.63,eave-.17,z],.190,.27);
   const left=footing(k,at,-4.85,z,1.47,1.53,.40);
   k.slab('iron',oxide,[-4.85,left+.08,z],[.63,.17,.70]);
   k.beam('iron',steel,[-4.85,left+.16,z],[-4.85,eave-.30,z],.27,.36);
   k.beam('iron',oxide,[-4.85,eave-1.68,z],[-2.61,eave-.30,z],.131,.19);
   k.beam('iron',steel,[-5.28,eave-.34,z],[7.08,eave-.05,z],.312,.44);
   if(detail)k.beam('iron',concrete,[5.72,eave-1.74,z],[-3.25,eave-.29,z],.105);
  }
  k.slab('sheet',0x748579,[1.02,eave+.063,1.8],[12.89,.225,38.64],[0,0,.031]);
  k.beam('iron',oxide,[-5.43,eave-.36,-17.9],[-5.43,eave-.36,20.7],.33,.41);
  const office=footing(k,at,3.62,-4.82,5.08,10.77,.31);
  k.slab('concrete',0x968774,[3.62,office+2.08,-4.82],[4.91,4.16,10.15]);
  k.slab('sheet',0x848477,[3.62,office+4.23,-4.82],[5.38,.23,10.81]);
  k.slab('glass',0x608076,[1.14,office+2.97,-4.92],[.095,.99,8.42]);
  for(const z of [-17.47,10.65]){
   const f=footing(k,at,-3.04,z,3.29,9.17,.17);
   k.slab('iron',0x787d70,[-3.04,f+.11,z],[3.22,.18,8.97]);
   for(const q of [-3.3,3.3]){
    k.slab('concrete',concrete,[-3.04,f-.03,z+q],[3.45,.36,.66]);
   }
  }
 },{near:140,range:489,shadows:false});

 const release=[694,542],releaseYaw=2.21;
 place('North transfer / outbound wagon inspection and covered bulk lead',release,releaseYaw,(k,detail,y)=>{
  const at=localGround(ground,release,releaseYaw,y);
  shoreSlabs(k,at,{left:-14.5,right:15.9,start:-38,end:40,light:true});
  freightLead(k,at,[-8.1,1.9],-37.9,39.9,{cars:[[-8.1,-10.3,0],[-8.1,6.4,1],[1.9,17.72,3]],detail});
  transferPortal(k,at,{x:-2.11,z:1.08,span:24.1,top:11.75,paint:0x9c885f,detail,truss:true});
  for(const z of [-29.64,-8.39,24.86]){
   const f=footing(k,at,10.57,z,6.1,10.1,.26);
   for(const [i,q] of [-2.6,0,2.6].entries()){
    const x=10.57+q;
    shippingBox(k,x,f,z,cargo[(i+Math.round(z+32))%cargo.length],detail&&i===2);
   }
  }
 },{near:146,range:525,shadows:false});

 for(const [point,yaw,width,length,cargoYard] of [
  [[744,642],.57,29,67,true],[[797,633],1.06,34,62,true],
  [[865,552],2.24,29,52,false],[[910,530],1.63,32,66,true],
  [[586,708],-.36,37,48,false],[[552,689],1.32,34,44,true]
 ]){
  holdingCourt(context,{
   name:cargoYard?'North transfer belt / outbound freight and short dwell':'North transfer belt / gate release and equipment reserve',
   point,yaw,width,length,cargoYard,near:132
  });
 }
}

function quayEdge({place,ground}){
 // The east berth already has a seawall at x 998. This inland bench shapes
 // the edge of its working area while retaining the old tidal wall and bridge.
 const origin=[988.7,-157];
 place('Inner quay / berth coping, handling apron and access steps',origin,0,(k,detail,y)=>{
  const at=localGround(ground,origin,0,y);
  for(let z=-50;z<53;z+=5.41){
   const end=Math.min(z+5.38,53);
   const A=at(3.37,z)+.39,B=at(3.37,end)+.39;
   k.beam('concrete',concrete,[3.37,A,z],[3.37,B,end],1.05,.91);
   k.beam('concrete',0x9a9786,[3.37,A+.51,z],[3.37,B+.51,end],1.19,.21);
   for(const x of [-4.5,-1.7]){
    const a=at(x,z)+.105,b=at(x,end)+.105;
    k.beam('concrete',0x858471,[x,a,z],[x,b,end],2.76,.24);
   }
   if(detail&&Math.floor((z+50)/5.4)%3===0){
    const p=at(1.81,z);
    k.round('iron',steel,[1.81,p-.03,z],[1.81,p+.67,z],.16);
    k.round('iron',oxide,[1.81,p+.61,z],[1.81,p+.81,z],.26);
   }
  }
  for(const z of [-38.1,-10.24,22.8,43.59]){
   const f=footing(k,at,-3.2,z,2.83,5.42,.28);
   for(let a=0;a<4;a++){
    k.slab('concrete',concrete,[-3.20+a*.71,f+.102+.122*a,z],[.722,.23+a*.24,4.77]);
   }
  }
 },{near:151,range:507,shadows:false});
}

function workersGardens({place,ground}){
 for(const [point,yaw,length] of [
  [[-169,-700],-.06,19],[[-137,-696],1.27,22],[[6,-713],.04,30],[[51,-699],.26,26]
 ]){
  place('Dock worker street / planted greens and garden walls',point,yaw,(k,detail,y)=>{
   const at=localGround(ground,point,yaw,y),width=7.1;
   const top=(x,z,lift)=>[x,at(x,z)+lift,z];
   for(let z=-length*.5;z<length*.5-.03;z+=3.41){
    const n=Math.min(length*.5,z+3.4);
    k.face('reeds',verge,[top(-width,z,.17),top(-width,n,.17),top(width,n,.17),top(width,z,.17)]);
    for(const side of [-1,1]){
     const x=side*width;
     k.beam('concrete',brick,top(x,z,.27),top(x,n,.27),.51,.69);
     k.beam('concrete',concrete,top(x,z,.63),top(x,n,.63),.61,.13);
     if(detail&&z<5)k.slab('concrete',brick,top(x,z,.36),[.56,.66,.31]);
    }
    for(const x of [-5.81,5.66]){
     const middle=(z+n)*.5;
     for(let i=0;i<(detail?8:4);i++){
      const off=.53*Math.sin(2.17*i+middle),q=middle+.87*Math.cos(3.13*i);
      k.face('reeds',i%3===0?0x787a4b:0x657444,
       [top(x+off-.048,q,.165),top(x+off+.056,q,.165),top(x+off+.121,q+.08,.26+i*.029)]);
     }
    }
   }
   for(const x of [-4.4,3.4]){
    const z=length*.29,f=footing(k,at,x,z,.66,2.47,.14);
    for(const d of [-.64,.64])k.slab('concrete',concrete,[x,f+.22,z+d],[.43,.44,.23]);
    k.slab('iron',0x807763,[x,f+.49,z],[.60,.18,2.34]);
   }
  },{near:103,range:360,shadows:false});
 }
}

export function buildInnerHarbourGround(context){
 serviceStreet(context,'North inland port / freight distributor between arrival courts',northAccess);
 serviceStreet(context,'North carrier depot / return lorry road',northCarrierAccess);
 northTransferBelt(context);
 serviceStreet(context,'Inner quay / truck distributor and bridge access',quayAccess);
 serviceStreet(context,'Electrical district / repair lane to outer works',repairAccess);
 serviceStreet(context,'South dyke / stepped residential street',workersAccess,{width:6.3,pedestrian:true});
 serviceStreet(context,'South Exchange / workers street and civic return',cottageAccess,{width:6.2,pedestrian:true});
 const courts=[
  {name:'North inland port / staggered mixed load hardstand',point:[667,863],yaw:.12,width:48,length:67,cargoYard:true},
  {name:'North inland port / return truck transfer court',point:[819,693],yaw:-.09,width:33,length:70,cargoYard:true},
  {name:'Inner quay / check and holding pad between bridge and berth',point:[966,-205],yaw:.45,width:26,length:44,cargoYard:true},
  {name:'Inner quay / steel stock and equipment reserve',point:[892,-216],yaw:quarter,width:26,length:43,cargoYard:false},
  {name:'Tank exchange / isolated pump skids and inspection pads',point:[855,-283],yaw:quarter,width:23,length:38,cargoYard:false},
  {name:'Electrical district / quarantine and heavy load hardstand',point:[537,-552],yaw:.10,width:39,length:58,cargoYard:false},
  {name:'Electrical district / outbound mixed repair stores',point:[542,-619],yaw:-.06,width:34,length:44,cargoYard:true}
 ];
 for(const court of courts)holdingCourt(context,court);
 dockHeaders(context,[899,-173],'Inner quay / elevated transfer main from the old pump house',43,1.14);
 dockHeaders(context,[828,-295],'Tank exchange / later manifolds to refinery vessels',33,.08);
 dockHeaders(context,[576,-542],'Electrical district / bridge headers and hose connections',53,.04);
 quayEdge(context);
 workersGardens(context);
 buildTransitBelt(context,serviceStreet);
 buildSouthernWard(context);
 buildSlipRunways(context);
 buildRefineryHeaders(context);
 plantReserveBanks(context);
 buildWestFreightHarbour(context);
 buildReturnDistrict(context);
 buildEastBasinDistrict(context);
 buildNorthWard(context);
 buildNorthBasinDistricts(context);
 buildNorthReturnWard(context);
}
