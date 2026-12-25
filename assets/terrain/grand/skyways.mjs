// Two different rights of way. Cable sag uses the small-deflection
// approximation. Vertical supports and conductor clearances are sampled
// against the finished DEM and the pavement, including other switchbacks.
import {frame,station} from './fabrication.mjs';

function supports({ground,track},s,offsets,lift){
 const base=track.sample(s),azimuth=base.yaw+Math.PI*.5,turn=frame([0,0,0],azimuth);
 const towers=offsets.map(d=>{
  const [x,,z]=station(track,s,d),y=ground(x,z);
  const p=[x,y,z];
  const width=lift?1.92:3.9;
  const level=Math.max(...[-1,1].flatMap(u=>[-1,1].map(w=>{
   const q=turn(width*u,0,width*w);return ground(x+q[0],z+q[2]);
  })))+.72;
  return {p,foot:level,top:level+(lift?19:28),d};
 });
 const spans=towers.slice(1).map((b,i)=>{
  const a=towers[i],sag=(b.d-a.d)*(lift?.034:.047);
  const point=(q,lateral=0,h=0)=>{
   const off=turn(lateral,0,0);
   return [a.p[0]+(b.p[0]-a.p[0])*q+off[0],a.top+(b.top-a.top)*q-sag*4*q*(1-q)+h,a.p[2]+(b.p[2]-a.p[2])*q+off[2]];
  };
  let liftBy=0;
  for(let j=1;j<52;j++)for(const d of [-1,0,1]){
   const [x,y,z]=point(j/52,d*(lift?2.7:5.35)),r=track.project(x,z);
   const crest=Math.max(ground(x,z),Math.hypot(r.x-x,r.z-z)<11?r.y:-Infinity);
   liftBy=Math.max(liftBy,crest+(lift?13:17)-y);
  }
  a.top+=liftBy;b.top+=liftBy;
  return {length:b.d-a.d,point,sag};
 });
 return {towers,spans,azimuth};
}

export function transmission(kit){
 const {block,beam,pad,low}=kit;
 const {towers,spans,azimuth}=supports(kit,4158,[-221,-43,166,357],false);
 const zinc=0x85837b,deep=0x545957,rod=0x6b6960,glass=0x697e76;
 for(const {p,foot,top} of towers){
  const H=top-foot,F=frame([p[0],foot,p[2]],azimuth);
  const at=(a,b,u)=>F(a*(.85+2.8*(1-u)**2),u*H,b*(.85+2.8*(1-u)**2));
  for(const a of [-1,1])for(const b of [-1,1]){
   const toe=at(a,b,0);pad(toe,1.55,1.55,azimuth);
   for(let j=0;j<7;j++){
    const leg=at(a,b,j/7),next=at(a,b,(j+1)/7);
    beam('zinc',zinc,leg,next,.225,.225);
    beam('zinc',rod,leg,at(b,-a,j/7),.136);
    beam('zinc',deep,leg,at(b,-a,(j+1)/7),.101);
    if(!low)beam('zinc',deep,next,at(b,-a,j/7),.095);
   }
  }
  for(const [rise,width] of [[0,3.3],[-4,5.35]]){
   for(const a of [-1,1]){
    const y=H+rise;
    for(const b of [-1,1]){
     beam('zinc',zinc,F(0,y,.77*b),F(width*a,y,0),.17);
     beam('zinc',rod,F(0,y-1.7,.77*b),F(width*a,y,0),.13);
    }
    beam('wire',deep,F(width*a,y,0),F(width*a,y-1.6,0),.087);
    for(let j=0;j<(low?4:9);j++)
     block('glass',glass,F(width*a,y-.14-j*(low?.34:.16),0),.25,.092,.25,azimuth);
   }
  }
 }
 for(const {point} of spans){
  for(const d of [-5.35,-3.3,3.3,5.35]){
   const h=Math.abs(d)>5?-5.6:-1.6;
   for(let i=0;i<22;i++)beam('wire',0x3b3934,point(i/22,d,h),point((i+1)/22,d,h),.044,.044,true);
  }
 }
 return towers;
}

function carShell(T,root,yaw,tint,low){
 const group=new T.Group();group.name='Col Est / suspended carrier';group.rotation.y=yaw;
 const body=new T.MeshStandardMaterial({color:tint,roughness:.32,metalness:.26});
 const glass=new T.MeshStandardMaterial({color:0x243538,roughness:.14,metalness:.59});
 const rubber=new T.MeshStandardMaterial({color:0x222521,roughness:.52});
 const trim=new T.MeshStandardMaterial({color:0xa7a9a4,roughness:.46,metalness:.62});
 function part(mat,c,w,h,l,r=0){
  const m=new T.Mesh(new T.BoxGeometry(w,h,l),mat);
  m.position.fromArray(c);m.rotation.z=r;m.castShadow=true;group.add(m);
 }
 part(rubber,[0,-.05,0],.36,.34,1.17);
 part(trim,[0,-1.03,0],.16,1.97,.13);
 part(rubber,[0,-2.04,0],.42,.17,2.21);
 part(trim,[0,-2.2,0],2.62,.18,2.54);
 part(glass,[0,-2.98,0],2.43,1.45,2.35);
 part(body,[0,-4.045,0],2.5,.75,2.45);
 part(rubber,[0,-4.47,0],2.23,.17,2.32);
 for(const side of [-1,1]){
  part(rubber,[side*1.23,-3.65,0],.08,.13,2.44);
  for(const edge of [-1,1])part(body,[side*1.2,-2.96,edge*1.176],.099,1.47,.103);
  if(!low){
   part(rubber,[side*1.24,-3.33,0],.065,2.06,.067);
   part(trim,[side*1.251,-3.90,0],.05,.072,2.46);
   part(rubber,[0,-2.98,side*1.193],.085,1.44,.09);
  }
 }
 group.visible=false;root.add(group);
 return group;
}

export function cableway(kit){
 const {block,beam,pad,root,low,T,ground}=kit;
 const {towers,spans,azimuth}=supports(kit,4666,[-236,-52,83,206],true);
 for(const {p,top} of towers){
  const grade=frame(p,azimuth);
  const localPart=Math.max(...[-1,1].flatMap(x=>[-1,1].map(z=>{
   const [u,,v]=grade(.86*x,0,.86*z);
   return ground(u,v);
  })));
  // Seat a two-tier plinth into the drilled rock. The shaft can start below
  // the uphill terrain while its cable sheaves keep their surveyed height.
  const cap=p[1]+Math.min(.77,Math.max(0,localPart-p[1]))+.34;
  const H=top-cap,F=frame([p[0],cap,p[2]],azimuth);
  pad(F(0,-.56,0),3.16,3.10,azimuth,0x6b6d65);
  pad(F(0,0,0),2.46,2.45,azimuth,0x747970);
  block('zinc',0x646a65,F(0,.055,0),1.35,.11,1.34,azimuth);
  if(!low){
   for(const x of [-.55,.55])for(const z of [-.55,.55]){
    beam('zinc',0x494f4c,F(x,.06,z),F(x,.16,z),.074,.074,true);
   }
  }
  beam('zinc',0x747c78,F(0,0,0),F(0,H,0),1.04,1.04,true);
  for(const y of [.36,H*.51,H-.82])beam('zinc',0x575d58,F(0,y,0),F(0,y+.14,0),1.17,1.17,true);
  block('steel',0x89523f,F(0,H-.51,0),6.87,.41,.68,azimuth);
  for(const a of [-1,1]){
   const d=a*2.7;
   beam('zinc',0xaab0ad,F(0,H-2.2,0),F(d,H-.57,0),.21);
   block('zinc',0x6c716e,F(d,H-.55,0),.32,.29,3.91,azimuth);
   for(let j=-2;j<=2;j++)beam('zinc',0x444946,F(d-.23,H-.265,j*.78),F(d+.23,H-.265,j*.78),.506,.506,true);
  }
  if(!low){
   for(const side of [-1,1])beam('zinc',0xb8b4a9,F(side*.29,1,.62),F(side*.29,H+.67,.62),.054);
   for(let y=.95;y<H+.67;y+=.38)block('zinc',0xa5a8a3,F(0,y,.62),.58,.066,.068,azimuth);
  }
 }
 const total=spans.reduce((n,v)=>n+v.length,0);
 for(const {point} of spans)for(const d of [-2.7,2.7]){
  for(let i=0;i<24;i++)beam('wire',0x292c2b,point(i/24,d),point((i+1)/24,d),.072,.072,true);
 }
 // Both carriers shuttle in opposite directions along one continuous cable.
 // Sinusoidal travel decelerates at both termini. The hanging body remains
 // vertical while its suspension rides the support sheaves.
 const cabins=[carShell(T,root,azimuth,0xb32519,low),carShell(T,root,azimuth,0xd68b2a,low)];
 const update=(time,camera,reduced)=>{
  let phase=.5+.5*Math.sin(.0238*(reduced?0:time)-.14);
  for(const [i,o] of cabins.entries()){
   let d=total*(i?1-phase:phase),n=0;
   while(n<spans.length-1&&d>spans[n].length){d-=spans[n].length;n++;}
   const span=spans[n],q=span.point(d/span.length,i?-2.7:2.7);
   o.position.fromArray(q);
   o.visible=o.position.distanceToSquared(camera.position)<(low?310:575)**2;
  }
 };
 return {update,towers};
}
