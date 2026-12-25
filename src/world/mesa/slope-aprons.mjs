import {talusTrace} from './rock-seating.mjs';

// Source shoulders below the west escarpment, in the survey's metre frame.
// Width and runout are independent because intact slips retain their bedding
// and finer debris can travel farther down an adjacent incised channel.
const shoulders=[
 [-416,580,15,12,6.1,1],[-377,623,17,14,6.0,2],
 [-476,603,21,23,6.9,0],[-541,626,15,16,7.4,2],
 [-595,649,22,24,8.7,0],[-660,675,19,17,7.7,1],[-733,701,24,21,9.0,2],
 [-565,709,21,20,9.1,2],[-496,737,18,18,7.2,1],[-415,761,15,15,7.1,0],
 [-354,781,16,12,6.6,2],[-450,841,17,14,7.5,0],[-343,861,13,14,7.1,1]
];
const offsets=[[0,0],[-7,-5],[8,2],[-6,7],[4,-8],[10,8]];

export function placeSlopeAprons(field,low,random,place){
 let aprons=0;
 for(const [x,z,span,width,stride,head] of shoulders){
  let trace=[],quality=-Infinity;
  for(const [dx,dz] of offsets){
   const samples=talusTrace(field,x+dx,z+dz,{steps:8,stride,minClearance:25});
   if(samples.length<4)continue;
   const first=samples[0],last=samples.at(-1),drop=first.y-last.y;
   if(first.y<42||first.y>102||first.slope>.97||drop<4)continue;
   const rating=samples.length+Math.min(14,drop)*.29-Math.hypot(dx,dz)*.17;
   if(rating>quality){quality=rating;trace=samples;}
  }
  if(!trace.length)continue;
  let hasRock=false;
  const fracture=random()<.5?-1:1;
  for(const [i,{x:cx,z:cz,y,ux,uz}] of trace.entries()){
   if(y<32)break;
   const t=i/(trace.length-1);
   const yaw=Math.atan2(-ux,-uz);
   const lens=(bank,along,size,kind,turn)=>{
    const px=cx+uz*bank+ux*along,pz=cz-ux*bank+uz*along;
    hasRock=place(px,pz,size,kind,yaw+turn)||hasRock;
   };
   if(i===0){
    // The larger slabs are plates separating along a joint. Set a second,
    // shorter plate back into the same shoulder at the fractured edge.
    lens(0,0,span,head,.10*fracture);
    lens(fracture*span*.42,-span*.18,span*(.47+.21*random()),(head+1)%3,-.23*fracture);
    if(span>18)lens(-fracture*span*.28,-span*.28,span*.56,(head+2)%3,.18*fracture);
   }else if(i===2||i===4&&span>18){
    const bank=fracture*width*(.13+.57*t);
    const long=span*(.53-.20*t);
    lens(bank,-stride*.28,long,head,(random()-.5)*.53);
    if(span>=19&&i===2)lens(bank+fracture*long*.35,-stride*.66,long*.72,(head+1)%3,-.32*fracture);
   }
   const pieces=low?4:7;
   const fan=width*(.43+1.09*t)*(1+.19*Math.sin(i*1.9+x));
   const bankBias=width*(.18*Math.sin(.19*z+2.8*t)+fracture*.19*t);
   for(let j=0;j<pieces;j++){
    if(j>1&&random()<.12+.28*t)continue;
    const core=j<3?.52:1;
    const bank=bankBias+(random()+random()-1)*fan*core;
    const along=(random()-.55)*stride*1.65;
    const coarse=j<2&&random()<.71-.32*t;
    const size=coarse?(3.2+random()**1.5*4.8)*(1-.46*t):
     (1.18+random()**1.9*2.7)*(1-.49*t);
    const kind=coarse?(random()>.42?3:4):5+Math.floor(random()*2);
    lens(bank,along,size,kind,(random()-.5)*(coarse?1.6:3.2));
   }
  }
  if(hasRock)aprons++;
 }
 return aprons;
}
