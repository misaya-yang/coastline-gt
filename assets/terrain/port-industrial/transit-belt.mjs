// The eastern interchange and the coastal steel works occupy existing dry
// parcels. Stations describe the service frontage, not the driving surface.
import {footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {shippingBox} from '../estuary-yard.mjs';

const concrete=0x9c9381,granite=0x7d786a,asphalt=0x5d615b;
const burnished=0x85867a,iron=0x626c62,oxide=0x88634e;

export const transitBeltBuildings=Object.freeze([
 {id:'north-freight-exchange',kind:'freight-exchange',pack:'belt',
  title:'North interchange / open rail freight exchange',point:[714,501],yaw:.16},
 {id:'coastal-plate-mill',kind:'coastal-mill',pack:'belt',
  title:'Coastal steel works / brick northlight plate mill',point:[529,-754],yaw:1.25,replaces:[482,-755]},
 {id:'coastal-outbound',kind:'freight-exchange',pack:'belt',
  title:'Coastal steel works / covered dispatch platforms',point:[443.72,-826.56],yaw:2.6334,
  replaces:[435,-848],replacesName:'South ship repair reach / provisional rail hall'},
 {id:'coastal-scale-recovery',kind:'scale-recovery',pack:'belt',
  title:'Coastal steel works / scale recovery bins and loading incline',point:[541,-786],yaw:1.05}
]);

// Starts where the existing receiving lead leaves the steam apron and runs
// past the mill apron into the dispatch court. The second lead remains on
// one tangent between the covered loading bays.
export const coastalLead=Object.freeze([
 [573.68,-662.04],[571.03,-694.0],[567.01,-726],
 [558.22,-755.9],[543.8,-780.28],[522.36,-802.59],
 [498.7,-821],[474.1,-839.17],[448.34,-856.2],[420.8,-870.9]
]);
export const exchangeLead=Object.freeze([
 [724.2,535.0],[740.68,521.95],[756.9,506.1],[773.3,490.5],
 [792.6,477.0],[815.7,460.0],[836.3,442.6],[853.2,423.7]
]);

export function railCurve({T,place,ground},name,knots,blockLength){
 const points=knots.map(([x,z])=>new T.Vector3(x,0,z));
 const alignment=new T.CatmullRomCurve3(points);
 alignment.arcLengthDivisions=280;
 const length=alignment.getLength(),blocks=Math.ceil(length/blockLength);
 for(let block=0;block<blocks;block++){
  const from=block/blocks,to=(block+1)/blocks,center=alignment.getPointAt((from+to)*.5);
  const origin=[center.x,center.z];
  place(name,origin,0,(k,detail,y)=>{
   const p=(u,d,h)=>{
    const side=alignment.getTangentAt(u),q=alignment.getPointAt(u);
    const x=q.x+side.z*d,z=q.z-side.x*d;
    return [x-center.x,ground(x,z)-y+h,z-center.z];
   };
   const increments=Math.ceil(length/blocks/2.7);
   for(let step=0;step<increments;step++){
    const a=T.MathUtils.lerp(from,to,step/increments),b=T.MathUtils.lerp(from,to,(step+1)/increments);
    k.paving(granite,[p(a,-1.8,.07),p(b,-1.8,.07),p(b,1.8,.07),p(a,1.8,.07)]);
    for(const d of [-.7175,.7175]){
     k.beam('iron',oxide,p(a,d,.177),p(b,d,.177),.112,.164);
     k.beam('rail',burnished,p(a,d,.266),p(b,d,.266),.061,.046);
    }
   }
   const sleeperSpacing=detail?.86:1.83;
   for(let m=from*length+.54;m<to*length-.32;m+=sleeperSpacing){
    const u=m/length;
    k.beam('concrete',concrete,p(u,-1.27,.106),p(u,1.27,.106),.27,.165);
   }
  },{near:122,range:505,shadows:false});
 }
}

function serviceFrontage({T,place,track,ground},{name,start,end,nearEdge,farEdge,entrances,gradeHeights}){
 const along=(s,d)=>{
  const t=track.sample(s);
  return [t.x+d*Math.cos(t.yaw),t.z-d*Math.sin(t.yaw)];
 };
 const bayLength=38;
 for(let from=start;from<end;from+=bayLength){
  const to=Math.min(from+bayLength,end),mid=(from+to)*.5,origin=along(mid,nearEdge+6);
  const yaw=track.sample(mid).yaw;
  place(name,origin,yaw,(k,detail,y)=>{
   const c=Math.cos(yaw),sin=Math.sin(yaw);
   const point=(s,d,lift)=>{
    const [px,pz]=along(s,d),x=px-origin[0],z=pz-origin[1];
    return [c*x-sin*z,ground(px,pz)-y+lift,sin*x+c*z];
   };
   const lift=(p,h)=>[p[0],p[1]+h,p[2]];
   const connect=(s,n,left,right,tone,a,b=a,material='concrete')=>{
    k.face(material,tone,[point(s,left,a),point(n,left,a),point(n,right,b),point(s,right,b)]);
   };
   for(let s=from;s<to-.01;s+=3.8){
    const n=Math.min(s+3.8,to);
    const entry=entrances.some(([a,b])=>s>=a&&n<=b);
    const taper=Math.min(1,.31+(s-start)/18,.31+(end-n)/18);
    const back=T.MathUtils.lerp(nearEdge+1.55,farEdge,taper);
    const shoulder=nearEdge+1.20*taper,roadEnd=nearEdge+7.8*taper;
    const curbHeight=entry?.13:.36;
    const bench=station=>gradeHeights
     ?T.MathUtils.clamp((track.sample(station).y-(y+point(station,nearEdge,0)[1]))*.36,.36,.72):.36;
    connect(s,n,nearEdge,shoulder,0x82877b,.077,.148);
    connect(s,n,shoulder,roadEnd,asphalt,.148,.121);
    connect(s,n,roadEnd,roadEnd+.73,0x767970,.12,.137);
    if(back>roadEnd+.79){
     const tone=Math.floor((s-start)/19+.002)%2===0?0x817d6f:0x79796f;
     connect(s+.013,n-.013,roadEnd+.77,back,tone,.137,.094);
    }
    const a=point(s,nearEdge+.13,.08),b=point(n,nearEdge+.13,.08);
    const topA=lift(a,bench(s)),topB=lift(b,bench(n));
    k.face('concrete',0x8c8573,[a,topA,topB,b]);
    k.beam('concrete',concrete,topA,topB,.27,.15);
    const edge=point(s,roadEnd+.02,curbHeight),edge1=point(n,roadEnd+.02,curbHeight);
    k.beam('concrete',0xa39884,edge,edge1,.30,.233);
    if(!entry&&s>start+8&&n<end-8){
     const aPost=point(s,nearEdge+.34,bench(s)+.08);
     const bPost=point(n,nearEdge+.34,bench(n)+.08);
     k.slab('concrete',concrete,aPost,[.36,.20,.41]);
     k.beam('iron',iron,aPost,lift(aPost,1.09),.067,.072);
     k.beam('iron',iron,lift(aPost,1.03),lift(bPost,1.03),.069,.071);
     if(detail)k.beam('iron',iron,lift(aPost,.54),lift(bPost,.54),.034,.052);
    }
    if(entry&&detail){
     k.beam('paint',0xad9d6d,point(s+.20,shoulder+.45,.17),point(n-.26,roadEnd-.77,.15),.115,.018);
    }else if(detail&&Math.floor(s*3)%5===0){
     k.slab('iron',iron,point(s+.31,roadEnd-.22,.13),[.38,.039,.61]);
    }
   }
  },{near:124,range:475,shadows:false});
 }
}

function hollowCoil(T,sides){
 const section=new T.Shape().absarc(0,0,1,0,Math.PI*2);
 section.holes.push(new T.Path().absarc(0,0,.47,0,Math.PI*2,true));
 const geometry=new T.ExtrudeGeometry(section,{depth:1,curveSegments:sides,bevelEnabled:false});
 geometry.translate(0,0,-.5);
 geometry.rotateY(Math.PI/2);
 return geometry;
}

function stockApron({T,place,ground},{point,yaw,name,width,length,stock}){
 place(name,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  const W=width*.5,L=length*.5;
  shoreSlabs(k,at,{left:-W,right:W,start:-L,end:L,light:stock==='coil'});
  for(let z=-L;z<L-.01;z+=5.4){
   const n=Math.min(L,z+5.4),x=-W+.24;
   k.beam('concrete',concrete,[x,at(x,z)+.21,z],[x,at(x,n)+.21,n],.44,.59);
   if(Math.floor((z+L)/5.4)%2===0){
    const a=at(x,z);
    k.beam('iron',iron,[x,a+.29,z],[x,a+1.61,z],.16,.14);
   }
  }
  const coil=stock==='coil'?hollowCoil(T,detail?9:5):null;
  for(let i=0;i<5;i++){
   const x=W*(i%2?.37:.72),z=-L+4.7+i*(length-8.3)/4.5;
   const y=footing(k,at,x,z,stock==='coil'?4.94:7.29,stock==='coil'?6.96:5.68,.24);
   const dx=stock==='coil'?2.05:3.17;
   for(const u of [-1,1])k.slab('concrete',concrete,[x+u*dx,y+.18,z],[.43,.36,5.27]);
   if(stock==='coil'){
    // Each coil rests on a cradle; its circular ends remain open.
    for(let j=0;j<(detail?3:2);j++){
     const p=z-1.66+j*1.63,h=.81+(j+i)%3*.08;
     for(const a of [-1,1]){
      const v=z-1.66+j*1.63+a*h*.57;
      k.beam('iron',iron,[x-1.79,y+.17,v],[x+1.69,y+.17,v],.21,.26);
     }
     k.add(coil,'iron',j%2?oxide:burnished,[x-.05,y+h+.23,p],[3.48,h,h],null,2.0);
    }
   }else{
    for(let row=0;row<4+i%2;row++){
     const xx=x+(i%2?.13:-.09)*row;
     k.slab('iron',row%2?oxide:iron,[xx,y+.35+row*.17,z],[6.53-row*.13,.16,4.25-row*.12]);
    }
   }
  }
  coil?.dispose();
 },{near:122,range:475,shadows:false});
}

// Cantilevered inspection bays face the scales. The opposing pair stays
// open for shunting. The cold-store headers run to three roof condensers.
function reeferService(k,at,detail){
 const zinc=0x96a096,green=0x416460,cream=0xb8b399,sill=0x535d59;
 const floor=footing(k,at,10.1,-3.5,4.17,26.06,.31);
 k.slab('sheet',green,[10.1,floor+2.18,-3.5],[3.91,4.36,25.74]);
 k.slab('concrete',concrete,[10.1,floor+4.47,-3.5],[4.37,.26,26.14]);
 for(const z of [-13.24,-6.51,.25,6.75]){
  k.slab('iron',sill,[8.02,floor+2.41,z],[.36,4.82,.29]);
  k.beam('iron',green,[8.02,floor+4.51,z],[2.57,floor+4.88,z],.23,.27);
  k.beam('iron',sill,[8.03,floor+3.06,z],[5.1,floor+4.72,z],.17);
 }
 k.slab('sheet',cream,[5.26,floor+4.94,-3.4],[5.9,.19,21.59],[0,0,-.068]);
 k.slab('iron',green,[2.4,floor+4.94,-3.4],[.29,.34,21.69]);
 for(const z of [-10,-3.25,3.5]){
  k.slab('iron',sill,[10.12,floor+5.19,z],[3.62,1.24,5.49]);
  k.round('sheet',cream,[10.12,floor+5.74,z],[10.12,floor+7.49,z],1.58);
  k.round('iron',zinc,[10.12,floor+7.47,z],[10.12,floor+7.74,z],1.78);
  k.round('iron',sill,[10.12,floor+7.72,z],[10.12,floor+7.77,z],1.43);
  k.slab('iron',iron,[8.12,floor+2.55,z],[.16,2.72,4.67]);
  if(detail)for(let i=0;i<8;i++)k.slab('iron',zinc,[8.03,floor+1.34+i*.34,z],[.23,.11,4.64],[0,0,.42]);
 }
 for(const z of [-19.8,16.2]){
  const y=footing(k,at,5.39,z,2.76,12.44,.21);
  shippingBox(k,5.39,y,z,z>0?0x67817e:cream,detail);
 }
}

function consolidationPad({place,ground}){
 const point=[713,620],yaw=Math.PI-1.02;
 place('North interchange / graded lorry inspection and refrigerated dispatch apron',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  shoreSlabs(k,at,{left:-9.4,right:13.0,start:-27,end:22.5});
  for(let z=-27;z<22.45;z+=4.2){
   const n=Math.min(22.5,z+4.2),x=12.8;
   const a=[x,at(x,z)+.24,z],b=[x,at(x,n)+.24,n];
   k.beam('concrete',concrete,a,b,.38,.47);
   k.beam('iron',0x636b5f,[11.76,at(11.76,z)+.12,z],[11.76,at(11.76,n)+.12,n],.22,.09);
  }
  for(const z of [-19.2,-7.2,4.8,16.8]){
   const x=5.39;
   for(const side of [-1,1]){
    const edge=x+side*2.02;
    k.beam('paint',0xa79b70,[edge,at(edge,z-5.31)+.101,z-5.31],[edge,at(edge,z+4.99)+.101,z+4.99],.10,.014);
   }
   const f=footing(k,at,x,z+5.08,4.59,.81,.16);
   k.slab('concrete',concrete,[x,f,z+5.08],[4.38,.19,.59]);
  }
  reeferService(k,at,detail);
  const scale=footing(k,at,-1.6,-14.1,3.29,16.34,.08);
  k.slab('iron',0x717570,[-1.6,scale+.03,-14.1],[3.03,.149,13.04]);
  for(const q of [-20.9,-7.25]){
   const rise=at(-1.6,q)+.07;
   k.beam('concrete',concrete,[-3.09,rise,q],[.05,rise,q],.49,.11);
   if(detail)for(const x of [-3.31,.11])
    k.round('iron',oxide,[x,at(x,q),q],[x,at(x,q)+.96,q],.117);
  }
 },{near:108,range:400});
}

const interchangeRoad=[[711,533],[732,525],[753,508],[773,497],[802,478],[819,458]];
const refrigeratedRoad=[[712,632],[726,625],[735,615],[746,607],[751,604]];
const coastalRoad=[[590,-660],[589,-691],[584,-718],[575,-745],[568,-767],
 [548,-793],[524,-813],[498,-833],[468,-854],[447,-866],[420,-875]];
const millApronRoad=[[558,-762],[551,-774],[531,-777],[512,-779],[496,-790],[479,-810],[453,-822]];
const loadingSpur=[[566,-770],[559,-777],[554,-786],[545,-797],[535,-803]];

export function buildTransitBelt(context,serviceStreet){
 const {place,ground}=context;
 serviceFrontage(context,{name:'North interchange / raised freight frontage and inspection access',
  start:2289,end:2423,nearEdge:15.0,farEdge:35.6,entrances:[[2308,2336],[2372,2404]]});
 serviceFrontage(context,{name:'Coastal steel works / continuous roadside retaining strip and lorry access',
  start:3912,end:4248,nearEdge:14.8,farEdge:38.9,entrances:[[3947,3989],[4027,4069],[4138,4170],[4204,4245]],
  gradeHeights:true});
 serviceStreet(context,'North interchange / road between the inspection lead and exchange',interchangeRoad,{width:8.9});
 serviceStreet(context,'North interchange / refrigerated dispatch service road',refrigeratedRoad,{width:7.6});
 consolidationPad(context);
 serviceStreet(context,'Coastal steel works / lorry distributor between transfer, rolling and dispatch',coastalRoad,{width:9.4});
 serviceStreet(context,'Coastal steel works / sheltered mill loading and west vehicle return',millApronRoad,{width:8.6});
 serviceStreet(context,'Coastal steel works / scale recovery loading and turn-out',loadingSpur,{width:7.2});
 railCurve(context,'North interchange / freight receipt rail and southern siding',exchangeLead,32);
 railCurve(context,'Coastal steel works / mill rail and dispatch approach',coastalLead,54);
 stockApron(context,{name:'Coastal steel works / cradled coil stock before the mill',point:[554,-717],yaw:.13,width:25,length:30,stock:'coil'});
 stockApron(context,{name:'Coastal steel works / plate inspection and dispatch racks',point:[493,-802],yaw:.73,width:31,length:37,stock:'plate'});
 stockApron(context,{name:'North interchange / secure heavy goods consolidation court',point:[752,466],yaw:-.78,width:32,length:47,stock:'plate'});
 const north=[704,536],yaw=.84;
 place('North interchange / paved transfer throat',north,yaw,(k,detail,y)=>{
  const at=localGround(ground,north,yaw,y);
  shoreSlabs(k,at,{left:-16,right:18,start:-11,end:12});
 },{near:97,range:430,shadows:false});
}
