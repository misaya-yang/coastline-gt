import {vehicleStream} from '../../cars/geometry-stream.mjs';
import {decodeMeridianWorks,meridianRoadsideArt} from './works.mjs';
import {assembly} from './geometry.mjs';
import {quayContainerVariants,ISO40} from './quay-containers.mjs';
import {canLoadCoastal} from '../coastal-scans.mjs';

// +X is the waterside edge of a berth. The listed positions are in the
// survey datum, not offsets from the moving camera. Old and extended routes
// enter the same west quay but have separate road geometry.
const quarter=Math.PI/2;
const landings=[
 ['West lighterage',-298,-241,Math.PI,2.75],
 ['North grain inlet',399,961,-quarter,2.84],
 ['Canal turning basin',997,-181,0,2.8],
 ['South ore berth',168,-1007,quarter,2.63]
];
const depot=[
 // x, z, bearing, occupied container bays in each stack at ground level.
 [188,500,0,[2,1,3,2,2,0]],[245,542,quarter,[3,1,1,1,2,0]],
 [267,727,0,[2,3,1,1,3,3]],[286,692,0,[1,2,2,2,3,0]],
 [444,930,quarter,[2,3,2,1,2,3]],[636,-542,0,[1,2,1,3,1,2]],
 [224,-980,quarter,[2,3,2,2,3,1]],[230,-930,quarter,[1,1,2,0,1,2]]
];
const west=[[-205,-238,quarter,[1,3,3,1,1,2]],[-154,-262,0,[1,2,1,1,0,1]],[-127,-189,quarter,[2,2,1,1,2,1]]];
const bridges=[[1108,'pipes'],[2378,'gallery'],[3430,'pipes'],[3905,'gallery'],[4848,'pipes']];
const steel=0x566162,brick=0x806452,rust=0x725045,cap=0x938f82;
function world({x,z,yaw},u,v){
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return [x+c*u+s*v,z-s*u+c*v];
}
const clearance=(track,x,z)=>{
 const q=track.project(x,z);
 return Math.hypot(x-q.x,z-q.z)-track.width;
};

export function terminalParcels(track,ground){
 const long=track.layout==='grand',sites=[];
 for(const [name,x,z,yaw,deck] of landings.slice(0,long?4:1)){
  const site={name,x,z,yaw,y:deck,kind:'loader'};
  const [bx,bz]=world(site,28,0);
  if(clearance(track,x,z)<42||ground(bx,bz)>-.65)continue;
  sites.push(site,{kind:'lighter',x:bx,z:bz,yaw,y:-.55,name:name+' / barge'});
 }
 for(const [station,kind] of [...(long?bridges:[]),[long?6041:1901,'gallery']]){
  const {x,z,yaw,y}=track.sample(station),site={kind,x,z,yaw,station,name:kind+' / '+station};
  const pad=[];
  for(const u of [-19.3,-15.2,15.2,19.3])for(const v of [-2.4,2.4])pad.push(ground(...world(site,u,v)));
  // Keep at least seven metres beneath the loaded lower chord. A transfer
  // tower's four caissons continue down to 4.7 m below its local datum.
  site.y=Math.max(y-2.49,Math.max(...pad)-.31);
  if(site.y-Math.min(...pad)>4.34)continue;
  sites.push(site);
 }
 for(const [x,z,yaw,stacks] of [...(long?depot:[]),...west]){
  const site={kind:'rail',x,z,yaw,stacks,name:'Rail apron / '+x};
  const grade=[];
  let safety=Infinity;
  for(const u of [-4.4,4.4])for(let v=-20;v<=20;v+=4){
   const q=world(site,u,v);safety=Math.min(safety,clearance(track,...q));grade.push(ground(...q));
  }
  if(safety<4.7||Math.min(...grade)<1||Math.max(...grade)-Math.min(...grade)>2.6)continue;
  site.y=Math.max(...grade)+.039;
  site.depth=site.y-Math.min(...grade)+.23;
  sites.push(site);
 }
 return sites;
}

function berth(T,site,mats,low,ground){
 const k=assembly(T,mats,{segments:low?7:11});
 const slab=(id,tone,x,y,z,w,h,d)=>k.slab(id,tone,[x,y,z],[w,h,d]);
 const rail=(a,b,w,c=steel)=>k.beam('steel',c,a,b,w);
 // An open finger pier bears on two rows of dolphins, with a separate
 // transfer deck carrying the shore conveyor and the travelling machine.
 for(let j=-4;j<=4;j++){
  const z=j*7.4;
  slab('concrete',j%2?cap:0x9f9987,0,-.52,z,23.6,1.02,7.374);
  for(const x of [-10.91,-5.9,5.9,10.91]){
   slab('concrete',0x777567,x,-3.98,z,1.15,6.54,1.13);
   if(!low&&j<4)rail([x,-3.45,z],[x,-1.05,z+7.4],.32);
  }
  slab('steel',steel,11.87,-1.01,z,.26,1.68,7.37);
  if(j%2===0){
   slab('steel',rust,12.26,-1.88,z,.92,3.27,1.86);
   slab('steel',0x343833,12.8,-1.67,z,.44,2.74,1.88);
   k.round('steel',steel,[10.5,.01,z],[10.5,1.01,z],.29);
   k.round('steel',steel,[10.5,.86,z],[10.5,1.05,z],.45);
   if(Math.abs(j)===2)rail([10.5,.7,z],[23.0,1.28-site.y,1.19*z],.085,rust);
  }
 }
 for(const x of [-5.9,5.9])for(const z of [-20.24,20.24]){
  slab('steel',steel,x,.072,z,.164,.162,26.25);
  slab('steel',brick,x,.309,Math.sign(z)*32.64,.54,.58,.61);
 }
 const edge=site.name==='West lighterage'?31:site.name==='North grain inlet'?27:24;
 const entry=site.name==='North grain inlet'?-20.3:0;
 const y=ground(...world(site,-edge,entry))-site.y;
 for(const sign of [-1,1])for(const z of [entry+sign*4.5,entry+sign*3.8]){
  rail([-11.74,-.52,z],[-edge,y-.51,z],.46);
  rail([-11.74,.84,z],[-edge,y+.84,z],.078);
  for(let i=0;i<=5;i++)rail([-11.74-(edge-11.74)*i/5,y*i/5,z],[-11.74-(edge-11.74)*i/5,y*i/5+.84,z],.064);
 }
 const span=edge-11.70;
 k.slab('concrete',cap,[-11.7-span*.5,y*.5-.27,entry],[Math.hypot(span,y)+.22,.61,9.42],
  [0,0,-Math.atan2(y,span)]);
 for(const z of [-20.3,19.3]){
  for(const sign of [-1,1])k.beam('steel',0xc9c1a2,[10.55,.24,z],[23,-1.41,z+sign*2.28],.083);
 }
 return k.finish('Meridian / piled loading berth');
}

function marshalling(T,site,mats,low){
 const k=assembly(T,mats,{segments:low?6:9}),bins=new Map();
 const models=quayContainerVariants(T,false),pose=new T.Object3D();
 const slab=(kind,tone,x,y,z,w,h,d)=>k.slab(kind,tone,[x,y,z],[w,h,d]);
 for(let i=0;i<6;i++)slab('concrete',i%2?0x949183:0x918b7f,0,-site.depth*.5,(i-2.5)*6.64,9.3,site.depth,6.625);
 for(const x of [-.7175,.7175])slab('steel',rust,x+2.78,.174,0,.14,.17,39.7);
 for(let i=0;i<36;i++)slab('steel',brick,2.78,.056,i*1.1-19.3,2.67,.094,.18);
 for(const [slot,h] of site.stacks.entries()){
  const x=slot<3?-2.92:.018,z=(slot%3-1)*12.68;
  if(!h)continue;
  for(const u of [-1.13,1.13])slab('steel',steel,x+u,.11,z,.16,.22,12.16);
  for(let level=0;level<h;level++){
   const kind=Math.abs(Math.round(site.x*.39+site.z*.81)+slot*3+level+(slot%3===2?1:0))%4;
   if(!bins.has(kind))bins.set(kind,[]);
   pose.position.set(x,.23+level*ISO40.height,z);
   pose.rotation.y=(slot+level)%3===0?Math.PI:0;pose.updateMatrix();
   bins.get(kind).push(pose.matrix.clone());
  }
 }
 const yard=k.finish('Meridian / rail cassette and stack lanes');
 for(const [kind,items] of bins){
  for(const {g,mat} of models[kind].parts){
   const m=new T.InstancedMesh(g,mat,items.length);
   items.forEach((M,i)=>m.setMatrixAt(i,M));
   m.name='Meridian / landed dry boxes';m.castShadow=!low;m.receiveShadow=true;
   m.computeBoundingSphere();yard.add(m);
  }
 }
 return yard;
}

export async function installBulkTerminals(T,parent,track,ground,{wet,low,loadTextures}){
 if(!canLoadCoastal())return;
 const group=new T.Group(),sites=terminalParcels(track,ground);
 group.name='Meridian / grain, ore and coastwise transfers';
 group.userData.bulkTerminals=sites;
 const art=meridianRoadsideArt(T,wet,{low,scan:loadTextures}),parts=new Map();
 function load(kind,tier){
  const key=kind+'-'+tier;
  if(!parts.has(key)){
   const file=new URL('./works-freight-'+key+'.bin.gz',import.meta.url);
   parts.set(key,vehicleStream(file,700000).then(bytes=>decodeMeridianWorks(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))));
  }
  return parts.get(key);
 }
 function model(site,loaded){
  const object=new T.Group();
  for(const {g,kind} of loaded){
   const m=new T.Mesh(g,art.materials[kind]);
   m.name=site.name+' / '+kind;m.receiveShadow=true;
   m.castShadow=!low&&kind!=='void'&&kind!=='glass';
   object.add(m);
  }
  return object;
 }
 await Promise.all([art.ready,...sites.map(async site=>{
  const {kind,x,y,z,yaw}=site;
  const root=new T.LOD();root.name='Meridian / '+site.name;
  root.position.set(x,y,z);root.rotation.y=yaw;
  if(kind==='rail')root.addLevel(marshalling(T,site,art.materials,low),0);
  else{
   const [far,near]=await Promise.all([load(kind,'far'),low?null:load(kind,'near').catch(()=>null)]);
   if(near)root.addLevel(model(site,near),0);
   root.addLevel(model(site,far),near?134:0,.085);
   if(kind==='loader'){
    const landing=berth(T,site,art.materials,low,ground);
    landing.position.copy(root.position);landing.rotation.y=yaw;
    group.add(landing);
   }
  }
  root.addLevel(new T.Group(),kind==='rail'?(low?275:440):(low?530:865),.08);
  group.add(root);
 })]);
 parent.add(group);
 return group;
}
