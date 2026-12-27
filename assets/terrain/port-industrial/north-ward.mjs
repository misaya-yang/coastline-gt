import {footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {freightLead} from '../estuary-rail-and-materials.mjs';

const stone=0x958d79,seal=0x76796d,steel=0x5f6d60;
const ballast=0x7d7768,rust=0x8f6b53,slabWarm=0xa39780;

export const northWardBuildings=Object.freeze([
 {id:'north-fire-mains',kind:'hydraulic',pack:'north',title:'North basin / brick fire-mains pumping station and later generator room',
  point:[367,739],yaw:-.28,range:545},
 {id:'north-bonded-intake',kind:'bonded',pack:'north',title:'North basin / two-level bonded receiving warehouse',
  point:[431,838],yaw:.19,replaces:[432,838],replacesName:'North terminal / bonded warehouse',range:610},
 {id:'north-reefer-supply',kind:'coldstore',pack:'north',title:'North interchange / compressor plant and insulated loading bays',
  point:[521,824],yaw:.20,replaces:[518,828],replacesName:'North terminal / reefer works',range:610},
 {id:'north-dock-utilities',kind:'hydraulic',pack:'north',title:'North interchange / dock hydraulic and emergency power station',
  point:[552,977],yaw:2.85,replaces:[550,968],replacesName:'North terminal / inbound inspection shed',range:590},
 {id:'north-customs-receipt',kind:'exchange',pack:'west-city',title:'North interchange / Customs examination hall and public bonded floor',
  point:[662,1011],yaw:2.96,replaces:[662,1011],replacesName:'North terminal / customs transit shed',range:630},
 {id:'north-vehicle-works',kind:'handling',pack:'north',title:'North interchange / heavy carriage works and runway cranes',
  point:[751,973],yaw:-1.64,range:650},
 {id:'north-dispatch-plant',kind:'coldstore',pack:'north',title:'North interchange / cooled freight dispatch and truck service',
  point:[799,807],yaw:-1.67,replaces:[778,807],replacesName:'North terminal / truck sorting bay',range:595},
 {id:'north-quay-warehouse',kind:'quay-store',title:'North interchange / old dock-side sorting and packing warehouse',
  point:[559,733],yaw:1.31,replaces:[559,733],replacesName:'North terminal / cross-dock',range:570}
]);

const frontage=[
 {key:'Basin fire mains',side:1,start:1311,end:1438,near:16.5,edge:46.0,open:[[1349,1395]],style:'historic'},
 {key:'Bonded intake',side:1,start:1533,end:1773,near:21.8,edge:45.3,open:[[1548,1581],[1624,1671],[1711,1744]],style:'receiving'},
 {key:'Inlet light freight',side:-1,start:1594,end:1858,near:15.6,edge:42.8,open:[[1628,1665],[1711,1753],[1809,1842]],style:'industrial'},
 {key:'Northern interchange loop',side:1,start:1779,end:2042,near:16.9,edge:40.9,open:[[1789,1822],[1911,1946],[1990,2023]],style:'forklift'},
 // The outbound ramp crosses the old lower siding. Finish each end as
 // an access instead of laying a continuous loading deck through the ramp.
 {key:'Customs and outbound cold chain',side:-1,start:1871,end:2025,near:16.7,edge:43.7,open:[[1912,1950],[1997,2025]],style:'receiving'},
 {key:'Customs and outbound cold chain',side:-1,start:2071,end:2119,near:16.7,edge:43.7,open:[[2071,2105]],style:'receiving'},
 {key:'Town-side cargo inspection',side:1,start:2049,end:2261,near:16.05,edge:41.2,open:[[2067,2108],[2177,2206],[2223,2250]],style:'historic'}
];

const atCourse=(track,station,distance)=>{
 const q=track.sample(station);
 return [q.x+Math.cos(q.yaw)*distance,q.z-Math.sin(q.yaw)*distance];
};

function frontageStreet({place,ground,track},plan){
 const {key,side,start,end,near,edge,open,style}=plan;
 const chunk=style==='historic'?34:40;
 for(let from=start;from<end;from+=chunk){
  const until=Math.min(end,from+chunk),mid=(from+until)*.5,origin=atCourse(track,mid,side*(near+7.4));
  const yaw=track.sample(mid).yaw;
  place('North working district / '+key+' apron and grade break',origin,yaw,(k,detail,y)=>{
   const c=Math.cos(yaw),sin=Math.sin(yaw);
   const point=(s,horizontal,height=0)=>{
    const [x,z]=atCourse(track,s,side*horizontal),dx=x-origin[0],dz=z-origin[1];
    return [c*dx-sin*dz,ground(x,z)-y+height,dx*sin+c*dz];
   };
   const up=(p,h)=>[p[0],p[1]+h,p[2]];
   const strip=(a,b,c,d,color)=>{
    const pts=[a,b,c,d];
    if(side<0)pts.reverse();
    k.face('concrete',color,pts);
   };
   for(let s=from;s<until-.045;s+=4.0){
    const t=Math.min(until,s+4.0);
    const entry=open.some(([a,b])=>s>=a&&t<=b);
    const fade=Math.min(1,.26+(s-start)/14,.26+(end-t)/14);
    const isSteep=q=>point(q,near)[1]-point(q,near+16)[1]>1.82;
    const lowerApron=style==='forklift'||isSteep(s)||isSteep(t);
    const first=Math.max(lowerApron?30.8:27.65,near+3.6),laneEnd=first+6.19;
    const d1=near+(first-near)*fade,d2=near+(laneEnd-near)*fade;
    const d3=near+(laneEnd+1.45-near)*fade;
    let back=near+fade*(edge-near);
    if(Math.min(point(s,d2)[1]+y,point(t,d2)[1]+y)<.82)continue;
    while(back>d3+.7&&Math.min(point(s,back)[1]+y,point(t,back)[1]+y)<.91)back-=.82;
    const grade=q=>point(q,laneEnd,.12)[1];
    const pavement=(q,x,h)=>{
     const p=point(q,x,.058);
     p[1]=Math.max(p[1],grade(q)+h);
     return p;
    };
    const wall=near+(d1-near)*.83;
    const atToe=(q,h)=>pavement(q,wall,h);
    const toeA=atToe(s,.019),toeB=atToe(t,.019);
    const wallA=point(s,wall,.30),wallB=point(t,wall,.30);
    if(lowerApron){
     if(fade<.53)continue;
     // Leave the retained bank exposed. Pave only the lower siding apron,
     // following the surveyed grade under the tyre path.
     const lower=(q,x,h)=>point(q,x,h+.113);
     strip(lower(s,d1,0),lower(t,d1,0),lower(t,d2,0),lower(s,d2,0),seal);
     k.beam('concrete',ballast,lower(s,d1,.094),lower(t,d1,.094),.37,.20);
     k.beam('concrete',stone,lower(s,d2,.10),lower(t,d2,.10),.32,.21);
     continue;
    }
    for(let u=near;u<wall-.02;u+=1.18){
     const v=Math.min(wall,u+1.18);
     strip(point(s,u,.058),point(t,u,.058),point(t,v,.061),point(s,v,.061),ballast);
    }
    strip(wallA,wallB,toeB,toeA,style==='historic'?0x827561:0x898475);
    strip(toeA,toeB,pavement(t,d1,.028),pavement(s,d1,.028),ballast);
    strip(pavement(s,d1,.028),pavement(t,d1,.028),pavement(t,d2,0),pavement(s,d2,0),seal);
    strip(pavement(s,d2,0),pavement(t,d2,0),pavement(t,d3,-.027),pavement(s,d3,-.027),
     style==='industrial'?ballast:0x8d897a);
    if(back>d3+.39){
     const concrete=style==='historic'?0x93846d:style==='receiving'?0x8e9084:0x807f71;
     const q=s+.015,n=t-.015;
     strip(pavement(q,d3+.025,-.028),pavement(n,d3+.025,-.028),pavement(n,back,-.063),pavement(q,back,-.063),concrete);
    }
    const edgeA=up(wallA,entry?.013:.105),edgeB=up(wallB,entry?.013:.105);
    k.beam('concrete',stone,edgeA,edgeB,.29,entry?.16:.43);
    const curbA=pavement(s,d2,.106),curbB=pavement(t,d2,.106);
    k.beam('concrete',slabWarm,curbA,curbB,.26,.183);
    if(!entry&&fade>.92&&(style==='receiving'||style==='industrial')){
     k.beam('iron',steel,up(edgeA,.12),up(edgeA,1.14),.089,.096);
     k.beam('iron',steel,up(edgeA,1.14),up(edgeB,1.14),.074,.091);
     if(detail)k.beam('iron',steel,up(edgeA,.56),up(edgeB,.56),.046,.065);
    }
    if(entry&&detail&&Math.round((s-from)/4)%2===0){
     k.beam('paint',0xaba179,pavement(s+.16,d1+.22,.039),pavement(t-.13,d2-.30,.027),.103,.020);
    }else if(detail&&Math.round((s-from)/4)%3===1){
     k.slab('iron',steel,pavement(s+.73,d2+.23,.013),[.37,.054,.78]);
    }
   }
  },{near:109,range:405,shadows:false});
 }
}

function assemblyCourt({place,ground},site){
 const {name,point,yaw,width,length,rail,heavy}=site;
 place('North working district / '+name,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),w=width*.5,l=length*.5;
  const P=(x,z,h)=>[x,at(x,z)+h,z];
  shoreSlabs(k,at,{left:-w,right:w,start:-l,end:l,light:heavy});
  if(rail){
   const center=w-4.12;
   freightLead(k,at,[center],-l+.27,l-.17,{cars:[],detail});
   for(const x of [center-1.15,center+1.13])for(let z=-l;z<l-.02;z+=5.83){
    const n=Math.min(l,z+5.83);
    k.beam('concrete',stone,P(x,z,.17),P(x,n,.17),.27,.21);
   }
  }
  for(let z=-l+4.50;z<l-4.7;z+=11.40){
   const left=-w+1.94,right=left+8.60,pile=right-2.15;
   k.beam('paint',0xa69a73,P(left,z,.103),P(right,z,.103),.093,.02);
   if(heavy&&Math.round((z+l)/11.4)%2===0){
    const f=footing(k,at,pile,z+1.90,4.78,3.88,.20);
    for(const t of [-1.66,1.66]){
     k.slab('concrete',stone,[pile+t,f+.10,z+1.91],[.43,.20,3.14]);
     k.beam('iron',steel,[pile+t,f+.23,z+.12],[pile+t,f+.84,z+3.70],.13,.18);
    }
    for(let i=0;i<(detail?4:2);i++){
     k.slab('iron',i%2?rust:steel,[pile+i*.10,f+.38+.14*i,z+1.87],[3.38-i*.19,.12,2.75]);
    }
   }else{
    const f=footing(k,at,right,z+1.21,.85,1.24,.20);
    k.slab('concrete',stone,[right,f+.075,z+1.24],[.72,.17,1.05]);
   }
  }
 },{near:120,range:415,shadows:false});
}

function utilityCrossing({place,ground},point,yaw,run){
 place('North working district / supported water, power and chilled-goods line',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),l=run*.5,top=at(0,0)+6.84;
  for(let z=-l+3.9;z<l-1.13;z+=10.45){
   for(const x of [-2.11,2.12]){
    const f=footing(k,at,x,z,1.12,1.36,.32);
    k.slab('iron',steel,[x,f+.091,z],[.75,.184,.78]);
    k.beam('iron',steel,[x,f+.23,z],[x,top,z],.29,.36);
    k.beam('iron',rust,[x,f+3.47,z],[x-Math.sign(x)*1.16,top-.29,z],.146,.17);
   }
   k.beam('iron',steel,[-2.31,top-.14,z],[2.31,top-.14,z],.22,.27);
  }
  for(const [i,x] of [-1.33,-.46,.47,1.41].entries()){
   const rise=top+.32+i*.088,r=.276-i*.037;
   k.round('iron',i%2?steel:rust,[x,rise,-l],[x,rise,l],r);
   if(detail)for(let z=-l+3.96;z<l-1.9;z+=8.21){
    k.round('iron',steel,[x,rise,z],[x,rise,z+.102],r+.077);
   }
  }
 },{near:133,range:460,shadows:false});
}

export function buildNorthWard(context){
 for(const plan of frontage)frontageStreet(context,plan);
 for(const site of [
  {name:'fire pump works loading side and coal access',point:[379,767],yaw:-.19,width:17,length:44,rail:false,heavy:true},
  {name:'bonded receiving with track set into the apron',point:[458,864],yaw:1.49,width:18.5,length:66,rail:true,heavy:true},
  {name:'reefer circulation and glacial plant access',point:[523,855],yaw:1.55,width:19.1,length:51,rail:true,heavy:false},
  {name:'examination hall transit and access to eastern quay',point:[661,986],yaw:1.60,width:17.0,length:58,rail:true,heavy:false},
  {name:'outbound vehicle buffer and dispatch dock',point:[772,844],yaw:.06,width:21.0,length:55,rail:false,heavy:false},
  {name:'west dock yard cargo checks and offset weigh lane',point:[596,740],yaw:.71,width:21.9,length:55,rail:false,heavy:true}
 ])assemblyCourt(context,site);
 utilityCrossing(context,[466,803],1.65,29.7);
 utilityCrossing(context,[788,778],2.96,44.3);
}
