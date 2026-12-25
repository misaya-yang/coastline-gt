import {footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {freightLead} from '../estuary-rail-and-materials.mjs';

const ballast=0x807d6c,cast=0xa39b88,dark=0x6e7469,iron=0x5b6b60;
const oxide=0x98714e;

export const returnDistrictBuildings=Object.freeze([
 {id:'return-west-power-forecourt',kind:'hydraulic',pack:'north',
  title:'Return waterfront / old compressor house beside rail receiving',point:[-43,-599],yaw:-2.75,range:645},
 {id:'return-civic-vehicle-check',kind:'market-hall',
  title:'Return waterfront / public vehicle checking and dispatch office',point:[41,-598],yaw:2.82,range:615,
  replaces:[34,-617],replacesName:'Access court / security and vehicle processing'},
 {id:'old-return-maintenance-works',kind:'maintenance',pack:'west-city',
  title:'Return waterfront / original wagon maintenance works',point:[135,-628],yaw:-1.36,range:735,
  replaces:[135,-625],replacesName:'South dyke / maintenance depot'},
 {id:'old-return-exchange-house',kind:'exchange',pack:'west-city',
  title:'Return waterfront / freight exchange and customs offices',point:[192,-399],yaw:-1.87,range:739,
  replaces:[191,-396],replacesName:'South dyke / municipal service hall'},
 {id:'return-through-warehouse',kind:'receiving',pack:'south',
  title:'Return waterfront / bonded rail receipt and transit hall',point:[222,-657],yaw:-1.52,range:675,
  replaces:[227,-670]},
 {id:'return-grain-finishing-works',kind:'coastal-mill',pack:'belt',
  title:'Return waterfront / roof-lit grain finishing and rail collection',point:[169,-586],yaw:-1.15,range:725,
  replaces:[169,-586],replacesName:'Outer industrial lots / separate silo and transfer galleries'},
 {id:'return-cable-machine-hall',kind:'handling',pack:'north',
  title:'Return waterfront / electrical works and cable-drum assembly hall',point:[84,-469],yaw:2.70,range:690,
  replaces:[82,-468],replacesName:'South dyke / electrical workshop'},
 {id:'return-civic-receiving-store',kind:'quay-store',
  title:'Return waterfront / municipal clearance and hold stores',point:[92,-398],yaw:2.80,range:658},
 {id:'return-valve-overhaul',kind:'open-workshop',
  title:'Return waterfront / valve overhaul and borough pump shop',point:[78,-531],yaw:1.55,range:625},
 {id:'return-power-lead',kind:'pump-exchange',
  title:'Return waterfront / surviving hydraulic accumulator and rail power',point:[168,-539],yaw:.32,range:720},
 {id:'return-cooperative-freight',kind:'coldstore',pack:'north',
  title:'Return waterfront / cooperative cold rooms and forwarding street',point:[224,-508],yaw:-2.75,range:680},
 {id:'return-exchange-east-engine',kind:'pump-exchange',
  title:'Return waterfront / exchange steam services and power tower',point:[241,-404],yaw:-1.4,range:715},
 {id:'return-city-borough-store',kind:'market-hall',
  title:'Return waterfront / borough stockroom at the return junction',point:[145,-296],yaw:-2.72,range:622},
 {id:'return-exchange-housing',kind:'worker-street',
  title:'Return waterfront / shift workers toward the city',point:[111,-281],yaw:2.41,range:590}
]);

function station(track,s,d){
 const q=track.sample(s);
 return [q.x+Math.cos(q.yaw)*d,q.z-Math.sin(q.yaw)*d,q.y];
}

function frontage({place,ground,track},{start,end,offset,width,label,entries,civic=false}){
 const sign=Math.sign(offset),inner=Math.abs(offset),outer=inner+width;
 for(let from=start;from<end-.1;from+=19.85){
  const to=Math.min(end,from+19.85),mid=(from+to)*.5,yaw=track.sample(mid).yaw;
  const origin=station(track,mid,(inner+2.21)*sign),c=Math.cos(yaw),s=Math.sin(yaw);
  place(label,origin,yaw,(k,detail,y)=>{
   const P=(arc,d,h=0,raw=false)=>{
    const [x,z,road]=station(track,arc,d*sign),dx=x-origin[0],dz=z-origin[1];
    const land=ground(x,z);
    const crest=Math.max(land+.11,road-1.74);
    const lift=Math.max(0,Math.min(1,(arc-start)/11.0,(end-arc)/12.7));
    return [dx*c-dz*s,(raw?land:land+(crest-land)*lift)-y+h,dx*s+dz*c];
   };
   const face=(tone,...q)=>k.face('concrete',tone,sign>0?q:q.reverse());
   for(let a=from;a<to-.02;a+=3.98){
    const b=Math.min(to,a+3.98);
    const mouth=entries.some(([lo,hi])=>(a+b)*.5>lo&&(a+b)*.5<hi);
    const ledge=P(a,inner,.092),end=P(b,inner,.092);
    face(dark,P(a,inner-.34,-.165,true),P(b,inner-.34,-.165,true),end,ledge);
    face(cast,P(a,inner,.08),P(b,inner,.08),P(b,inner+2.12,.09),P(a,inner+2.12,.08));
    const split=outer-3.28;
    face(civic?0x686e63:ballast,P(a+.013,inner+2.12,.085),P(b-.013,inner+2.12,.085),
     P(b-.013,split,.055),P(a+.013,split,.055));
    face(civic?0x8f907f:0x868779,P(a+.013,split,.055),P(b-.013,split,.055),
     P(b-.013,outer,.055),P(a+.013,outer,.055));
    k.beam('concrete',mouth?ballast:cast,ledge,end,.44,mouth?.21:.43);
    if(!mouth){
     k.beam('paint',0xab9f72,P(a+.14,inner+3.78,.105),P(b-.16,inner+3.78,.103),.118,.034);
     if(detail)k.beam('iron',iron,P(a+.13,outer-.32,.11),P(b-.10,outer-.32,.104),.18,.17);
    }
   }
  },{near:118,range:530,shadows:false});
 }
}

function court({place,ground},{point,yaw,width,length,name,stripe}){
 place(name,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),L=length*.5,W=width*.5;
  shoreSlabs(k,at,{left:-W,right:W,start:-L,end:L});
  if(stripe)freightLead(k,at,[W-4.22],-L+.12,L-.13,{cars:[],detail});
  for(let z=-L;z<L-.03;z+=4.87){
   const next=Math.min(L,z+4.87),x=-W+.31;
   k.beam('concrete',cast,[x,at(x,z)+.19,z],[x,at(x,next)+.19,next],.52,.36);
   if(!stripe&&Math.floor(z/.8)%3!==0)
    k.beam('paint',0xaa9c71,[x+6.79,at(x+6.79,z)+.101,z+.14],
     [x+6.79,at(x+6.79,next)+.101,next-.18],.12,.022);
  }
  for(const [z,count] of [[-L+13.2,3],[5.6,4],[L-10.3,2]]){
   const x=W-8.5,f=footing(k,at,x,z,5.15,7.97,.36);
   for(const adjust of [-1.56,1.56])
    k.slab('concrete',cast,[x+adjust,f+.12,z],[.40,.25,7.27]);
   for(let i=0;i<(detail?count:Math.ceil(count*.65));i++)
    k.slab('iron',i%2?oxide:iron,[x+i*.11,f+.36+i*.36,z+i*.08],[4.41-i*.15,.31,6.81-i*.22]);
  }
 },{near:126,range:615,shadows:false});
}

export function buildReturnDistrict(context){
 for(const plan of [
  {start:5207,end:5328,offset:-15.4,width:15.95,label:'Return waterfront / protected check-in and outward service street',entries:[[5236,5264],[5290,5312]],civic:true},
  {start:5324,end:5463,offset:15.3,width:14.8,label:'Return waterfront / lower works road to railway maintenance',entries:[[5364,5393],[5422,5444]]},
  {start:5355,end:5462,offset:-15.2,width:12.8,label:'Return waterfront / check-house and electrical works approach',entries:[[5363,5390],[5416,5448]],civic:true},
  {start:5492,end:5671,offset:-15.1,width:13.8,label:'Return waterfront / municipal receiving street and drainage edge',entries:[[5504,5531],[5573,5611],[5634,5656]],civic:true}
 ])frontage(context,plan);
 for(const plan of [
  {point:[-40,-623],yaw:1.41,width:12.3,length:68.3,stripe:true,name:'Return waterfront / compressor rail and driver intake apron'},
  {point:[109,-660],yaw:1.26,width:18,length:55.2,stripe:true,name:'Return waterfront / wheel shop and covered receipt rail court'},
  {point:[104,-443],yaw:.45,width:16.2,length:52.7,stripe:false,name:'Return waterfront / cable works controlled service road'},
  {point:[193,-525],yaw:1.24,width:16.3,length:46.5,stripe:true,name:'Return waterfront / cooperative cold-chain cross court'},
  {point:[183,-461],yaw:.48,width:17.8,length:46.4,stripe:false,name:'Return waterfront / harbour exchange and civic loading apron'},
  {point:[139,-326],yaw:.29,width:13.1,length:37.7,stripe:false,name:'Return waterfront / last mile and borough stockroom approach'}
 ])court(context,plan);
}
