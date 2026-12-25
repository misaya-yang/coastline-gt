import {launchShop,shopPlinth} from './slipway.mjs';
import {REPAIR_INLETS} from '../estuary-landform.mjs';
import {footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {freightLead,transferPortal} from '../estuary-rail-and-materials.mjs';

const cement=0x9c9787,cap=0xa7a18f,damp=0x6e7b74;
const zinc=0x849389,iron=0x606b67,rust=0x8f6550;

function pierEdge(place,tide,name,knots,reverse=false){
 for(let i=1;i<knots.length;i++){
  const a=knots[i-1],b=knots[i],dx=b[0]-a[0],dz=b[1]-a[1];
  const origin=[(a[0]+b[0])*.5,(a[1]+b[1])*.5],yaw=Math.atan2(dx,dz);
  const L=Math.hypot(dx,dz)*.5,side=reverse?-1:1;
  place(name,origin,yaw,(k,detail,y)=>{
   const level=tide-y+2.70,bottom=tide-y-4.0;
   const face=x=>x*side;
   k.slab('concrete',damp,[face(-.42),(level+bottom)*.5,0],[1.85,level-bottom,2*L+.25]);
   k.slab('concrete',cap,[face(.11),level-.135,0],[3.26,.34,2*L+.29]);
   k.slab('concrete',cement,[face(3.46),level-.264,0],[6.39,.60,2*L+.21]);
   k.slab('concrete',0x85887d,[face(6.23),level-.97,0],[1.17,1.58,2*L+.18]);
   for(let z=-L+3.84;z<L-1.85;z+=7.7){
    k.slab('concrete',damp,[face(2.91),(bottom+level)*.5,z],[.99,level-bottom,.93]);
    k.slab('rubber',0x434d45,[face(-1.48),level-1.07,z],[.51,1.69,1.23]);
    k.round('iron',iron,[face(.51),level+.02,z],[face(.51),level+.56,z],.161);
    if(detail)k.round('iron',rust,[face(.51),level+.48,z],[face(.51),level+.61,z],.219);
   }
  },{near:145,range:553,shadows:false,datum:tide});
 }
}

function watersideTransfer(place,ground,point,yaw){
 place('South outer works / open heavy berth and travelling shed',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  shoreSlabs(k,at,{left:-12.8,right:19.5,start:-31,end:31,light:true});
  const height=at(-2.25,2.1)+9.4;
  const wetShop=point===launchShop.point;
  // The outer launch rests on a level working plinth. The inner berth
  // receives steel through the opposite end, under the travelling hoist.
  if(wetShop){
   k.slab('concrete',cap,[0,shopPlinth-.77,0],[13.41,1.54,40.94]);
   for(const x of [-4.28,4.28])
    k.slab('rail',iron,[x,shopPlinth-.027,0],[.18,.054,40.85]);
  }else{
   for(const [i,z] of [-15.43,2.97,19.32].entries()){
    const h=footing(k,at,.53,z,13.72,10.2,.31);
    const coils=i===1?2:3;
    for(let j=0;j<coils;j++){
     const x=-4.48+j*4.12;
     for(const o of [-1.29,1.29])k.slab('iron',iron,[x+o,h+.32,z],[.68,.64,8.7]);
     for(const v of [-2.80,.0,2.80]){
      k.round('iron',i===1?0x837359:0x68685a,[x,h+1.84,z+v-1.17],[x,h+1.84,z+v+1.17],1.72);
      k.round('rubber',0x313831,[x,h+1.84,z+v-1.19],[x,h+1.84,z+v+1.19],.57);
     }
    }
   }
  }
  // Enclose the salt-facing side in stepped courses. Leave the centre
  // handling bay open under a deeper glazed strip for daylight.
  for(const [a,b] of [[-24.24,-12.31],[-12.31,1.63],[1.63,15.20],[15.2,26.4]]){
   const z=(a+b)*.5,len=b-a,wall=wetShop?-9.31:10.04;
   const side=Math.sign(wall);
   const lo=Math.min(at(wall,a),at(wall,b))-.28;
   k.slab('concrete',cement,[wall,lo+1.33,z],[.48,2.66,len]);
   k.slab('sheet',wetShop?0x648078:0x91755e,[wall,(lo+height-.76)*.5,z],[.28,height-lo-4.16,len]);
   k.slab('glass',0x6a8583,[wall,height-1.90,z],[.16,1.44,len-.42]);
   k.slab('sheet',0x7c8981,[wall,height-.63,z],[.36,1.07,len]);
   for(const h of [height-2.64,height-1.15])k.slab('iron',iron,[wall,h,z],[.49,.139,len]);
   if(detail)for(let t=a+2.71;t<b-.21;t+=2.71)
    k.beam('iron',zinc,[wall-side*.115,height-2.55,t],[wall-side*.115,height-1.07,t],.081,.13);
   if(wetShop||z>12)k.slab('sheet',0x657d75,[side<0?10.04:-9.30,height-1.49,z],[.20,2.39,len]);
  }
  for(const z of [-24.2,-12.31,1.63,15.2,26.4]){
   for(const x of [-9.30,10.04]){
    const base=footing(k,at,x,z,1.50,2.01,.36);
    k.slab('iron',iron,[x,base+.064,z],[1.09,.142,1.27]);
    k.beam('iron',rust,[x,base+.12,z],[x,height-.23,z],.43,.51);
    k.beam('iron',iron,[x,height-2.15,z],[x-Math.sign(x)*2.08,height-.27,z],.172,.241);
   }
   k.beam('iron',iron,[-10.1,height-.25,z],[10.9,height-.25,z],.274,.53);
  }
  k.slab('sheet',0x79877d,[.28,height+.17,1.9],[21.8,.28,53.15],[0,0,.073]);
  // A lifted rolling door runs below the crane path, framed by two
  // masonry fins and a separate front strip of translucent cladding.
  const end=wetShop?26.42:-24.2;
  for(const x of [-7.96,8.71]){
   const bottom=at(x,end)-.47;
   k.slab('concrete',cement,[x,(bottom+height)*.5,end],[2.45,height-bottom,.59]);
  }
  k.slab('sheet',wetShop?0x956345:0x6d807a,[.34,height-1.09,end],[13.95,1.96,.44]);
  k.slab('iron',iron,[.34,height-2.11,end],[14.23,.25,.52]);
  if(detail)for(let u=-6.1;u<7;u+=1.43)
   k.slab('iron',zinc,[u,height-1.09,end],[.056,1.93,.48]);
  for(const z of [-17.4,-2.15,11.57,24.5]){
   const f=footing(k,at,14.51,z,4.93,8.65,.26);
   for(const u of [-2.7,2.65])k.slab('concrete',cement,[14.51,f+.18,z+u],[4.71,.36,.64]);
   for(let j=0;j<(detail?7:4);j++){
    k.round('iron',j%3?zinc:rust,[12.86+j*.47,f+.84,z-3.8],[12.86+j*.47,f+.84,z+3.80],.291);
   }
  }
  k.beam('enamel',0xa18b61,[-9.12,height-1.06,-8.13],[9.96,height-1.06,-8.13],.37,.45);
  k.round('iron',iron,[4.72,height-.95,-8.13],[4.72,height-3.02,-8.13],.075);
  k.slab('iron',rust,[4.72,height-3.10,-8.13],[1.78,.22,1.22]);
 },{near:155,range:641,shadows:false});
}

function mooringHead(place,point,yaw,tide,covered=false){
 place('South repair basin / projecting piled ship access berth',point,yaw,(k,detail,y)=>{
  const deck=tide-y+2.71;
  for(let z=-24;z<24;z+=6){
   k.slab('concrete',cement,[0,deck-.36,z+2.99],[10.68,.72,6.04]);
   for(const x of [-4.22,4.22]){
    k.round('concrete',damp,[x,tide-y-4.37,z],[x,deck-.32,z],.61);
    k.slab('concrete',cap,[x,deck-.52,z],[1.57,.40,1.38]);
    k.slab('rubber',0x515951,[Math.sign(x)*5.41,deck-.72,z],[.21,1.52,.91]);
   }
  }
  for(const q of [-5.13,5.13]){
   k.beam('concrete',cap,[q,deck+.16,-24],[q,deck+.16,24],.36,.29);
   for(const z of [-17.1,2.28,20.72]){
    k.round('iron',iron,[q*.86,deck,z],[q*.86,deck+.56,z],.17);
    if(detail)k.round('iron',rust,[q*.86,deck+.51,z],[q*.86,deck+.62,z],.234);
   }
  }
  if(covered){
   const eave=deck+5.64;
   for(const z of [-19,-9,1,11,20])for(const x of [-4.21,4.21]){
    k.slab('concrete',cap,[x,deck+.36,z],[.87,.72,.94]);
    k.beam('iron',rust,[x,deck+.66,z],[x,eave,z],.25,.32);
    k.beam('iron',iron,[x,eave-1.48,z],[x*.72,eave-.22,z],.11,.167);
   }
   k.slab('sheet',0x7a8b7d,[0,eave+.14,.62],[10.45,.223,42.84],[0,0,.075]);
   for(const x of [-4.3,4.3])k.beam('iron',iron,[x,eave,-20.59],[x,eave,21.68],.19,.33);
  }
 },{near:136,range:580,shadows:false,datum:tide});
}

function outboundEdge(place,ground){
 for(const [point,yaw,length] of [
  [[234,-968],1.56,66],[[168,-968],1.39,64],[[39,-918],1.63,58]
 ]){
  place('South outer harbour / loading bench and planted dyke connection',point,yaw,(k,detail,y)=>{
   const at=localGround(ground,point,yaw,y),end=length*.5;
   shoreSlabs(k,at,{left:-3.5,right:8.1,start:-end,end});
   for(let z=-end;z<end-.03;z+=5.6){
    const t=Math.min(z+5.6,end);
    k.beam('concrete',cement,[-3.17,at(-3.17,z)+.29,z],[-3.17,at(-3.17,t)+.29,t],.53,.77);
    k.beam('concrete',0x858574,[7.8,at(7.8,z)+.13,z],[7.8,at(7.8,t)+.13,t],.45,.45);
   }
   const rail=at(3,0)+5.48;
   for(const z of [-end+6,-7.46,12.09,end-7]){
    const base=footing(k,at,4.77,z,.94,1.05,.38);
    k.beam('iron',rust,[4.77,base-.09,z],[4.77,rail,z],.27,.31);
    k.beam('iron',iron,[4.77,rail-1.39,z],[1.83,rail-.14,z],.16,.21);
    if(detail)k.beam('iron',iron,[4.77,rail-.08,z],[.82,rail-.08,z],.16,.22);
   }
   k.beam('iron',iron,[2.01,rail,6-end],[2.01,rail,end-7],.37,.47);
  },{near:125,range:430,shadows:false});
 }
}

function seaWorksApproach(place,ground){
 const point=[585,-618],angle=.08;
 place('South sea works / old steam apron to the seawall rail transfer',point,angle,(k,detail,y)=>{
  const at=localGround(ground,point,angle,y);
  shoreSlabs(k,at,{left:-17.6,right:15.5,start:-45,end:46,light:true});
  freightLead(k,at,[-7.75,2.8],-44.8,45.65,{cars:[[-7.75,-3.1,1],[-7.75,14.2,3],[2.8,33.5,0]],detail});
  transferPortal(k,at,{x:-1.25,z:12.58,span:26.7,top:12.55,paint:0x936f51,detail,truss:true});
  for(const z of [-33.1,-14.72,8.95,31.25]){
   const f=footing(k,at,11.57,z,4.69,9.77,.31);
   for(const a of [-3.26,3.26]){
    k.slab('concrete',cement,[11.57,f+.15,z+a],[4.42,.32,.55]);
   }
   for(let i=0;i<4;i++)k.round('iron',i%2?rust:zinc,[10.42+i*.72,f+.91,z-4.13],[10.42+i*.72,f+.91,z+4.13],.42);
  }
 },{near:154,range:548,shadows:false});
}

export function buildRepairWaterfront({place,ground,tide}){
 const {eastCentre,eastWidth,southCentre,southWidth}=REPAIR_INLETS;
 const east=[646,667,690,715,747,776].map(x=>[x,eastCentre(x)+eastWidth(x)+2.8]);
 const inner=[-998,-976,-951,-927,-901,-875,-847,-824].map(z=>[southCentre(z)-southWidth(z)-2.8,z]);
 pierEdge(place,tide,'South repair basin / inner wharf, fenders and elevated service apron',east,true);
 seaWorksApproach(place,ground);
 pierEdge(place,tide,'South repair basin / tidal service quay around the slip',inner,true);
 pierEdge(place,tide,'South repair basin / enclosed fitting dock and foot crossing',
  [[447.8,-908.6],[468.5,-906.4],[489.8,-908.2]]);
 watersideTransfer(place,ground,[676,-723],-1.2);
 watersideTransfer(place,ground,launchShop.point,launchShop.yaw);
 mooringHead(place,[693,-788],-.51,tide);
 mooringHead(place,[571,-943],-1.39,tide);
 mooringHead(place,[628,-850],1.35,tide);
 mooringHead(place,[646,-799],-1.02,tide,true);
 outboundEdge(place,ground);
}
