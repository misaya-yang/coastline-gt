// Coastline GT, original North Transfer structures. Local dimensions are
// metres. The weigh lane and ramps use the survey and both vertical curves
// from the actual open road, never the equivalent station along the ring.
import {assembly} from '../port-industrial/geometry.mjs';
import {estuaryMaterials} from '../estuary-surfaces.mjs';
import {localGround,footing} from '../estuary-working-reaches.mjs';

const iron=0x465450, zinc=0x88958e, oxide=0x944e35, yellow=0xd7a54b;
const concrete=0x999583, curb=0xa19a82, teal=0x35615e, ivory=0xc3bea7;
const dark=0x353933, sides=[-1,1];

// The W-beam posts stand in a cast upstand. Carry the loaded concrete
// pavement out to a service walk and down to the lower truck courts.
// The corners of the battered stem extend through the rendered triangles.
function rampWall({k,at,origin,edge,detail},start,end){
 for(const rail of edge.rails){
  const sign=rail.side;
  // The outside retaining wall continues past the collision run. Its
  // flared wing sinks into the existing main embankment before the split.
  // Never carry that wing across the traffic triangle on the inner side.
  const outer=sign===edge.side;
  const from=outer&&start===rail.start?start-26:start;
  const to=outer&&end===rail.end?end+25:end;
  const nx=Math.ceil((to-from)/1.45);
  const section=s=>{
   const v=edge.sample(s), dx=v.x-origin.x, dz=v.z-origin.z;
   const taper=Math.min(1,Math.max(0,rail.start-s,s-rail.end)/24);
   const width=rail.base(s)+.59*taper,top=v.y-origin.y-.213-.53*taper*taper;
   const wing=Math.max(0,Math.min(1,(s-rail.start)/10,(rail.end-s)/10));
   const rim=width+1.12+1.61*wing;
   const P=(d,h)=>[dx+sign*d*Math.cos(v.yaw),h,dz-sign*d*Math.sin(v.yaw)];
   const foot=P(rim+.16,0);
   foot[1]=Math.min(top-.31,at(foot[0],foot[2])-.38);
   return [P(width-.31,top-.31),P(width-.31,top),P(width+.49,top),
     P(width+.49,top-.109),P(rim-.23,top-.14),P(rim-.23,top+.029),
     P(rim+.09,top+.029),P(rim+.09,top-.19),P(rim-.04,top-.20),foot];
  };
  const close=(row,dir)=>{
   const foot=[row[0][0],row[9][1],row[0][2]];
   const cap=points=>k.face('concrete',0x8a8170,dir*sign>0?points:points.reverse());
   cap([foot,row[0],row[8],row[9]]);
   cap([row[0],row[3],row[4],row[8]]);
   cap(row.slice(0,4));cap(row.slice(4,9));
  };
  let a=section(from);
  if(start===rail.start)close(a,1);
  for(let i=1;i<=nx;i++){
   const b=section(from+(to-from)*i/nx);
   const colors=[0x756f66,curb,iron,concrete,0x716952,curb,concrete,iron,i%12<6?0x898678:0x95917b];
   for(let j=0;j<colors.length;j++){
    const pts=[a[j],b[j],b[j+1],a[j+1]];
    k.face('concrete',colors[j],sign>0?pts:pts.reverse());
   }
   if(detail&&i%6===0){
    k.beam('concrete',0x6f6b5c,a[8],a[9],.14,.20);
    k.beam('concrete',0x655f57,a[3],a[4],.024,.03);
   }
   a=b;
  }
  if(end===rail.end)close(a,-1);
 }
}

// The existing refrigeration trunk at [788,778] runs to the cold store.
// Bridge its high-level takeoff to the inspection works, including the
// actual pipe elevation change and the truss's independent bearing bents.
function coolerLink({k,at,detail,origin}){
 const base=6.88;
 for(const x of [-21.7,-13.6,10,23.5]){
  for(const z of sides){
   const f=footing(k,at,x,z,1.03,1.05,.32);
   k.slab('iron',iron,[x,f+.09,z],[.77,.20,.74]);
   k.beam('iron',teal,[x,f+.16,z],[x,base,z],.30,.33);
   k.beam('iron',iron,[x,f+.93,z],[x,base-.22,-z],.11,.15);
  }
  k.slab('iron',teal,[x,base-.19,0],[.63,.42,2.92]);
 }
 for(const side of sides){
  const z=side*1.25;
  for(const h of [base,base+1.95])k.slab('iron',teal,[-1.8,h,z],[52.2,.23,.245]);
  for(let i=0;i<18;i++){
   const x=-27.85+i*2.89;
   k.beam('iron',i%3?zinc:teal,[x,base+(i%2?1.93:0),z],[x+2.89,base+(i%2?0:1.93),z],.13,.16);
   if(detail||i%2===0)k.slab('iron',teal,[x,base+.96,z],[.115,1.95,.115]);
   if(detail&&side<0)k.slab('iron',zinc,[x,base+2.48,z],[.06,1.04,.06]);
  }
 }
 k.slab('iron',iron,[-1.8,base+.07,0],[52.1,.20,2.58]);
 if(detail)k.slab('iron',zinc,[-1.8,base+3,-1.25],[52.2,.064,.064]);
 for(const [i,z] of [-.74,0,.79].entries()){
  const r=[.24,.31,.18][i],y=base+.91-(i===2?.24:0),color=[oxide,ivory,zinc][i];
  const pipe=(a,b)=>k.round('iron',color,a,b,r);
  // The hall's lower service roof is at 9.8–10.2 m on this axis.
  pipe([-33.9,y,z],[29.98,y,z]);
  pipe([-33.9,y+.04,z],[-33.9,9.46-origin.y,z]);
  const [x0,z0]=[788,778],u=[-1.33,-.46,.47][i],v=6;
  const dx=x0+u*Math.cos(2.96)+v*Math.sin(2.96)-origin.x;
  const dz=z0-u*Math.sin(2.96)+v*Math.cos(2.96)-origin.z;
  const x=dx*Math.cos(origin.yaw)-dz*Math.sin(origin.yaw);
  const lateral=dx*Math.sin(origin.yaw)+dz*Math.cos(origin.yaw);
  const low=at(x,lateral)+7.16+.088*i;
  pipe([29.8,y,z],[29.8,low,z]);
  pipe([29.8,low,z],[x,low,lateral]);
  for(const a of [-21.7,-13.6,10,23.5,29.7]){
   k.round('iron',iron,[a-.07,y,z],[a+.07,y,z],r+.067);
   if(a!==29.7)k.slab('iron',iron,[a,base+.35,z],[.16,.63,.25]);
  }
 }
}

function scaleBooth({k,at,detail}){
 // Road-facing glass is inset behind the side mullions. The rear stair
 // connects the raised instrument room to the original yard datum.
 const room=-10.31,front=-7.81;
 const floor=footing(k,at,room,0,5.52,9.47,.25-at(room,0));
 k.slab('concrete',curb,[room,floor+.99,0],[5,1.98,8.63]);
 k.slab('sheet',teal,[room,floor+2.11,0],[5.28,.34,8.94]);
 k.slab('glass',0x8caaa4,[room,floor+2.98,0],[4.87,1.63,8.47]);
 k.slab('sheet',ivory,[room,floor+3.9,0],[5.57,.29,9.13]);
 k.slab('sheet',teal,[room,floor+4.09,0],[5.74,.15,9.53]);
 for(const z of [-4.22,-2.12,0,2.12,4.22]){
  k.slab('iron',ivory,[front,floor+3,z],[.19,1.59,.12]);
  if(Math.abs(z)>4)k.slab('iron',teal,[room,floor+3,z],[.16,1.59,.19]);
 }
 k.slab('sheet',iron,[room,floor+1.12,4.34],[1.17,2.21,.16]);
 k.slab('glass',0x799590,[room,floor+1.64,4.44],[.91,.82,.12]);
 const bottom=at(room,9.34),n=12;
 for(let i=0;i<n;i++){
  const h=floor-(floor-bottom)*i/n;
  k.slab('concrete',concrete,[room,h-.12,4.82+i*.37],[1.79,.26,.41]);
 }
 for(const d of sides){
  const x=room+.87*d;
  k.beam('iron',iron,[x,floor-.18,4.7],[x,bottom-.19,9.34],.18,.22);
  k.beam('iron',yellow,[x,floor+1,4.7],[x,bottom+1,9.34],.058);
  for(let i=0;i<=n;i+=detail?3:n){
   const h=floor-(floor-bottom)*i/n,z=4.70+i*4.64/n;
   k.beam('iron',yellow,[x,h-.15,z],[x,h+1,z],.062);
  }
 }
}

// Accessible inspection lane: the portal has no centre post. At driving
// height every bearing is outside both collision rails, including in LOD.
function weighhouse(frame){
 const {k,at,detail}=frame;
 const eave=6.63,rise=1.74,w=7.55;
 scaleBooth(frame);
 for(const z of [-11.65,-5.82,5.82,11.65]){
  for(const side of sides){
   const x=w*side;
   const f=footing(k,at,x,z,1.11,1.43,.56-at(x,z));
   k.slab('iron',iron,[x,f+.078,z],[.73,.16,.81]);
   k.slab('iron',teal,[x,(f+eave)*.5,z],[.25,eave-f,.46]);
   for(const dz of [-.22,.22])k.slab('iron',teal,[x,(f+eave)*.5,z+dz],[.41,eave-f,.08]);
   k.beam('iron',teal,[x,eave-1.53,z],[x-side*1.97,eave-.32,z],.22,.27);
   for(const h of [.72,1.01,1.30])k.slab('iron',h===1.01?dark:yellow,[x,h,z],[.46,.29,.59]);
   k.beam('iron',teal,[x,eave,z],[0,eave+rise,z],.23,.31);
   for(let i=1;i<=4;i++){
    const a=x*(1-i/4),b=x*(1-(i-1)/4);
    const h=eave+rise*i/4-.05;
    k.beam('iron',zinc,[a,h,z],[b,eave-.34,z],.135);
    if(detail)k.beam('iron',iron,[a,h,z],[a,eave-.34,z],.124);
   }
  }
  k.slab('iron',teal,[0,eave-.31,z],[15.41,.30,.31]);
 }
 // Raised ridge vent with continuous daylight slots. Purlins and the
 // exposed truss remain separate on the underside seen through the turn.
 for(const side of sides){
  const slope=-side*Math.atan2(rise,w);
  k.slab('sheet',0x777e72,[side*4.40,eave+rise*(1-4.40/w)+.17,0],[8.15,.20,25.6],[0,0,slope]);
  k.slab('iron',teal,[side*8.28,eave-.12,0],[.22,.32,25.82]);
  for(const x of [1.21,3.83,6.31]){
   k.slab('iron',zinc,[side*x,eave+rise*(1-x/w)-.09,0],[.17,.22,25.55]);
  }
  for(const z of [-11.65,-5.82,5.82,11.65]){
   k.slab('iron',iron,[.63*side,eave+rise+.24,z],[.15,.81,.15]);
  }
  for(const z of [-8.9,8.9]){
   k.beam('iron',zinc,[side*w,eave-2.73,z-2.81],[side*w,eave-.04,z+2.81],.125);
   if(detail)k.beam('iron',zinc,[side*w,eave-.04,z-2.81],[side*w,eave-2.73,z+2.81],.1);
  }
  k.slab('iron',teal,[side*w,eave-.12,0],[.34,.32,25.35]);
 }
 k.slab('sheet',ivory,[0,eave+rise+.67,0],[2.54,.21,25.75]);
 // Replaceable enamel clearance bar bolted to the entrance chord.
 k.slab('iron',iron,[0,6.13,-11.95],[15.30,.59,.22]);
 for(let i=-10;i<=10;i++){
  k.slab('iron',yellow,[i*.704,6.13,-12.07],[.296,.588,.066],[0,0,-.49]);
 }
 for(const side of sides)for(const z of [-9.46,9.46]){
  k.slab('iron',iron,[side*w,2.91,z],[.18,5.78,.23]);
  k.slab('iron',iron,[side*7.05,5.76,z],[1.21,.16,.36]);
  k.slab('glass',0x7a8b82,[side*6.54,5.57,z],[.31,.32,.33]);
 }
}

export function install(T,group,{track,groundY,low=false,weather='clear'}){
 const edge=track.branchById?.get('bonded-scale');
 if(!edge)return;
 const ground=groundY.rendered||groundY;
 const district=group.children.find(o=>o.userData.estuary);
 const materials=district?.apronFinishes??estuaryMaterials(T,weather==='rain',undefined,low);
 const yard=new T.Group();
 yard.name='Bonded scale / retained lane and inspection works';
 (district??group).add(yard);
 function place(name,origin,build,near=120,range=425){
  const {x,y,z,yaw}=origin,lod=new T.LOD();
  lod.name='Bonded scale / '+name;
  lod.position.set(x,y,z);lod.rotation.y=yaw;
  const at=localGround(ground,[x,z],yaw,y);
  function make(detail){
   const k=assembly(T,materials,{segments:detail?14:8});
   build({k,at,origin,edge,detail});
   const model=k.finish(lod.name);
   for(const part of model.children)part.castShadow=part.material!==materials.glass;
   return model;
  }
  if(!low)lod.addLevel(make(true),0);
  lod.addLevel(make(false),low?0:near,.11);
  lod.addLevel(new T.Group(),range,.14);
  yard.add(lod);
 }
 const {start,end}=edge.rails[0];
 for(let s=start;s<end;s+=70){
  const stop=Math.min(end,s+70),origin=edge.sample((s+stop)*.5);
  place('ramp '+s,{...origin,yaw:0},frame=>rampWall(frame,s,stop),98,342);
 }
 place('refrigeration bridge',{x:760,y:edge.sample(84).y,z:754.5,yaw:-Math.atan2(33,60)},coolerLink,138);
 place('inspection canopy',edge.sample(170),weighhouse,145);
 return yard;
}
