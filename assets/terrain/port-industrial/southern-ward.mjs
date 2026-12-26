import {footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {freightLead} from '../estuary-rail-and-materials.mjs';
import {OUTER_HARBOUR,SOUTH_FITTING_POCKET} from '../estuary-landform.mjs';
import {buildRepairWardBerths} from './repair-ward-berths.mjs';

const iron=0x606b64,redOxide=0x997357,steel=0x798880;
const paving=0x919187,kerb=0xa49980,serviceAsphalt=0x666b64,ballast=0x847e6a;

export const southWardBuildings=Object.freeze([
 {id:'east-lift-plate-shop',kind:'coastal-mill',pack:'belt',title:'East slip / far-bank forming mill',
  point:[652,-988],yaw:-.51,range:756},
 {id:'east-lift-headworks',kind:'hydraulic',pack:'north',title:'East slip / hydraulic winch drive',
  point:[699,-953],yaw:-.7,range:720},
 {id:'east-lift-fabrication',kind:'hull-hall',pack:'south',title:'East slip / block assembly and transfer',
  point:[747,-917],yaw:-.94,range:760},
 {id:'east-lift-engineering',kind:'maintenance',pack:'west-city',title:'East slip / pipe fitters and parts store',
  point:[792,-885],yaw:-.96,range:647},
 {id:'east-slip-receipt',kind:'receiving',pack:'south',title:'East slip / covered berth transit hall',
  point:[676,-667],yaw:-1.39,replaces:[674,-668],range:630},
 {id:'south-hull-repair',kind:'hull-hall',pack:'south',title:'South slip / open heavy hull assembly and fitting shed',
  point:[381,-975],yaw:.14,replaces:[352,-997],range:610},
 {id:'south-long-store',kind:'dispatch',pack:'south',title:'South fitting ward / railway bonded warehouse and inspection bays',
  point:[177,-884],yaw:-2.66,range:540},
 {id:'western-breakbulk',kind:'dispatch',pack:'south',title:'Western return / dispatch street and weighbridge store',
  point:[-175,-923],yaw:.47,replaces:[-179,-927],range:550},
 {id:'western-equipment',kind:'open-workshop',title:'Western return / tug yard mechanical workshop',
  point:[-115,-815],yaw:-2.61,range:370}
]);

const accessWays=[
 // Read from east to west: entry yards, narrower basin edge, open plate
 // transfer court, bulk chain and the controlled exit beside the harbour.
 {type:'receiving',sign:-1,from:3860,to:4028,near:14.7,far:40.3,entry:[[3894,3917],[3978,4013]]},
 {type:'basin',sign:-1,from:4041,to:4220,near:14.7,far:30.1,entry:[[4050,4083],[4120,4150]]},
 {type:'assembly',sign:1,from:4235,to:4507,near:14.7,far:34.3,entry:[[4271,4304],[4368,4410],[4454,4491]]},
 {type:'slip',sign:-1,from:4250,to:4535,near:15.7,far:33.80,entry:[[4280,4324],[4376,4417],[4464,4501]]},
 {type:'rail',sign:1,from:4510,to:4835,near:15.2,far:35.4,entry:[[4562,4610],[4683,4723],[4774,4810]]},
 {type:'dispatch',sign:-1,from:4682,to:5027,near:15.1,far:40.1,entry:[[4745,4789],[4830,4874],[4936,4961],[4993,5012]]},
 {type:'repair',sign:1,from:4827,to:5041,near:15.1,far:31.8,entry:[[4856,4899],[4936,4966],[5003,5029]]}
];

function shoulder({place,track,ground},site){
 const {type,sign,from,to,near,far,entry}=site;
 const upright=sign===1;
 const widths=upright?[near,near+1.52,near+8.05,near+8.71,far]:[near,near+1.54,near+8.62,near+9.13,far];
 const at=(s,d)=>{
  const q=track.sample(s);
  return [q.x+d*sign*Math.cos(q.yaw),q.z-d*sign*Math.sin(q.yaw)];
 };
 for(let u=from;u<to;u+=42.5){
  const v=Math.min(u+42.5,to),mid=(u+v)*.5;
  const origin=at(mid,near+5.47),yaw=track.sample(mid).yaw;
  place('South working ward / '+type+' continuous boundary and truck access',origin,yaw,(k,detail,y)=>{
   const c=Math.cos(yaw),sin=Math.sin(yaw);
   const point=(s,d,h)=>{
    const [x,z]=at(s,d);
    const dx=x-origin[0],dz=z-origin[1];
    return [c*dx-sin*dz,ground(x,z)-y+h,dx*sin+c*dz];
   };
   const up=(p,d)=>[p[0],p[1]+d,p[2]];
   const surface=(a,b,w,z,t,h0,h1=h0)=>{
    const pts=[point(a,w,h0),point(b,w,h0),point(b,z,h1),point(a,z,h1)];
    if(!upright)pts.reverse();
    k.face('concrete',t,pts);
   };
   for(let a=u;a<v-.02;a+=3.4){
    const b=Math.min(v,a+3.4);
    const enter=entry.some(([p,q])=>a>=p&&b<=q);
    const endBlend=Math.min(1,.35+(a-from)/22,.35+(to-b)/22);
    const [front,d1,d2,d3,back]=widths.map(d=>near+(d-near)*endBlend);
    const groundTop=(s,d)=>point(s,d,0)[1]+y;
    if(Math.min(groundTop(a,d2),groundTop(b,d2))<.70)continue;
    let rear=back;
    // Stop asphalt short of the slope break at the tidal bank.
    while(rear>d3+.46&&Math.min(groundTop(a,rear),groundTop(b,rear))<1.03)rear-=.8;
    surface(a,b,front,d1,type==='basin'?0x8b8979:ballast,.084,.155);
    surface(a,b,d1,d2,serviceAsphalt,.155,.121);
    surface(a,b,d2,d3,0x969389,.125,.14);
    if(rear>d3+.49){
     const tone=type==='assembly'||type==='receiving'?(Math.cos(a*.039)>.1?0x918776:0x848376):paving;
     surface(a+.012,b-.012,d3+.025,rear,tone,.14,.10);
     // Beam at the main datum rather than outlining the face across drainage.
     const q0=point(a,rear-.03,.12),q1=point(b,rear-.03,.12);
     k.beam('concrete',ballast,q0,q1,.31,.28);
    }
    const l=point(a,front+.22,.19),r=point(b,front+.22,.19);
    k.beam('concrete',kerb,l,r,.29,enter?.13:.39);
    // Fence the controlled parcels on the apron boundary, set back at gates.
    if(!enter&&endBlend>.88&&(type==='dispatch'||type==='receiving'||type==='rail')){
     k.beam('iron',iron,up(l,.10),up(l,1.21),.086,.092);
     k.beam('iron',steel,up(l,1.21),up(r,1.21),.069,.082);
     if(detail)k.beam('iron',iron,up(l,.72),up(r,.72),.048,.052);
    }
    if(enter&&detail&&Math.floor(a*4)%2===0){
     k.beam('paint',0xaaa37a,point(a+.19,d1+.24,.16),point(b-.07,d2-.22,.149),.111,.022);
    }
    if(!enter&&type!=='basin'&&detail&&Math.floor(a*5)%7===0){
     const drain=point(a+.30,d2+.12,.133);
     k.slab('iron',iron,drain,[.42,.058,.61]);
    }
   }
  },{near:110,range:475,shadows:false});
 }
}

// The heat treatment line shares one flue and one dust collector bank,
// behind the covered assembly halls. Pipes run over the plate transfer lane.
function rollingPlant({place,ground}){
 const point=[697,-999],yaw=.94;
 place('East slip / flue, recuperators and plate mill trunking',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  shoreSlabs(k,at,{left:-12,right:11,start:-22,end:38});
  const top=footing(k,at,0,3,17.4,39.1,.42);
  const stack=(x,z,h,tone)=>{
   const base=footing(k,at,x,z,6.13,6.13,.60);
   k.slab('concrete',paving,[x,base+1.87,z],[5.13,3.74,5.13]);
   const joints=[3.67,h*.32,h*.57,h*.83,h];
   for(let i=1;i<joints.length;i++){
    const a=base+joints[i-1],b=base+joints[i],r=2.55-.31*i;
    k.round('enamel',tone,[x,a,z],[x,b,z],r);
    k.round('iron',steel,[x,b-.31,z],[x,b+.15,z],r+.12);
    if(i===2||i===4){
     k.round('iron',iron,[x,b-.97,z],[x,b-.66,z],r+.81);
     for(let j=0;j<10;j++){
      const p=i=>[x+(r+.71)*Math.cos(i*Math.PI/5),b+.45,z+(r+.71)*Math.sin(i*Math.PI/5)];
      const v=p(j);
      k.beam('iron',iron,[v[0],b-.81,v[2]],v,.107);
      k.beam('iron',iron,v,p(j+1),.086);
     }
    }
   }
  };
  stack(-5.4,-11.19,41.32,0x9b694f);
  stack(5.2,-4.47,29.14,0x9e9682);
  for(const [x,z] of [[-4.3,3],[-4.3,12],[4.14,6.6],[4.14,15.71]]){
   for(const s of [-1,1])for(const t of [-1,1]){
    const a=x+s*2.32,b=z+t*2.34;
    k.slab('iron',iron,[a,top+3.48,b],[.58,6.96,.57]);
    k.beam('iron',redOxide,[a,top+.71,b],[a,top+6.35,z-t*2.33],.22);
   }
   k.round('vessel',0xa29c8a,[x,top+6.45,z],[x,top+20.43,z],3.49);
   for(const h of [6.66,15.43,20.42])
    k.round('iron',iron,[x,top+h-.28,z],[x,top+h,z],3.66);
   k.round('iron',steel,[x,top+20.36,z],[x,top+22.24,z],.96);
   k.round('iron',steel,[x,top+22.20,z],[0,top+22.20,z],.94);
  }
  k.round('iron',steel,[0,top+22.14,-11.17],[0,top+22.14,16.09],1.31);
  for(const [x,z] of [[-5.4,-11.19],[5.20,-4.47]])
   k.round('iron',steel,[x,top+22.14,z],[0,top+22.14,z],1.14);
  for(let z=20.4;z<=81;z+=9.6){
   for(const x of [-2.6,2.6]){
    const f=footing(k,at,x,z,1.62,1.66,.32);
    k.beam('iron',iron,[x,f,z],[x,top+9.08,z],.43,.49);
    k.beam('iron',redOxide,[x,top+4.89,z],[x*.13,top+9.07,z],.236);
   }
   k.slab('iron',steel,[0,top+9.16,z],[6.19,.61,.56]);
  }
  for(const [x,r] of [[-1.21,.91],[1.11,.68]]){
   const h=top+9.42+r;
   k.round('enamel',0x9e9176,[x,h,15.66],[x,h,78.7],r);
   k.round('enamel',0x9e9176,[x,h,78.67],[x,at(x,78.67)-.11,78.67],r);
   if(detail)for(let z=21.6;z<76;z+=6.18)
    k.round('iron',steel,[x,h,z],[x,h,z+.23],r+.10);
  }
 },{near:221,range:938,shadows:false});
}

function loadingRoad({place,ground},site){
 const {title,point,yaw,L,W,style}=site;
 place(title,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),l=L*.5,w=W*.5;
  shoreSlabs(k,at,{left:-w,right:w,start:-l,end:l,light:style==='inspection'});
  const H=(x,z,h)=>[x,at(x,z)+h,z];
  // Lane, loading deck and pavement read across the whole lot. Parks are
  // kept distinct from the route-side movement aisle and the rail slot.
  for(const x of [-w+.45,w-.44])for(let z=-l;z<l-.04;z+=6.31){
   const q=Math.min(l,z+6.31);
   k.beam('concrete',kerb,H(x,z,.14),H(x,q,.14),.39,.36);
  }
  for(let z=-l+4.1;z<l-5;z+=9.82){
   k.beam('paint',0xb29e6b,H(-w+3.7,z,.101),H(-w+3.7,z+6.25,.101),.10,.012);
  }
  if(style==='rail'){
   const center=w-4.80;
   freightLead(k,at,[center],-l+1.3,l-1.14,{cars:[],detail});
   for(const x of [center-1.09,center+1.09])for(let z=-l+2.0;z<l-2.4;z+=4.81){
    const q=Math.min(l-2.39,z+4.81);
    k.beam('concrete',0x858479,H(x,z,.188),H(x,q,.188),.35,.18);
   }
   return;
  }
  const a=w-7.8;
  if(style==='inspection'){
   const scale=footing(k,at,a,-5.1,3.54,16.9,.18);
   k.slab('iron',0x697470,[a,scale+.05,-5.1],[3.30,.13,16.17]);
  }
  for(let z=-l+6.4;z<l-6.0;z+=10.23){
   const c=w-9.71;
   k.beam('paint',0xa99d73,H(c-3.21,z,.101),H(c+6.70,z,.101),.107,.019);
   if(style==='staging'){
    const f=footing(k,at,a,z+.85,7.45,2.84,.25);
    for(const x of [a-2.89,a+2.89]){
     k.slab('concrete',kerb,[x,f+.149,z+.85],[.49,.31,2.38]);
     k.beam('iron',steel,[x,f+.31,z-1.01],[x,f+.84,z+1.15],.12,.13);
    }
    for(let i=0;i<(detail?3:2);i++){
     k.slab('iron',i%2?redOxide:iron,[a+i*.08,f+.44+i*.13,z+.91],[6.62-i*.28,.12,1.97]);
    }
   }
  }
 },{near:132,range:510,shadows:false});
}

function spineTransfer({place,ground,track},s,d,title,style){
 const p=track.sample(s),yaw=p.yaw;
 const point=[p.x+d*Math.cos(yaw),p.z-d*Math.sin(yaw)];
 place(title,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  const a=-8.8,b=9.7, length=style==='pipes'?40:33.8;
  const top=at(0,0)+(style==='pipes'?7.98:8.45);
  for(const z of [-length*.43,-length*.14,length*.16,length*.43]){
   for(const x of [a,b]){
    const base=footing(k,at,x,z,1.39,1.78,.36);
    k.slab('iron',iron,[x,base+.071,z],[1.1,.14,1.23]);
    k.beam('iron',redOxide,[x,base+.13,z],[x,top,z],.34,.52);
    k.beam('iron',iron,[x,top-2.58,z],[x-Math.sign(x)*2.73,top-.07,z],.19,.25);
   }
   k.beam('iron',steel,[a-.27,top,z],[b+.24,top,z],.52,.66);
  }
  for(const x of [a+.30,b-.28])for(const h of [-.26,.22]){
   k.beam('iron',steel,[x,top+h,-length*.47],[x,top+h,length*.47],.31,.085);
  }
  if(style==='pipes'){
   for(const [i,dx] of [-.99,-.43,.39,1.21].entries()){
    const h=top+.72+i*.09;
    k.round('iron',i===1?redOxide:steel,[a+dx,h,-length*.64],[a+dx,h,length*.67],.27-i*.024);
    if(detail)for(const z of [-12.7,-3.25,8.32,16.54]){
     k.round('iron',iron,[a+dx,h,z],[a+dx,h,z+.103],.32-i*.024);
    }
   }
   k.slab('sheet',0x89948b,[b-1.92,top+.18,2.85],[3.52,.18,length*.93],[0,0,-.09]);
  }else{
   k.slab('sheet',0x85948a,[.45,top+.47,0],[19.36,.23,length],[0,0,-.046]);
   k.slab('sheet',0x60716a,[b-.18,top-1.23,0],[.14,1.74,length*.97]);
   k.beam('iron',redOxide,[a,top-1.96,-.61],[b,top-1.96,-.61],.36,.56);
   const f=footing(k,at,4.75,9.61,5.89,6.85,.28);
   k.slab('concrete',paving,[4.75,f+.47,9.61],[5.12,.88,6.37]);
  }
 },{near:125,range:555,shadows:false});
}

function wharfSide({place,ground,tide},point,end,yaw){
 const concreteTop=tide+2.68;
 place('South slip / shipyard wall and piled delivery walk',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),top=concreteTop-y;
  k.slab('concrete',0xa6a18d,[0,top-.20,0],[3.20,.44,end]);
  const footingY=tide-y-4.02;
  k.slab('concrete',0x797f73,[.74,(top+footingY)*.5,0],[1.68,top-footingY,end-.02]);
  for(let z=-end*.5+2.75;z<end*.5;z+=6.30){
   k.slab('concrete',0x888b7d,[.95,top-.81,z],[1.36,1.52,1.57]);
   k.slab('rubber',0x363e39,[-.20,top-.89,z],[.49,1.58,1.13]);
   k.round('iron',iron,[.81,top,z],[.81,top+.61,z],.18);
   if(detail)k.round('iron',redOxide,[.81,top+.55,z],[.81,top+.66,z],.25);
  }
  for(let z=-end*.5;z<end*.5-.02;z+=4.94){
   const n=Math.min(end*.5,z+4.94),x=1.65;
   if(Math.min(at(x,z),at(x,n))<top-.84)continue;
   k.face('concrete',paving,[[x,top,z],[x,top,n],[3.63,at(3.63,n)+.06,n],[3.63,at(3.63,z)+.06,z]]);
  }
 },{near:146,range:680,shadows:false,datum:tide});
}

function pilotJetty({place,track,ground},station){
 const road=track.sample(station),yaw=road.yaw-.115,d=-36.4;
 const site=[road.x+d*Math.cos(road.yaw),road.z-d*Math.sin(road.yaw)];
 const tide=OUTER_HARBOUR.tide;
 place('Western return / stepped revetment, pilot store and landing',site,yaw,(k,detail,y)=>{
  const at=localGround(ground,site,yaw,y),top=tide-y+2.80;
  const length=48.88,half=length*.5;
  for(let z=-half;z<half-.01;z+=5.65){
   const n=Math.min(half,z+5.65),mid=(z+n)*.5;
   k.slab('concrete',paving,[0,top-.27,mid],[15.86,.55,n-z+.06]);
   k.slab('concrete',0x817d70,[5.59,top-.57,mid],[3.62,.72,n-z+.06]);
   k.slab('concrete',0x77796b,[8.37,top-.94,mid],[2.09,.71,n-z+.05]);
   for(const x of [-6.1,-.45,6.72]){
    const base=Math.min(at(x,mid)-.5,tide-y-.69);
    k.round('concrete',0x7e8072,[x,base,mid],[x,top-.48,mid],.58);
   }
   k.slab('rubber',0x505a50,[-7.99,top-.56,mid],[.32,1.13,1.35]);
   if(at(9.39,n)>top-2.8){
    k.face('concrete',ballast,[[8.37,top-.61,z],[8.37,top-.61,n],[11.18,at(11.18,n)+.08,n],[11.18,at(11.18,z)+.08,z]]);
   }
  }
  const peak=top+7.41,eave=top+5.50;
  k.slab('concrete',0xa6907b,[-1.87,top+2.54,-11.29],[8.87,5.08,19.86]);
  for(const z of [-17.7,-10.57,-3.74]){
   k.slab('concrete',0x857362,[2.63,top+1.61,z],[.29,2.69,4.92]);
   k.slab('glass',0x657c74,[2.79,top+3.54,z],[.11,1.61,4.54]);
   k.beam('iron',iron,[2.98,top+2.81,z-2.37],[2.98,top+2.81,z+2.37],.12,.11);
  }
  for(const side of [-1,1]){
   k.slab('sheet',0x687975,[-1.84+side*2.29,(eave+peak)*.5,-11.11],[5.19,.26,21.28],[0,0,-side*.36]);
   const x=-1.84+side*4.71;
   k.beam('iron',iron,[x,eave,-21.91],[x,eave,-.40],.17,.19);
  }
  const h=top+4.58;
  for(const z of [3.43,10.83,19.26]){
   for(const x of [-5.33,2.64]){
    k.slab('concrete',kerb,[x,top+.26,z],[.83,.53,.80]);
    k.beam('iron',redOxide,[x,top+.51,z],[x,h,z],.216,.283);
    if(detail)k.beam('iron',iron,[x,h-1.0,z],[x-Math.sign(x)*1.19,h-.17,z],.088,.125);
   }
   k.beam('iron',steel,[-5.55,h,z],[2.81,h,z],.21,.27);
  }
  k.slab('sheet',0x879087,[-1.32,h+.11,11.45],[9.0,.18,17.8],[0,0,.086]);
  k.round('iron',iron,[-5.56,top,21.90],[-5.56,top+.61,21.90],.194);
 },{near:138,range:520,shadows:false,datum:tide});
}

export function buildSouthernWard(context){
 for(const site of accessWays)shoulder(context,site);
 rollingPlant(context);
 for(const site of [
  {title:'East slip / heavy rail feeding the plate and hull shops',point:[699,-913],yaw:.94,L:160,W:16.4,style:'rail'},
  {title:'East slip / paved between shore cranes and covered transit',point:[659,-663],yaw:.11,L:125,W:18.6,style:'inspection'},
  {title:'South slip / heavy widened plate transfer rail court',point:[431,-942],yaw:-1.98,L:61,W:15.0,style:'rail'},
  {title:'South fitting ward / rolling-stock interchange and truck staging',point:[218,-875],yaw:-1.17,L:91,W:29.8,style:'staging'},
  {title:'Bulk turn / elevated loading and wagon feed',point:[47,-933],yaw:1.58,L:113,W:20.7,style:'rail'},
  {title:'Western return / outgoing vehicle inspection and freight parking',point:[-145,-903],yaw:-1.21,L:94,W:22.3,style:'inspection'},
  {title:'Western return / protected equipment turnaround',point:[-96,-823],yaw:-1.12,L:66.7,W:28.4,style:'staging'}
 ])loadingRoad(context,site);
 spineTransfer(context,3987,-37,'East slip / high utility crossing and vessel hose distribution','pipes');
 spineTransfer(context,4473,38,'South fitting ward / shared protected transfer cover over service aisle','cover');
 spineTransfer(context,4861,-37,'Western return / inspection shelter over lorry access','cover');
 buildRepairWardBerths(context);
 pilotJetty(context,5014);
 const {left,right,head,mouth}=SOUTH_FITTING_POCKET,middle=(head+mouth)*.5;
 const berth={...context,tide:OUTER_HARBOUR.tide};
 wharfSide(berth,[(left+right)*.5,head],right-left,-Math.PI/2);
 wharfSide(berth,[left,middle],head-mouth,Math.PI);
 wharfSide(berth,[right,middle],head-mouth,0);
}
