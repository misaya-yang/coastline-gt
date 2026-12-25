import {buildNorthExchangeFrontages,eastExchangeBuildings} from './north-exchange-frontages.mjs';
import {OUTER_HARBOUR} from '../estuary-landform.mjs';
import {footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {freightLead,transferPortal} from '../estuary-rail-and-materials.mjs';

const tide=OUTER_HARBOUR.tide;
const stone=0x938c78,cast=0x9d9887,iron=0x5f6b60,rust=0x977453;
const moss=0x717c6f,clad=0x788d83;

export const northBasinBuildings=Object.freeze([
 {id:'western-basin-engineering',title:'North basin / grain lighter winch and stores',kind:'hydraulic',pack:'north',
  point:[199,828],yaw:1.56,range:560},
 {id:'western-rail-packing',title:'North basin / rail packing and covered freight bank',kind:'quay-store',
  point:[196,782],yaw:1.77,range:570},
 {id:'customs-power-hall',title:'North basin / district compressor and switch room',kind:'pump-exchange',
  point:[414,789],yaw:-.45,range:585},
 {id:'basin-check-house',title:'North basin / mooring office and longitudinal cargo inspection',kind:'market-hall',
  point:[396,930],yaw:-2.97,range:565},
 {id:'far-lighter-bonded-store',title:'North basin / opposite berth sealed-goods store',kind:'bonded',pack:'north',
  point:[489,1008],yaw:-2.12,range:685},
 {id:'far-lighter-utility',title:'North basin / opposite berth mechanical plant',kind:'hydraulic',pack:'north',
  point:[544,1042],yaw:-2.68,range:718},
 {id:'inboard-bogie-shop',title:'North interchange / inboard bogie overhaul and export loading',kind:'quay-store',
  point:[623,903],yaw:-.16,range:585},
 {id:'inboard-freight-authority',title:'North interchange / weighbridge and fire service headquarters',kind:'market-hall',
  point:[677,911],yaw:.52,range:580},
 {id:'town-branch-power',title:'North interchange / town-side steam and compressed air plant',kind:'pump-exchange',
  point:[634,758],yaw:-.95,range:580},
 {id:'north-river-bulk-vault',title:'North eastern quay / river trade transit hall',kind:'handling',pack:'north',
  point:[826,1027],yaw:-1.92,range:760},
 {id:'north-river-customs',title:'North eastern quay / port rail offices and parts loft',kind:'market-hall',
  point:[787,1084],yaw:-2.17,range:765},
 {id:'north-river-reefer-yard',title:'North eastern quay / cold chain warehouses and thermal plant',kind:'coldstore',pack:'north',
  point:[891,936],yaw:-1.77,range:725},
 {id:'north-river-plant',title:'North eastern quay / older electrical works beside the elevator',kind:'pump-exchange',
  point:[942,911],yaw:-1.20,range:740},
 ...eastExchangeBuildings
]);

function coursePoint(track,s,d){
 const q=track.sample(s);
 return [q.x+Math.cos(q.yaw)*d,q.z-Math.sin(q.yaw)*d];
}

function toeLane({place,track,ground},{name,start,end,side,offset,pad}){
 const item='North basin exchange / '+name;
 for(let from=start;from<end-.1;from+=32){
  const to=Math.min(end,from+32),mid=(from+to)*.5,yaw=track.sample(mid).yaw;
  const origin=coursePoint(track,mid,side*(offset+4.8));
  place(item,origin,yaw,(k,detail,y)=>{
   const cos=Math.cos(yaw),sin=Math.sin(yaw);
   const P=(s,d,h=0)=>{
    const [x,z]=coursePoint(track,s,side*d),dx=x-origin[0],dz=z-origin[1];
    return [cos*dx-sin*dz,ground(x,z)-y+h,sin*dx+cos*dz];
   };
   const face=(tone,a,b,c,d)=>{
    const points=[a,b,c,d];if(side<0)points.reverse();
    k.face('concrete',tone,points);
   };
   for(let s=from;s<to-.04;s+=4.55){
    const next=Math.min(to,s+4.55),d=offset;
    if(Math.min(P(s,d+9.25)[1]+y,P(next,d+9.25)[1]+y)<1.02)continue;
    for(let x=d;x<d+pad-.01;x+=2.28){
     const e=Math.min(d+pad,x+2.28);
     face(x<d+2.5?stone:x<d+10.5?0x6d7469:cast,
      P(s+.013,x,.096),P(next-.013,x,.096),P(next-.013,e,.095),P(s+.013,e,.095));
    }
    const foot=P(s,d-.31,-.11),footEnd=P(next,d-.31,-.11);
    const top=P(s,d-1.23,.68),topEnd=P(next,d-1.23,.68);
    face(moss,top,topEnd,footEnd,foot);
    k.beam('concrete',stone,top,topEnd,.31,.27);
    k.beam('concrete',0x7a7e73,P(s,d+.45,.144),P(next,d+.45,.144),.19,.21);
    if(detail&&Math.floor((s-from)/4.55+.01)%3===0){
     k.slab('iron',iron,P(s+.81,d+.77,.118),[.61,.051,.86]);
    }
   }
  },{near:117,range:478,shadows:false});
 }
}

function distributingYard({place,ground},plan){
 const {name,position,yaw,w,length,kind}=plan;
 place('North basin exchange / '+name,position,yaw,(k,detail,y)=>{
  const at=localGround(ground,position,yaw,y),end=length*.5,half=w*.5;
  const P=(x,z,h)=>[x,at(x,z)+h,z];
  shoreSlabs(k,at,{left:-half,right:half,start:-end,end,light:kind!=='timber'});
  if(kind==='rail'||kind==='timber'){
   const offset=half-4.39;
   freightLead(k,at,[offset],-end+.12,end-.22,{cars:[],detail});
   k.beam('concrete',stone,P(offset-1.50,-end,.17),P(offset-1.50,end,.17),.23,.16);
  }
  for(let z=-end+6.4;z<end-5.1;z+=9.71){
   const near=-half+1.07;
   k.beam('paint',0xa99a70,P(near,z,.103),P(near+9.02,z,.10),.105,.018);
   k.beam('concrete',stone,P(near-.47,z,.15),P(near-.47,Math.min(end,z+6.2),.15),.29,.32);
   if(kind==='park')continue;
   const x=near+6.19;
   const y=footing(k,at,x,z+1.99,5.71,4.96,.22);
   for(const dx of [-2.03,2.03]){
    k.slab('concrete',stone,[x+dx,y+.16,z+2.01],[.47,.32,4.39]);
   }
   if(kind==='timber'){
    for(let row=0;row<(detail?5:3);row++){
     k.slab('sheet',row%2?0xa08b69:0x82745a,[x+.04*row,y+.34+.29*row,z+2.01],[4.46-row*.11,.29,4.06]);
    }
   }else{
    for(let row=0;row<(detail?4:3);row++){
     k.slab('iron',row%2?rust:iron,[x+.08*row,y+.37+.13*row,z+2.01],[4.55-row*.22,.13,4.19-row*.19]);
    }
   }
  }
 },{near:130,range:520,shadows:false});
}

function piledLighterBerth({place,ground}){
 const point=[397,1014],yaw=Math.PI*.5;
 place('North basin opposite bank / timber and rail transfer wharf',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),level=tide-y+2.72;
  const endRanges=[[-64,-32,16.6],[-32,26,27.9],[26,55,20.8],[55,63,13.2]];
  for(const [start,end,width] of endRanges)for(let z=start;z<end-.02;z+=6.45){
   const n=Math.min(end,z+6.45),mid=(z+n)*.5,left=-width*.5;
   k.slab('concrete',cast,[.02,level-.29,mid],[width,.59,n-z+.049]);
   k.slab('concrete',moss,[left+.32,level-.52,mid],[.81,.42,n-z+.052]);
   for(const x of [left+1.34,-1.1,width*.5-1.18]){
    const bottom=Math.min(at(x,z)-.69,tide-y-3.7);
    k.round('concrete',moss,[x,bottom,z],[x,level-.43,z],.73);
    k.slab('concrete',cast,[x,level-.57,z],[1.55,.42,1.58]);
   }
   k.round('iron',iron,[left+.80,level,z],[left+.80,level+.49,z],.17);
   if(detail)k.slab('rubber',0x3e4840,[left-.15,level-.67,mid],[.36,1.19,1.10]);
  }
  for(const d of [-.7175,.7175]){
   k.beam('iron',rust,[4.96+d,level+.085,-60],[4.96+d,level+.085,62.5],.087,.16);
   k.beam('rail',iron,[4.96+d,level+.18,-60],[4.96+d,level+.18,62.5],.041,.060);
  }
  for(const z of [-27.6,-12.49,3.62,16.90]){
   const x=8.5;
   for(const d of [-2.27,2.27]){
    k.slab('concrete',stone,[x+d,level+.18,z],[.49,.36,7.44]);
   }
   for(let i=0;i<(detail?5:3);i++)k.slab('sheet',i%2?0xa08966:0x81785f,
    [x+i*.04,level+.44+i*.278,z],[4.79-i*.11,.26,6.93]);
  }
  // Span an open lighter berth with a covered transfer line, descending to
  // a dry rail deck from the mechanical head on the outer pile group.
  for(const [z,h,x] of [[-36.65,6.8,-6.4],[-19.55,8.35,-7.9],[-3.45,9.70,-9.6],[12.78,11.12,-10.2]]){
   for(const d of [-1.48,1.48]){
    k.slab('concrete',stone,[x+d,level+.35,z],[.75,.70,1.12]);
    k.beam('iron',iron,[x+d,level+.64,z],[x+d,level+h,z],.27,.36);
    k.beam('iron',rust,[x+d,level+h*.65,z],[x-d*.81,level+h-.30,z],.14,.161);
   }
   k.beam('iron',iron,[x-1.7,level+h,z],[x+1.7,level+h,z],.30,.33);
  }
  const incline=.087;
  k.slab('sheet',clad,[-8.38,level+9.36,-11.9],[3.57,1.59,50.7],[-incline,-.071,0]);
  k.slab('sheet',0x8c998f,[-8.37,level+10.23,-11.9],[3.93,.22,51.5],[-incline,-.071,0]);
  for(const dx of [-1.6,1.6]){
   k.beam('iron',rust,[-6.35+dx,level+6.88,-37.2],[-10.38+dx,level+11.08,13.31],.19,.36);
  }
  const hx=-10.18,z=12.84;
  k.slab('sheet',clad,[hx,level+12.08,z],[6.95,3.61,7.70]);
  k.slab('sheet',0x89978b,[hx,level+14.02,z],[7.44,.31,8.10],[0,0,.13]);
  k.slab('glass',0x607875,[hx+3.48,level+12.20,z+.34],[.101,1.31,4.44]);
  const hopper=[[8.14,level+10.36],[17.61,level+10.36],[15.36,level+6.38],
                [10.28,level+6.38]];
  k.profile('iron',rust,hopper,4.25,{x:hx,bevel:.035});
  k.beam('iron',iron,[hx+2.12,level+6.77,13.36],[hx+4.81,level+4.46,13.36],.83,.46);
  k.slab('concrete',stone,[hx+5.48,level+.16,13.36],[4.11,.32,5.75]);
 },{near:171,range:738,datum:tide,shadows:false});
}

function storageStreet({place,ground},{point,yaw,depth,width,name}){
 const half=depth*.5,f=width*.5;
 place('North basin exchange / '+name,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  shoreSlabs(k,at,{left:-f,right:f,start:-half,end:half});
  for(let z=-half+3.9;z<half-3;z+=10.72){
   const a=-f+.65,b=f-.29;
   const y0=footing(k,at,a,z,.72,1.13,.22),y1=footing(k,at,b,z,.94,1.45,.31);
   k.beam('iron',iron,[a,y0-.06,z],[a,y0+1.96,z],.127,.147);
   k.beam('iron',iron,[b,y1-.06,z],[b,y1+2.03,z],.127,.147);
   k.beam('concrete',stone,[a,at(a,z)+.13,z],[a,at(a,z+6.05)+.13,z+6.05],.28,.30);
   if(detail)k.beam('paint',0xa59773,[a+2.81,at(a+2.81,z)+.101,z],
    [b-2.36,at(b-2.36,z)+.101,z],.12,.019);
  }
 },{near:114,range:535,shadows:false});
}

function inboardRailLanding({place,ground}){
 const point=[695,884],yaw=-.32;
 place('North interchange / wagon shed and reclaiming runway',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  const P=(x,z,h)=>[x,at(x,z)+h,z];
  shoreSlabs(k,at,{left:-11.6,right:11.4,start:-32.5,end:33.4});
  freightLead(k,at,[-3.56,2.91],-31.8,32.7,{cars:[],detail});
  // The sheltered wagon landing leads into an uncovered crane runway.
  // Columns and raised loading edge use the floor of the lowered apron.
  const deck=at(0,0),rail=deck+8.8;
  for(const z of [-26.8,-16.1,-5.5,5.2,15.8,26.4]){
   for(const x of [-9.6,8.8]){
    const base=footing(k,at,x,z,1.39,1.46,.38);
    k.beam('iron',iron,[x,base,z],[x,rail+.35,z],.39,.52);
    k.beam('iron',iron,[x,rail-1.65,z],[x*.78,rail-.37,z],.19,.29);
   }
   if(z< -5.5)continue;
   k.beam('iron',iron,[-9.6,rail+.12,z],[8.8,rail+.12,z],.27,.47);
   k.beam('iron',iron,[-9.6,rail+.12,z],[-5.7,rail+2.39,z],.22,.37);
   k.beam('iron',iron,[-5.7,rail+2.39,z],[8.8,rail+.12,z],.22,.34);
  }
  for(const x of [-9.6,8.8]){
   k.beam('iron',rust,[x,rail-.48,-26.8],[x,rail-.48,27.1],.38,.59);
   k.beam('rail',iron,[x,rail-.13,-26.8],[x,rail-.13,26.7],.094,.10);
  }
  k.slab('sheet',clad,[-7.65,rail+1.36,10.5],[4.79,.22,33.5],[0,0,.527]);
  k.slab('sheet',0x748781,[1.55,rail+1.36,10.5],[15.1,.24,33.5],[0,0,-.155]);
  k.slab('sheet',clad,[-9.6,rail-1.20,10.5],[.18,2.28,32.5]);
  k.beam('iron',0x96906e,[-9.6,rail+.34,-19.1],[8.8,rail+.34,-19.1],.87,.99);
  k.slab('iron',rust,[-.92,rail+.05,-19.1],[2.62,.62,1.74]);
  k.beam('iron',iron,[-.92,rail-.16,-19.1],[-.92,deck+3.34,-19.1],.05);
  k.slab('iron',iron,[-.92,deck+3.33,-19.1],[.60,.38,.34]);
  for(let z=-31.8;z<32;z+=5.06){
   const n=Math.min(33.0,z+5.06);
   k.beam('concrete',stone,P(9.72,z,.58),P(9.72,n,.58),1.78,.88);
   if(detail)k.beam('paint',0xaa956b,P(8.88,z+.12,1.032),P(8.88,n-.12,1.032),.12,.016);
  }
 },{near:137,range:490,shadows:false});

}

function bulkPlatforms({place,ground},{point,yaw,name,waterfront}){
 place(name,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  const width=waterfront?32:19.8,run=waterfront?42:20.4;
  const x0=-width*.5+.61,x1=width*.5-1.01;
  const middle=waterfront?4.1:-3.52,hook=waterfront?12.6:8.2;
  const deck=at(0,0);
  shoreSlabs(k,at,{left:x0-.56,right:x1+.85,start:-run,end:run});
  freightLead(k,at,[middle-2.93,middle+3.14],-run+.19,run-.19,{cars:[],detail});
  const shedEnd=waterfront?12.12:5.91,shedStart=-run+5.67;
  const bay=(shedEnd-shedStart)/5;
  const ridge=waterfront?x0+.36:x1+.05;
  const eave=waterfront?deck+7.27:deck+6.55;
  const rise=waterfront?2.88:1.83;
  for(let j=0;j<=5;j++){
   const z=shedStart+bay*j;
   for(const x of [x0,x1]){
    const f=footing(k,at,x,z,1.16,1.28,.32);
    k.beam('iron',iron,[x,f,z],[x,eave+(x===x0&&waterfront?rise:0),z],.29,.44);
   }
   k.beam('iron',iron,[x0,eave+(waterfront?rise:0),z],[x1,eave+(waterfront?0:rise),z],.29,.43);
  }
  const span=x1-x0;
  const pitch=Math.atan2(rise,span)*(waterfront?-1:1);
  k.slab('sheet',waterfront?0x7e8b83:0x8f7f66,[(x0+x1)*.5,eave+rise*.5,(shedEnd+shedStart)*.5],
   [Math.hypot(span,rise)+.86,.25,shedEnd-shedStart+1.5],[0,0,pitch]);
  k.beam('iron',moss,[ridge,eave+rise+.12,shedStart-.61],[ridge,eave+rise+.12,shedEnd+.67],.28,.26);
  const back=waterfront?x0:x1;
  k.slab('sheet',waterfront?clad:0x8c8474,[back,eave-1.66,(shedEnd+shedStart)*.5],[.23,3.1,shedEnd-shedStart]);
  for(const z of [shedStart+bay*.5,shedStart+bay*2.5,shedStart+bay*4.5]){
   const f=footing(k,at,back>=0?back-2.05:back+2.05,z,3.87,4.59,.25);
   const x=back>=0?back-2.05:back+2.05;
   for(let level=0;level<(detail?5:3);level++){
    k.slab('sheet',level%2?0x94846b:0x7f7866,[x,f+.19+level*.31,z],[3.36,.26,4.16]);
   }
  }
  const portalZ=shedEnd+(waterfront?15.0:8.80);
  const spanPortal=waterfront?23.6:13.8;
  transferPortal(k,at,{x:waterfront?1.9:0,z:portalZ,span:spanPortal,top:hook,
   paint:waterfront?0x968a62:0x8c714f,detail,truss:true});
  // The shoreward gantry hands off to a real driven berth edge. The inland
  // structure ends at a shorter loading pit and keeps its lorry turning head.
  const out=waterfront?x1:x0;
  for(let z=shedEnd+1.2;z<run-1;z+=5.2){
   const next=Math.min(run,z+5.2),h=waterfront?.89:.54;
   k.beam('concrete',stone,[out,at(out,z)+h,z],[out,at(out,next)+h,next],1.53,1.24);
   if(waterfront){
    k.round('iron',iron,[out,at(out,z)+1.48,z],[out,at(out,z)+1.95,z],.15);
    if(detail)k.slab('rubber',0x3e4740,[out+.82,at(out,z)+.37,z],[.26,1.09,.48]);
   }
  }
 },{near:146,range:585,shadows:false});
}

export function buildNorthBasinDistricts(context){
 buildNorthExchangeFrontages(context);
 for(const site of [
  {name:'headworks timber apron and dock stair approach',start:1294,end:1448,side:1,offset:27.5,pad:16.5},
  {name:'opposite turning basin road and lighter check-in',start:1468,end:1578,side:-1,offset:27.6,pad:15.2},
  {name:'wagon refurbishment access beside the inner yard',start:1695,end:1868,side:1,offset:28.7,pad:18.8},
  {name:'surveyor service and rail access along the town embankment',start:1888,end:2092,side:1,offset:28.2,pad:16.6}
 ])toeLane(context,site);
 for(const site of [
  {name:'headworks wagon preparation and transfer lane',position:[231,802],yaw:.18,w:20.6,length:74.1,kind:'timber'},
  {name:'opposite berth freight throat and scale apron',position:[457,967],yaw:1.51,w:21,length:69,kind:'rail'},
  {name:'inboard bogie carriage and short-dwell staging tracks',position:[587,872],yaw:1.16,w:22.6,length:71.7,kind:'rail'},
  {name:'town embankment dedicated inspection yard',position:[674,820],yaw:2.04,w:20.4,length:56,kind:'rail'},
  {name:'town junction receiving and road dispatch apron',position:[684,804],yaw:.9,w:12.9,length:27.8,kind:'park'},
  {name:'outer export frontage with plate staging and emergency aisle',position:[826,986],yaw:1.25,w:29.1,length:105,kind:'rail'},
  {name:'outer rail offices and chilled goods partner yard',position:[882,971],yaw:1.53,w:22,length:65.8,kind:'park'}
 ])distributingYard(context,site);
 for(const site of [
  {point:[399,813],yaw:.32,depth:54,width:11.5,name:'mains switch house circulation way'},
  {point:[525,1015],yaw:1.69,depth:111,width:13.8,name:'opposite quay back street'},
  {point:[610,819],yaw:.80,depth:72,width:14.2,name:'repair district pallet and foreman street'},
  {point:[856,1059],yaw:1.47,depth:119,width:17.5,name:'outer rail district utilities and reserve bays'},
  {point:[922,944],yaw:.08,depth:77,width:12.9,name:'reefer transfer to the opposite elevator'}
 ]) storageStreet(context,site);
 inboardRailLanding(context);
 bulkPlatforms(context,{point:[352,852],yaw:1.15,name:'North customs reach / inland wood receiving and crane court',waterfront:false});
 bulkPlatforms(context,{point:[779,1041],yaw:.18,name:'North eastern quay / berth rail loading and covered plate assembly',waterfront:true});
 piledLighterBerth(context);
}
