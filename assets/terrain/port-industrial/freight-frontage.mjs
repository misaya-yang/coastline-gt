// Port working pads are surveyed in scene metres independently of the road ribbon.
const iron=0x555b57,railGauge=1.435,flange=.119;
const concreteTints=[0x8c8779,0x8c877a,0x969082,0x8a8477,0x857e73];
const cargo=[0x956752,0x526b72,0x8c876e,0x66776a,0x836258];

const branchAt=z=>{
 const t=Math.max(0,Math.min(1,(z+21)/48));
 return 5.7*t*t*(3-2*t);
};
const railCentres=z=>[-railGauge*.5,railGauge*.5,branchAt(z)-railGauge*.5,branchAt(z)+railGauge*.5].sort((a,b)=>a-b);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));

function apronSlabs(k,level,{start,end,left,right,rails=false,detail}){
 const P=(x,z,h=0)=>[x,level(x,z)+h,z];
 const order=z=>rails?[left,...railCentres(z).flatMap(x=>[x-flange,x+flange]),right]:[left,right];
 const step=2.72;
 let n=0;
 for(let z=start;z<end-.05;z+=step){
  const zs=Math.min(end,z+step),gap=(n+2)%3===0?.029:.013;
  const far=order(z+gap),near=order(zs-gap);
  for(let band=0;band<far.length-1;band+=rails?2:1){
   const lo=band===0?left:Math.max(far[band],far[band-1]);
   const hi=Math.max(lo,far[band+1]);
   const nextLo=band===0?left:Math.max(near[band],near[band-1]);
   const nextHi=Math.max(nextLo,near[band+1]);
   if(hi-lo<.015&&nextHi-nextLo<.015)continue;
   const width=Math.max(hi-lo,nextHi-nextLo);
   const count=Math.max(1,Math.ceil(width/(detail?2.24:3.45)));
   for(let i=0;i<count;i++){
    const a=lo+(hi-lo)*i/count,b=lo+(hi-lo)*(i+1)/count;
    const c=nextLo+(nextHi-nextLo)*i/count,d=nextLo+(nextHi-nextLo)*(i+1)/count;
    const tint=concreteTints[(n+(band===0?2:0))%concreteTints.length];
    k.face('concrete',tint,[P(a,z+gap),P(c,zs-gap),P(d,zs-gap),P(b,z+gap)]);
   }
  }
  n++;
 }
}

function embeddedRails(k,level,start,end,detail){
 const step=detail?1.82:2.83;
 for(const offset of [0,1])for(let z=start;z<end-.07;z+=step){
  const e=Math.min(end,z+step);
  const xa=offset?branchAt(z):0,xb=offset?branchAt(e):0;
  if(offset&&xa<.055&&xb<.055)continue;
  for(const side of [-1,1]){
   const a=xa+side*railGauge*.5,b=xb+side*railGauge*.5;
   const h=level(a,z),hh=level(b,e);
   // The railhead is virtually flush. The lower iron channel remains visible
   // between the adjacent cut concrete edges, including at the switch.
   k.beam('iron',0x5c544b,[a,h-.040,z],[b,hh-.040,e+.006],.092,.232);
   k.beam('rail',0x96978b,[a,h-.010,z],[b,hh-.010,e+.007],.028,.074);
   if(detail&&offset&&z>-24&&z<23&&Math.round(z*2)%3===1)
    k.beam('iron',0x625749,[a-.14,h-.020,z],[a+.15,h-.020,z],.048,.101);
  }
 }
 const z=-14.4;
 const x=branchAt(z)+1.16,h=level(x,z);
 k.slab('concrete',0x9a907b,[x+.38,h-.012,z],[.92,.18,.66]);
 k.slab('iron',0x596259,[x+.39,h+.095,z],[.62,.19,.43]);
 k.beam('iron',0x6a6759,[-.86,level(-.86,z)+.024,z],[x+.22,h+.024,z],.036,.052);
 k.slab('enamel',0xaa8b44,[x+.42,h+.205,z],[.36,.041,.084]);
}

function stopPad(k,level,x,z,sizes){
 const [w,d]=sizes,depth=.35,h=level(x,z);
 const sunk=Math.min(level(x-w*.5,z-d*.5),level(x+w*.5,z-d*.5),
  level(x-w*.5,z+d*.5),level(x+w*.5,z+d*.5))-.26;
 k.slab('concrete',0x8e8879,[x,(h+depth+sunk)*.5,z],[w,h+depth-sunk,d]);
 return h+depth;
}

function inspectionGantry(k,level,detail){
 const zs=[16.0,25.2],xs=[8.0,17.5],top=8.0;
 for(const x of xs)for(const z of zs){
  const y=stopPad(k,level,x,z,[1.39,1.16]);
  k.slab('iron',iron,[x,y+.046,z],[.82,.09,.67]);
  k.beam('enamel',0x9b8058,[x,y+.09,z],[x,top,z],.407,.55);
  k.beam('iron',0x646e62,[x,top-1.68,z],[x+(x<12?1:-1)*1.49,top-.43,z],.16,.19);
 }
 for(const x of xs)k.beam('iron',0x68584b,[x,top-.44,zs[0]-.68],[x,top-.44,zs[1]+.68],.47,.39);
 for(const z of [18.92,21.04]){
  k.beam('enamel',0xa08555,[7.42,top+.18,z],[18.11,top+.18,z],.54,.444);
  k.beam('rail',iron,[7.46,top+.481,z],[18.13,top+.481,z],.087,.108);
 }
 k.slab('iron',0x687066,[13.14,top-.17,19.98],[1.22,.52,2.65]);
 for(const x of [12.69,13.56])
  k.round('iron',0x323a37,[x,top-.26,20.0],[x,5.21,20.0],.041);
 k.slab('enamel',0xb0924f,[13.126,5.10,20.0],[2.31,.27,2.92]);
 if(detail)for(let i=0;i<11;i++){
  const y=2.81+i*.44;
  k.beam('iron',0x7c7f70,[8.16,y,16.46],[8.72,y,16.46],.044,.062);
 }
}

function eastContainerDock({place,ground,track},shippingBox,wagon){
 const centre=track.sample(2410),d=32.5;
 const c=Math.cos(centre.yaw),s=Math.sin(centre.yaw);
 const x=centre.x+c*d,z=centre.z-s*d;
 place('Causeway rail transfer / embedded tracks, turnout and cargo apron',[x,z],centre.yaw,(k,detail,y)=>{
  const raw=(a,b)=>ground(x+c*a+s*b,z-s*a+c*b)-y;
  const level=(a,b)=>Math.max(raw(a,b)+.048,raw(11,b)*.7+raw(8,b)*.3+.082);
  apronSlabs(k,level,{start:-60,end:71,left:-3.2,right:21.4,rails:true,detail});
  embeddedRails(k,level,-60,71,detail);
  for(const [i,at] of [-33.1,-10.2,42.6].entries()){
   const lane=at>26?branchAt(at):0;
   wagon(k,lane,level(lane,at)+.013,at,i+3,detail);
  }
  for(const [lane,boxes] of [[10.6,[-44.6,-29.1,-12.6,48.3,63.6]],[16.2,[-49.8,-34.4,-16.1,40.8,58.9]]]){
   for(const [index,at] of boxes.entries()){
    const h=stopPad(k,level,lane,at,[2.68,12.5]);
    shippingBox(k,lane,h,at,cargo[(index+(lane>12?2:0))%cargo.length],detail);
    if([0,2,4].includes(index)&&lane>12)shippingBox(k,lane,h+2.591,at,cargo[(index+3)%cargo.length],false);
   }
  }
  inspectionGantry(k,level,detail);
  for(let m=-56;m<68;m+=8.2){
   const edge=-2.48;
   const y0=level(edge,m),y1=level(edge,m+3.65);
   k.beam('paint',0xafa071,[edge,y0+.025,m],[edge,y1+.025,m+3.65],.008,.205);
   if(detail&&m>5&&m<48)k.slab('iron',0x52574d,[edge+.35,level(edge+.35,m)-.019,m],[.34,.058,.75]);
  }
  // The last apron exits between the existing gate and its cargo trailers.
  for(const u of [-1.92,5.6,19.4]){
   const h=stopPad(k,level,u,66.7,[.65,.72]);
   k.round('enamel',0x9e8450,[u,h,66.7],[u,h+.96,66.7],.11);
  }
  // Forklifts leave the guarded railhead for the curtain-wall loading house.
  // The lane bends through the existing stores court without crossing the road.
  for(let from=69;from<96;from+=2.7){
   const to=Math.min(96,from+2.7),bend=v=>18+(v-69)*.868;
   const A=bend(from),B=bend(to);
   const P=(a,b)=>[a,level(a,b)+.011,b];
   for(let i=-2;i<2;i++)k.face('concrete',0x898476,[P(A+i*1.55,from+.017),P(B+i*1.55,to-.017),
    P(B+(i+1)*1.55,to-.017),P(A+(i+1)*1.55,from+.017)]);
   if(detail&&Math.round((from-69)/2.7)%2===0)
    k.beam('paint',0xaca17c,P(A-2.84,from),P(B-2.84,to),.012,.093);
  }
 },{near:131,range:400,shadows:false});
}

function exchangeUtilityLane({place,ground,track}){
 const p=track.sample(5629),c=Math.cos(p.yaw),s=Math.sin(p.yaw),offset=28.1;
 const x=p.x+c*offset,z=p.z-s*offset;
 place('South Exchange / loading terrace and continuous utility header',[x,z],p.yaw,(k,detail,y)=>{
  const base=(a,b)=>ground(x+c*a+s*b,z-s*a+c*b)-y;
  const slab=(a,b)=>Math.max(base(a,b)+.047,.12+base(1.85,b));
  apronSlabs(k,slab,{start:-42.4,end:43.2,left:-3.3,right:5.5,detail});
  for(let v=-41.5;v<41.1;v+=4.28){
   const at=-2.82,a=slab(at,v),b=slab(at,v+4.27);
   k.beam('concrete',0x8a8375,[at,a+.064,v],[at,b+.064,v+4.23],.19,.29);
   if(detail&&Math.round((v+41.5)/4.28)%2===0)k.slab('iron',0x515952,[at+.33,a+.017,v+1.85],[.24,.037,.86]);
  }
  const header=(a,b)=>base(3.1,clamp(b,-43,41))*0.15+4.45-.005*b+(a-4)*.08;
  const lengths=[-40,-26.8,-11.4,3.3,19.2,34.8,43];
  for(const v of lengths.slice(0,-1)){
   for(const x of [1.45,4.8]){
    const h=stopPad(k,slab,x,v,[.89,.92]),level=header(x,v)-.41;
    k.slab('iron',iron,[x,h+.044,v],[.66,.09,.65]);
    k.beam('iron',0x677269,[x,h+.058,v],[x,level,v],.18,.26);
    if(detail)k.beam('iron',0x696c61,[x,level-.90,v],[3.1,level,v],.103,.14);
   }
   const h=header(4.0,v)-.40;
   k.beam('iron',0x787d70,[1.18,h,v],[5.05,h,v],.22,.27);
  }
  for(const [i,a] of [2.16,3.13,4.05].entries()){
   const radius=[.246,.164,.194][i],tint=[0x909689,0x7a8179,0x8a7565][i];
   for(let j=0;j<lengths.length-1;j++){
    const u=lengths[j],v=lengths[j+1];
    const center=h=>header(a,h);
    k.round('enamel',tint,[a,center(u),u],[a,center(v),v+.006],radius);
    if(detail)k.round('iron',0x757163,[a,center(u),u-.078],[a,center(u),u+.084],radius+.061);
   }
   const n=43,h=header(a,n),end=slab(a,n);
   k.round('enamel',tint,[a,h,n],[a+.13,h-.24,n+.64],radius);
   k.round('enamel',tint,[a+.13,h-.24,n+.64],[a+.13,end+.63,n+.64],radius);
   k.slab('concrete',0x898271,[a+.13,end+.23,n+.64],[.60,.46,.71]);
  }
 },{near:122,range:340,shadows:false});
}

function siloServiceLane({place,ground}){
 const bends=[[837,545],[853,539],[868,524],[885,515],[901,502]];
 const x0=bends[0][0],z0=bends[0][1];
 const end=bends.at(-1),yaw=Math.atan2(end[0]-x0,end[1]-z0),c=Math.cos(yaw),s=Math.sin(yaw);
 place('Causeway silo belt / fire-main and service lane',[x0,z0],yaw,(k,detail,y)=>{
  const h=(x,z)=>ground(x0+c*x+s*z,z0-s*x+c*z)-y;
  const align=bends.map(([x,z])=>[c*(x-x0)-s*(z-z0),s*(x-x0)+c*(z-z0)]);
  for(let i=0;i<align.length-1;i++){
   const [xa,za]=align[i],[xb,zb]=align[i+1];
   const length=Math.hypot(xb-xa,zb-za),dx=(xb-xa)/length,dz=(zb-za)/length;
   const point=(along,side,above=0)=>{
    const x=xa+dx*along+dz*side,z=za+dz*along-dx*side;
    return [x,h(x,z)+above,z];
   };
   for(let v=0;v<length;v+=3.5){
    const end=Math.min(v+3.47,length);
    for(const [a,b] of [[-3.46,0],[0,3.46]]){
     const tone=(Math.floor((v+i*8.4)/3.5)%3===1)?0x817c71:0x857f73;
     k.face('concrete',tone,[point(v,a,.077),point(end,a,.071),point(end,b,.071),point(v,b,.077)]);
    }
   }
   for(const [lateral,radius,tint] of [[-1.15,.21,0x85735f],[-.41,.175,0x81877d],[.40,.158,0x6a7a72]]){
    const start=point(0,lateral,4.54),end=point(length,lateral,4.54);
    k.round('enamel',tint,start,end,radius);
    k.round('iron',0x686b5e,start,point(.17,lateral,4.54),radius+.05);
    if(i<align.length-2){
     const [x,z]=align[i+2],d=Math.hypot(x-xb,z-zb);
     const join=[xb+(z-zb)*lateral/d,0,zb-(x-xb)*lateral/d];
     join[1]=h(join[0],join[2])+4.54;
     k.round('enamel',tint,end,join,radius);
    }
   }
   for(const a of [-1.74,1.03]){
    const [x,y,z]=point(7.2,a,.08),foot=y+.261;
    k.slab('concrete',0x958e7e,[x,y-.05,z],[1.12,.65,1.06]);
    k.slab('iron',iron,[x,foot+.047,z],[.66,.095,.63]);
    k.beam('iron',0x6d746a,[x,foot+.086,z],[x,y+4.09,z],.19,.34);
    if(detail)k.beam('iron',0x777c6f,[x,y+2.96,z],point(7.2,a*.39,4.11),.113,.16);
   }
   k.beam('iron',0x76776a,point(7.2,-2.01,4.19),point(7.2,1.42,4.19),.215,.31);
   if(i===0||i===align.length-2){
    const pos=i===0?0:length,[x,y,z]=point(pos,-.4,.58);
    k.round('enamel',0x8a7765,[x,y,z],point(pos,-.4,4.52),.176);
    k.slab('concrete',0x98917f,[x,y-.338,z],[.70,.57,.73]);
   }
  }
 },{near:132,range:354,shadows:false});
}

export function buildFreightFrontages(context,shippingBox,wagon){
 eastContainerDock(context,shippingBox,wagon);
 siloServiceLane(context);
 exchangeUtilityLane(context);
}
