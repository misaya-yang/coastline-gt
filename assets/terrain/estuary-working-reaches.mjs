import {containerHoist} from './port-industrial/north-hoists.mjs';
import {hullShopExtraction} from './port-industrial/shipyard-roofs.mjs';
import {shippingBox} from './estuary-yard.mjs';
import {OUTER_HARBOUR} from './estuary-landform.mjs';

// The quays use the existing bathymetry and road protection envelope.
// These stations share landward lanes, separate load and storage areas, and
// leave successive view corridors open to the earlier basin and shipyard.
const steel=0x56645e,steelLight=0x777f71,oxide=0x825d48,concrete=0x8d8878;
const steelSheet=0x7b8881,redSheet=0x827266,warpedPaint=0xa38755;
const freight=[0x8c644c,0x526b72,0x737c69,0x777d7f,0x906c5e];

export function localGround(ground,[ox,oz],yaw,originY){
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return (x,z)=>ground(ox+x*c+z*s,oz-x*s+z*c)-originY;
}

export function shoreSlabs(k,at,{left,right,start,end,light=false}){
 const P=(x,z)=>[x,at(x,z)+.081,z];
 const shades=light?[0x999383,0x908a7a,0x939080]:[0x837e70,0x8f8879,0x8b8475];
 for(let z=start;z<end-.03;z+=4.53){
  const b=Math.min(end,z+4.53);
  for(let x=left;x<right-.03;x+=4.69){
   const a=Math.min(right,x+4.69),tone=shades[(Math.floor((z-start)/4.53)+(x>0?1:0))%3];
   k.face('concrete',tone,[P(x+.013,z+.013),P(x+.013,b-.013),P(a-.013,b-.013),P(a-.013,z+.013)]);
  }
 }
}

export function footing(k,at,x,z,w,d,tall=.25){
 const upper=at(x,z)+tall;
 const lower=Math.min(...[-1,1].flatMap(a=>[-1,1].map(b=>at(x+a*w*.5,z+b*d*.5))))-.19;
 k.slab('concrete',concrete,[x,(upper+lower)*.5,z],[w,upper-lower,d]);
 return upper;
}

export function edgeLine(k,at,x,start,end,tone,raised=.089){
 for(let z=start;z<end-.08;z+=6.62){
  const b=Math.min(end,z+3.8),a=[x,at(x,z)+raised,z];
  k.beam('paint',tone,a,[x,at(x,b)+raised,b],.011,.127);
 }
}

// Two distinct roof systems mark freight receipt and the later repair district.
// Each frame meets a cast footing and each opening contains a usable bay.
function openHall(k,at,{x,z,width,length,height,repair=false,fitting=false,detail}){
 const X=width*.5,Z=length*.5,a=x-X,b=x+X,u=z-Z,v=z+Z;
 const rise=repair?2.75:1.62,peak=height+rise;
 let deck=0;
 for(const dx of [a,b])for(const dz of [u,v])deck+=at(dx,dz)*.25;
 const eave=deck+height,top=deck+peak;
 const shell=repair?0x978574:0x879191,roof=repair?redSheet:steelSheet;
 const sections=repair?5:6,depth=length/sections;
 for(let i=0;i<=sections;i++){
  const q=u+i*depth;
  for(const e of [a,b]){
   const f=footing(k,at,e,q,.87,.93,.33);
   k.slab('iron',steel,[e,f+.067,q],[.68,.14,.72]);
   k.beam('iron',steel,[e,f+.11,q],[e,eave,q],repair?.34:.29,.43);
   k.beam('iron',steelLight,[e,eave-1.31,q],[e+(e<x?1:-1)*1.74,eave-.15,q],.149,.19);
   if(detail&&i>0)k.beam('iron',steel,[e,eave-2.12,q],[e,eave-.61,q-depth],.081);
  }
  k.beam('iron',steel,[a,eave-.20,q],[b,eave-.20,q],.22,.41);
  for(const side of [-1,1]){
   k.beam('iron',steelLight,[x+side*X,eave,q],[x,top,q],.21,.32);
   if(detail)k.beam('iron',steel,[x+side*X*.56,eave-.18,q],[x,top-.07,q],.17,.19);
  }
 }
 const roofL=length+.82,roofWidth=Math.hypot(X,rise)+.33;
 const slope=Math.atan2(rise,X);
 for(const side of [-1,1]){
  k.slab('sheet',roof,[x+side*X*.5,deck+height+rise*.5,z],[roofWidth,.18,roofL],[0,0,-side*slope]);
  k.beam('iron',steel,[x+side*(X+.32),eave-.019,u-.49],[x+side*(X+.32),eave-.019,v+.51],.153,.22);
  if(detail)for(let p=u+1.19;p<v;p+=2.65)
   k.beam('iron',repair?0x81786a:0x858c80,[x,top+.08,p],[x+side*X,eave+.073,p],.045,.064);
 }
 k.beam('iron',roof,[x,top+.02,u-.49],[x,top+.02,v+.51],.17,.28);
 k.face('sheet',roof,[[b,eave,u],[a,eave,u],[x,top,u]]);
 k.face('sheet',roof,[[a,eave,v],[b,eave,v],[x,top,v]]);
 // Inbound truck doors face the working court. Two bays are genuinely open
 // for fork movement. The return elevation remains weathered insulated sheet.
 k.slab('sheet',shell,[b-.081,deck+height*.5,z],[.22,height-.18,length]);
 k.slab('sheet',shell,[a+.082,eave-1.09,z],[.19,2.18,length]);
 for(let i=0;i<sections;i++){
  const q=u+(i+.5)*depth,closed=(i+Number(repair))%3===1;
  k.slab('concrete',concrete,[a-.42,deck+.028,q],[1.48,.45,depth-.28]);
  if(closed)k.slab('sheet',i%2?0x717772:0x858b7c,[a+.312,deck+(height-2.0)*.5,q],[.13,height-2.12,depth-.65]);
  else k.slab('concrete',0x515951,[a+5.73,deck+(height-2.0)*.5,q],[.17,height-2.22,depth-.47]);
  if(detail&&closed)for(let h=deck+.65;h<eave-2.36;h+=.45)
   k.slab('iron',steelLight,[a+.261,h,q],[.049,.059,depth-.78]);
  if(i!==0)k.slab('glass',repair?0x65776b:0x617474,[a-.037,eave-1.05,q],[.079,.91,depth*.69]);
  if(detail&&i<sections-1)k.round('iron',steelLight,[a-.10,deck+.32,q-depth*.49],[a-.10,eave,q-depth*.49],.089);
 }
 if(repair){
  if(fitting)hullShopExtraction(k,{x,z,a,b,u,v,eave,top,detail});
  else{
   k.slab('glass',0x5d7570,[x,top+.49,z+Z*.095],[3.68,.89,length*.62]);
   k.slab('sheet',roof,[x,top+.95,z+Z*.095],[4.27,.22,length*.64]);
  }
  k.slab('concrete',0x827a6c,[b-.53,deck+height*.46,u+2.2],[4.78,height*.89,6.7]);
  k.slab('iron',oxide,[b-.53,deck+height*.89,u+2.16],[4.99,.34,6.91]);
 }
 if(fitting)fittingBay(k,{x,z,a,b,u,v,eave,top,deck,detail});
}

// The high fitting-out shed has a clear assembly lane, a half-open pair
// of sliding doors and a darker, enclosed motor shop on the second lane.
function fittingBay(k,{x,z,a,b,u,v,eave,top,deck,detail}){
 const buff=0xb7a68c,marine=0x617977,girder=0xb18952,lip=0x4f5d59;
 const center=x+4.52,W=b-a,F=v+.12,L=v-u;
 const ground=deck+.16,reveal=eave-4.08;
 k.slab('concrete',0x746f5f,[x,ground-.44,z],[W,.88,L+.3]);
 k.slab('sheet',0x63726c,[x,(eave+ground)*.5,u+.28],[W,eave-ground,.37]);
 k.slab('iron',lip,[x,eave-.11,F],[W+.69,.38,.68]);
 for(const s of [-1,1]){
  k.beam('iron',buff,[x+s*W*.5,eave,F+.09],[x,top,F+.09],.27,.46);
 }
 for(const j of [a,a+5.95,center-8.03,center+8.03,b]){
  k.slab('concrete',concrete,[j,ground+.86,F],[.89,1.72,1.11]);
  k.slab('iron',steel,[j,(ground+eave)*.5,F],[.59,eave-ground,.67]);
 }
 for(const [lo,hi] of [[a,center-8.03],[center+8.03,b]]){
  const mid=(lo+hi)*.5;
  k.slab('sheet',marine,[mid,(ground+reveal)*.5,F-.22],[hi-lo,reveal-ground,.29]);
  k.slab('concrete',buff,[mid,ground+.84,F-.06],[hi-lo,1.67,.46]);
  for(let i=lo+1.39;i<hi;i+=1.53)
   k.slab('iron',0x758781,[i,(ground+reveal)*.5,F],[.115,reveal-ground,.17]);
 }
 k.slab('sheet',0xa68b6b,[x,eave-3.2,F-.12],[W,1.76,.36]);
 k.slab('glass',0x546462,[x,eave-1.25,F-.28],[W,2.17,.21]);
 for(let i=a+.71;i<b;i+=detail?1.49:2.98)
  k.slab('iron',steel,[i,eave-1.25,F-.07],[.142,2.34,.29]);
 for(const h of [eave-.23,eave-2.19,reveal]){
  k.slab('iron',lip,[x,h,F+.09],[W+.85,.24,.54]);
 }
 for(const [side,travel] of [[-1,6.78],[1,4.19]]){
  const dx=center+side*(4+travel),y=(ground+reveal)*.5,H=reveal-ground;
  k.slab('sheet',0x718984,[dx,y,F+.55],[8,H,.19]);
  for(const px of [-3.92,0,3.92])k.slab('iron',lip,[dx+px,y,F+.69],[.14,H,.28]);
  for(const py of [ground+.2,ground+3.22,reveal-.2])
   k.slab('iron',lip,[dx,py,F+.69],[7.98,.23,.26]);
  k.beam('iron',lip,[dx-3.84,ground+3.22,F+.65],[dx+3.84,reveal-.18,F+.65],.18,.19);
  for(const s of [-1,1]){
   k.slab('enamel',girder,[dx+s*3.96,ground+1.69,F+.86],[.19,3.01,.13]);
   k.slab('iron',steel,[dx+s*2.26,reveal+.14,F+.66],[1.14,.46,.54]);
  }
 }
 k.slab('iron',steel,[x,reveal+.33,F+.63],[W,.27,1.51]);
 k.slab('sheet',buff,[x,reveal+.62,F+.69],[W+.84,.23,2.1],[.114,0,0]);
 // The sawn cross section of a curved hull is rolled on two transfer
 // bogies through the opening. Frame webs join each chine to the keel.
 const head=v+2.45,tail=z-3.7;
 for(const side of [-1,1]){
  const X=center+side*3.21;
  k.beam('rail',steel,[X,ground+.12,u+1.07],[X,ground+.12,v+3.56],.21,.18);
  k.slab('iron',lip,[X,ground+.53,(head+tail)*.5],[.69,.78,head-tail]);
  const profile=[[0,1.52],[2.81,1.61],[4.17,2.68],[4.78,5.06],[4.78,6.12]];
  const P=(j,q)=>[center+side*profile[j][0],ground+profile[j][1],q];
  for(let i=1;i<profile.length;i++){
   const pts=[P(i-1,tail),P(i-1,head),P(i,head),P(i,tail)];
   k.face('enamel',i<3?0x91442f:0x6e4937,side<0?pts:pts.reverse());
   k.face('iron',0x724736,pts.reverse());
   for(let q=head;q>tail;q-=detail?2.13:4.26)
    k.beam('iron',oxide,P(i-1,q),P(i,q),.27,.25);
  }
  for(const q of [head-.67,z+6,tail+.67])
   k.beam('iron',steel,[X,ground+.92,q],P(2,q),.48,.47);
  k.beam('iron',girder,[X,ground+.96,head-.56],[X,ground+.96,tail+.36],.44,.47);
  k.beam('iron',buff,P(4,tail),P(4,head),.23,.27);
 }
 for(const q of [z+5.3,z-6.77]){
  k.slab('enamel',girder,[x,eave-2.37,q],[W-.62,1.21,1.21]);
  k.slab('iron',steel,[center,eave-3.04,q],[2.83,1.3,1.59]);
 }
}

function northTerminal({place,ground}){
 const inland=[358,808],northYaw=.055;
 place('North work reach / customs lane and bonded freight sheds',inland,northYaw,(k,detail,y)=>{
  const at=localGround(ground,inland,northYaw,y);
  shoreSlabs(k,at,{left:-26,right:31,start:-50,end:48});
  openHall(k,at,{x:8,z:5,width:27,length:65,height:9.05,detail});
  const foot=footing(k,at,-10,31,9.6,9.3,.28);
  k.slab('concrete',0x969284,[-10,foot+2.45,31],[8.81,4.90,8.6]);
  k.slab('sheet',0x6f7e78,[-10,foot+5.02,31],[9.32,.27,9.19]);
  k.slab('glass',0x597475,[-10.94,foot+3.64,26.56],[4.75,1.24,.11]);
  for(const [x,z,c] of [[-14,-33,0],[-9,-33,3],[-10,-18,1],[24,44,2],[29,44,4]]){
   const pad=footing(k,at,x,z,3.13,12.54,.14);
   shippingBox(k,x,pad,z,freight[c],detail&&x<0);
  }
  edgeLine(k,at,-23,-47,43,0xa18d62);
  for(const q of [-42,-12,24,44]){
   const f=footing(k,at,-19,q,.77,.78,.22);
   k.beam('iron',steelLight,[-19,f-.011,q],[-19,f+6.59,q],.152);
   const x=-18.82;
   k.slab('iron',steel,[x,f+6.59,q],[.91,.26,.28]);
  }
 },{near:115,range:545,shadows:false});

 const forward=[371,853],bend=Math.PI*.48;
 place('North work reach / inspection hall and sealed-goods platform',forward,bend,(k,detail,y)=>{
  const at=localGround(ground,forward,bend,y);
  shoreSlabs(k,at,{left:-10,right:14,start:-20,end:25,light:true});
  const a=footing(k,at,1.5,0,17.3,42.8,.43),xo=-6.98;
  k.slab('concrete',0xa09a87,[3.25,a+4.15,0],[12.79,8.3,42.1]);
  k.slab('sheet',0x7e8981,[3.25,a+8.36,0],[13.24,.24,42.6]);
  k.slab('sheet',0x859186,[.02,a+8.96,-.12],[5.88,1.12,34.01]);
  k.slab('iron',steel,[.02,a+9.56,-.12],[6.55,.21,34.62]);
  for(const z of [-15.5,-5.30,5.98,16.98]){
   const h=footing(k,at,xo-.65,z,.82,.79,.33);
   k.beam('iron',steel,[xo-.65,h-.025,z],[xo-.65,a+4.91,z],.167,.24);
   k.beam('iron',steelLight,[xo-.65,a+3.71,z],[xo+1.52,a+4.91,z],.118,.152);
  }
  k.slab('sheet',0x79837b,[xo-.18,a+4.95,0],[2.7,.21,40.12]);
  for(const [z,shut] of [[-15.15,true],[-5.96,false],[4.65,true],[14.08,false]]){
   k.slab('concrete',0x8b8575,[xo+.33,a-.092,z],[2.84,.22,5.96]);
   k.slab('iron',steel,[xo+(shut?.84:2.76),a+2.02,z],[.19,3.95,5.57]);
   if(shut)k.slab('sheet',0x7e8578,[xo+.707,a+2.03,z],[.102,3.69,5.35]);
   k.slab('glass',0x607673,[xo+3.87,a+6.88,z],[.091,1.03,5.12]);
   if(detail)for(const off of [-1.62,0,1.62])k.slab('iron',steel,[xo+3.808,a+6.86,z+off],[.075,1.04,.08]);
  }
  for(const [x,z,tone] of [[10.8,-13.4,0],[10.8,1.8,3],[10.8,17.3,1]]){
   const p=footing(k,at,x,z,3.15,12.51,.19);
   shippingBox(k,x,p,z,freight[tone],false);
  }
  edgeLine(k,at,-8.65,-19,24,0xaa9768);
 },{near:139,range:478,shadows:false});

 const seaward=[269,834];
 place('North work reach / container-receiving lead and transfer bents',seaward,0,(k,detail,y)=>{
  const at=localGround(ground,seaward,0,y);
  shoreSlabs(k,at,{left:-13.4,right:11.5,start:-38,end:40,light:true});
  for(const [i,q] of [-25,-10.3,6,20.8,35.6].entries()){
   for(const x of [-10.5,-6.32]){
    const f=footing(k,at,x,q,2.67,12.26,.14);
    shippingBox(k,x,f,q,freight[(i+(x<-8?3:1))%freight.length],detail&&i%2===0);
    if((i===1||i===4)&&x<-8)shippingBox(k,x,f+2.591,q,freight[(i+2)%freight.length],false);
   }
  }
  // Used as a moving buffer between the accepted inland railway and the sea pier.
  for(const [j,atZ] of [-22,2,29].entries()){
   for(const dx of [-11.9,8.4]){
    const foot=footing(k,at,dx,atZ,1.15,1.13,.41);
    const top=11.0+(j===0?-.38:j===2?.22:0);
    k.slab('iron',steel,[dx,foot+.043,atZ],[.81,.092,.72]);
    k.beam('enamel',warpedPaint,[dx,foot+.079,atZ],[dx,top,atZ],.49,.64);
    k.beam('iron',steel,[dx,top-2.48,atZ],[dx+(dx<0?1:-1)*2.85,top-.38,atZ],.246,.288);
   }
   const top=11.0+(j===0?-.38:j===2?.22:0);
   k.beam('enamel',warpedPaint,[-12.52,top,atZ],[9.12,top,atZ],.62,.78);
   if(detail&&j!==1)k.slab('iron',steel,[-3.1,top-.34,atZ],[1.4,.57,1.32]);
  }
  for(const x of [-10,6.8]){
   k.beam('iron',oxide,[x,10.38,-23],[x,10.81,30],.43,.54);
   k.beam('rail',0x808781,[x,10.66,-23],[x,11.10,30],.085,.11);
  }
  containerHoist(k,detail,shippingBox);
  edgeLine(k,at,9.65,-36,38,0x9b8f61);
 },{near:120,range:495,shadows:false});

 const pier=[238,893];
 place('North work reach / piled rail head & lighter berth',pier,0,(k,detail,y)=>{
  const at=localGround(ground,pier,0,y),deck=2.19-y;
  const slope=z=>deck+(at(0,-43)+.241-deck)*Math.max(0,(-25-z)/18);
  for(let z=-43;z<43;z+=7){
   const next=Math.min(43,z+6.96);
   const a=slope(z),b=slope(next);
   k.beam('concrete',z%3===0?0x88867d:0x908d81,[0,a-.29,z],[0,b-.29,next],23.85,.58);
   for(const x of [-10.9,-1.9,10.77]){
    const from=Math.min(at(x,z)-.61,OUTER_HARBOUR.tide-y-.79);
    k.round('concrete',concrete,[x,from,z],[x,a-.52,z],.52);
    k.slab('concrete',0x999284,[x,a-.43,z],[1.57,.50,1.37]);
   }
   for(const x of [-5.8,4.6])for(const g of [-.7175,.7175]){
    const xx=x+g;
    k.beam('iron',oxide,[xx,a+.018,z],[xx,b+.018,next+.037],.067,.106);
    k.beam('rail',steelLight,[xx,a+.071,z],[xx,b+.071,next+.037],.039,.064);
   }
   if(detail)for(const x of [-11.45,11.45]){
    k.round('iron',steel,[x,deck-.59,z],[x,deck+.69,z],.162);
   }
  }
  for(const x of [-11.76,11.76]){
   k.beam('concrete',concrete,[x,deck+.093,-41],[x,deck+.093,43],.21,.34);
   k.slab('rubber',0x464d45,[x,deck-.42,42.44],[.39,1.78,1.37]);
   for(const z of [-10.4,19,41.7]){
    k.round('iron',steel,[x*.95,deck,z],[x*.95,deck+.69,z],.17);
    k.round('iron',steelLight,[x*.95,deck+.62,z],[x*.95,deck+.84,z],.25);
   }
  }
  for(const x of [-5.8,4.6]){
   k.slab('concrete',concrete,[x,deck+.152,41.7],[2.19,.31,1.10]);
   k.beam('enamel',warpedPaint,[x-.88,deck+.63,42.1],[x+.88,deck+.63,42.1],.28,.24);
   for(const d of [-.69,.69])k.beam('iron',steel,[x+d,deck+.09,41.28],[x+d,deck+.63,42.1],.18);
  }
 },{near:135,range:588,shadows:false,datum:OUTER_HARBOUR.tide});
}

function shipFittingYards({place,ground}){
 const court=[435,-848],yaw=-2.079;
 // Keep the paved court and the separate stores. The enclosed rail hall
 // occupies the same plot as this fallback, so retire just the shed once
 // the surveyed freight exchange has been decoded.
 place('South ship repair reach / provisional rail hall',court,yaw,(k,detail,y)=>{
  openHall(k,localGround(ground,court,yaw,y),{x:12,z:-9,width:26,length:67,height:11.02,repair:true,detail});
 },{near:139,range:576,shadows:false});
 place('South ship repair reach / plate shops and steel preparation court',court,yaw,(k,detail,y)=>{
  const at=localGround(ground,court,yaw,y);
  shoreSlabs(k,at,{left:-8,right:40,start:-68,end:64});
  const wing=footing(k,at,33,25,13.1,36,.27);
  k.slab('concrete',0x8f8777,[33,wing+3.74,25],[12.9,7.48,35.68]);
  k.slab('sheet',0x72817c,[33,wing+7.67,25],[13.36,.28,36.34]);
  for(const q of [11,21.9,34.15]) {
   k.slab('iron',steel,[26.48,wing+2.61,q],[.164,4.65,6.82]);
   k.slab('sheet',steelSheet,[26.365,wing+2.60,q],[.118,4.27,6.32]);
   k.slab('concrete',concrete,[25.94,wing+.08,q],[1.44,.18,6.68]);
  }
  // Trestles, sheet plate and marked access clear the central aisle.
  for(const [x,z,layers] of [[-.21,-49,3],[3.41,-48,4],[10,-52.3,2],[4.4,35.6,3],[2.1,51,4],[8.9,51.4,1]]){
   const f=footing(k,at,x,z,3.42,9.96,.12);
   for(const a of [-3.37,3.38])
    k.slab('concrete',concrete,[x,f+.18,z+a],[2.80,.35,.48]);
   for(let i=0;i<layers;i++){
    const t=i%2?0x7d7d71:0x676e66;
    k.slab('iron',t,[x+.074*i,f+.41+i*.19,z],[2.69,.125,8.87]);
   }
  }
  edgeLine(k,at,-6.14,-67,63,0xa18a61);
 },{near:139,range:576,shadows:false});

 // Past the original pump house, the shop lane opens into a second working
 // court. Its longer staging rails end at the water-side delivery apron.
 const fabrication=[337,-903],shopYaw=-1.91;
 place('South ship repair reach / breakbulk storage and plate-transfer lanes',fabrication,shopYaw,(k,detail,y)=>{
  const at=localGround(ground,fabrication,shopYaw,y);
  shoreSlabs(k,at,{left:-6,right:37,start:-53,end:68});
  const plinth=footing(k,at,15,22,22.7,53.9,.43);
  k.slab('concrete',0x99917e,[16.85,plinth+4.63,22],[18.99,9.26,53.49]);
  k.slab('sheet',redSheet,[16.85,plinth+9.37,22],[19.51,.29,54.14]);
  k.slab('sheet',0x757f72,[19.21,plinth+10.24,29.4],[9.15,1.54,28.15]);
  k.slab('iron',oxide,[19.21,plinth+11.06,29.4],[9.60,.20,28.54]);
  k.slab('sheet',0x697972,[5.27,plinth+5.38,21.7],[4.91,.25,53.3]);
  for(const [z,open] of [[-1.2,true],[10.84,false],[22.14,true],[33.70,true],[45.14,false]]){
   const f=footing(k,at,3.6,z,.90,.90,.32);
   k.beam('iron',steel,[3.60,f-.025,z],[3.60,plinth+5.27,z],.164,.235);
   k.beam('iron',oxide,[3.60,plinth+4.4,z],[6.53,plinth+5.27,z],.116,.182);
   const gate=12.071;
   k.slab('concrete',concrete,[6.69,plinth-.09,z+4.49],[2.21,.23,7.22]);
   k.slab('iron',steel,[open?gate:7.29,plinth+2.26,z+4.49],[.13,4.39,6.11]);
   if(!open)k.slab('sheet',steelSheet,[7.194,plinth+2.25,z+4.49],[.08,4.18,5.912]);
   k.slab('glass',0x66776d,[7.304,plinth+7.37,z+4.1],[.11,1.13,6.02]);
   if(detail)k.slab('iron',steel,[7.242,plinth+7.38,z+4.1],[.094,1.17,.080]);
  }
  for(const x of [-3.1,-1.665])for(let z=-52;z<66;z+=4.3){
   const n=Math.min(66,z+4.31),a=at(x,z)+.096,b=at(x,n)+.096;
   k.beam('iron',oxide,[x,a-.014,z],[x,b-.014,n],.06,.137);
   k.beam('rail',steelLight,[x,a+.034,z],[x,b+.034,n],.039,.065);
  }
  for(const [x,z,i] of [[24,-43,0],[19,-43,1],[13.2,-42,2],[29.6,56,2],[31.6,36.4,3]]){
   const f=footing(k,at,x,z,3.04,12.6,.19);
   shippingBox(k,x,f,z,freight[i],detail&&z<0);
  }
  for(const [z,w] of [[-33,5.43],[-11,7.18],[43,5.34],[63,4.28]]){
   const x=-.18,f=footing(k,at,x,z,1.40,w,.19);
   k.slab('iron',steel,[x,f+.49,z],[1.11,.96,w-1.13]);
   k.slab('iron',oxide,[x,f+.98,z],[1.22,.12,w-1.29]);
  }
  edgeLine(k,at,1.2,-50,64,0xa19265);
 },{near:133,range:540,shadows:false});

 const wharf=[398,-967];
 place('South ship repair reach / joined wharf apron and plate cranes',wharf,0,(k,detail,y)=>{
  const at=localGround(ground,wharf,0,y);
  shoreSlabs(k,at,{left:-35,right:49,start:-15,end:7.4,light:true});
  // Rails on the handling deck extend between the repair berth and outbound
  // warehouse. Crane legs sit along the lift rails, inboard of the quay.
  for(const z of [-10.35,2.41]){
   for(let x=17.7;x<48;x+=4.21){
    const n=Math.min(48,x+4.215),a=at(x,z),b=at(n,z);
    k.beam('concrete',0x888075,[x,a+.02,z],[n,b+.02,z],.19,1.82);
    k.beam('rail',steelLight,[x,a+.14,z],[n,b+.14,z],.083,.091);
   }
  }
  for(const [x0,paint,h] of [[20.8,oxide,12.19],[39.1,0x8b7951,9.8]]){
   for(const z of [-10.35,2.41])for(const x of [x0-2.73,x0+2.73]){
    const f=footing(k,at,x,z,1.22,1.25,.28);
    k.slab('iron',steel,[x,f+.065,z],[.84,.146,.89]);
    k.beam('enamel',paint,[x,f+.127,z],[x0+(x-x0)*.66,h,z],.34,.52);
    k.beam('iron',steel,[x,f+1.37,z],[x0-(x-x0)*.52,h-.18,z],.159,.212);
   }
   for(const x of [x0-1.53,x0+1.53])k.beam('enamel',paint,[x,h,-11.02],[x,h,3.05],.63,.54);
   k.slab('enamel',paint,[x0,h+.16,-.68],[4.13,.56,2.86]);
   k.slab('iron',steel,[x0,h-.51,-.68],[1.31,.66,1.44]);
   if(detail)k.round('iron',steel,[x0,h-.75,-.68],[x0,h-3.71,-.68],.047);
  }
  for(const [x,z,tone] of [[-31,-3.45,2],[-17,-3.45,4],[7.04,-3.45,1],[19.67,-3.45,2],[40.4,-3.45,0]]){
   const f=footing(k,at,x,z,12.54,2.73,.16);
   // Container kit runs along local Z. Yaw the entire parcel's container
   // row on an east-west pad by placing shorter plate bundles here instead.
   for(const a of [-4.28,4.28])k.slab('concrete',concrete,[x+a,f+.11,z],[.37,.22,2.49]);
   for(let i=0;i<3;i++)k.slab('iron',freight[tone],[x,f+.27+i*.16,z],[11.60,.121,2.33]);
  }
 },{near:143,range:569,shadows:false});

 const dock=[471,-982],dir=.17;
 place('South ship repair reach / fitting-out shed and tidal service berth',dock,dir,(k,detail,y)=>{
  const at=localGround(ground,dock,dir,y),deck=2.20-y;
  shoreSlabs(k,at,{left:-36,right:35,start:-11,end:36,light:true});
  openHall(k,at,{x:-10,z:14,width:39.6,length:36.8,height:14.16,repair:true,fitting:true,detail});
  // A shorter steel loading cover leaves the heavy fitting-out crane visible.
  const h=footing(k,at,22.3,14.5,14.44,30.2,.31);
  k.slab('sheet',0x6a7977,[22.3,h+3.8,14.5],[14.03,7.6,29.9]);
  k.slab('sheet',steelSheet,[22.3,h+7.87,14.5],[14.99,.37,30.68]);
  for(const q of [4.76,14.42,24.3]){
   k.slab('glass',0x546e6c,[15.26,h+5.53,q],[.09,1.14,6.93]);
   k.slab('iron',steel,[15.116,h+2.23,q],[.20,3.77,5.47]);
  }
  for(let z=-69;z<-10;z+=6.6){
   const n=Math.min(-10,z+6.55);
   k.slab('concrete',concrete,[9,deck-.283,(z+n)*.5],[13.9,.58,n-z]);
   for(const off of [3.03,14.91]){
    const base=Math.min(at(off,z)-.70,OUTER_HARBOUR.tide-y-.8);
    k.round('concrete',0x807c6f,[off,base,z],[off,deck-.38,z],.68);
    k.slab('concrete',0x989286,[off,deck-.392,z],[1.73,.49,1.57]);
   }
   if(detail&&(z<-35||z> -25))k.slab('rubber',0x484d43,[16.08,deck-.46,z],[.36,1.78,1.41]);
  }
  for(const x of [4.1,13.85])k.beam('rail',steelLight,[x,deck+.046,-68.6],[x,deck+.046,-9.9],.073,.111);
  // Shipyard hammerhead slews beside the waterfront. The vertical pedestal
  // sits on a substantial pile cap, apart from the small existing boat cradle.
  const x=11.7,z=-53.8;
  k.slab('concrete',0x8f8979,[x,deck+.132,z],[4.77,.79,5.72]);
  k.round('iron',steel,[x,deck+.416,z],[x,deck+2.09,z],1.21);
  for(const side of [-1,1]){
   k.beam('enamel',oxide,[x+.86*side,deck+1.87,z],[x+.66*side,deck+17.1,z+.41],.51,.75);
   k.beam('iron',steel,[x+.94*side,deck+4.86,z-.11],[x+.14*side,deck+15.08,z+.41],.25,.28);
  }
  k.slab('enamel',oxide,[x,deck+16.9,z-4.5],[1.65,1.07,19.8]);
  k.slab('iron',steel,[x,deck+17.39,z+4.68],[3.05,1.53,3.76]);
  k.beam('iron',steel,[x,deck+20.8,z+.49],[x,deck+17.17,z-14.30],.159,.196);
  if(detail){
   k.round('iron',steel,[x,deck+16.26,z-13.54],[x,deck+9.24,z-13.54],.056);
   k.slab('enamel',warpedPaint,[x,deck+9.14,z-13.54],[.74,.29,.51]);
  }
 },{near:170,range:652,shadows:true});
}

function freightAccess({place,ground}){
 const intake=[344,858],intakeYaw=1.0;
 place('North work reach / lorry inspection and waiting lead',intake,intakeYaw,(k,detail,y)=>{
  const at=localGround(ground,intake,intakeYaw,y);
  shoreSlabs(k,at,{left:-3.7,right:5.5,start:-20,end:21});
  edgeLine(k,at,-2.93,-19.7,20,0xa49a77);
  for(const [z,w] of [[-14.5,10.19],[.13,12.55],[15.5,7.71]]){
   const f=footing(k,at,2.59,z,4.28,w,.21);
   k.slab('concrete',0x99917f,[2.59,f+.09,z],[4.14,.18,w-.13]);
   k.slab('iron',0x625f50,[.45,f-.08,z],[.19,.26,w-.14]);
   if(detail)for(const zz of [-1.65,.85])
    k.slab('rubber',0x53574d,[.31,f+.64,z+zz],[.18,1.19,.27]);
  }
  const f=footing(k,at,2.61,.13,3.61,5.21,.28);
  k.slab('concrete',0x9e9782,[2.70,f+1.52,.13],[3.45,3.04,5.03]);
  k.slab('glass',0x5a716c,[.96,f+1.98,.02],[.11,.93,3.94]);
  k.slab('sheet',0x797a6d,[2.39,f+3.13,.08],[4.48,.18,5.60]);
  for(const z of [-12.5,14.3]){
   const h=footing(k,at,3.91,z,.38,.40,.33);
   k.round('iron',steelLight,[3.91,h,z],[3.91,h+5.10,z],.083);
   k.beam('iron',steel,[3.91,h+5.05,z],[2.83,h+4.98,z],.089);
  }
 },{near:128,range:310,shadows:false});

 const lead=[405,-876],leadYaw=-2.06;
 place('South ship repair reach / rail approach and plate loading gallery',lead,leadYaw,(k,detail,y)=>{
  const at=localGround(ground,lead,leadYaw,y);
  shoreSlabs(k,at,{left:-7,right:10.4,start:-29,end:30});
  edgeLine(k,at,-3.79,-28.5,29,0xb09868);
  for(const x of [-6.57,-5.135]){
   for(let z=-28;z<29;z+=5.7){
    const n=Math.min(29,z+5.69);
    k.beam('rail',steelLight,[x,at(x,z)+.108,z],[x,at(x,n)+.108,n],.064,.087);
   }
  }
  const eave=at(3.45,1.5)+4.74;
  for(const z of [-16.5,-7.4,4.98,17.19]){
   for(const x of [1.65,8.72]){
    const f=footing(k,at,x,z,.83,.86,.36);
    k.slab('iron',steel,[x,f+.045,z],[.54,.091,.53]);
    k.beam('iron',steel,[x,f+.089,z],[x,eave+(x<5?.31:-.24),z],.218,.30);
   }
   k.beam('iron',oxide,[1.22,eave+.32,z],[9.35,eave-.25,z],.22,.27);
  }
  k.slab('sheet',0x727a71,[5.25,eave+.23,.50],[8.51,.20,36.99],[0,0,-.074]);
  for(const z of [-12.5,.82,13.49]){
   const f=footing(k,at,5.82,z,3.09,7.21,.19);
   for(const a of [-2.59,2.59])k.slab('concrete',concrete,[5.82,f+.14,z+a],[2.84,.29,.51]);
   for(let j=0;j<(detail?4:2);j++)k.slab('iron',j%2?0x7b7367:0x656e67,[5.82-j*.07,f+.37+j*.18,z],[2.76,.14,6.56]);
  }
 },{near:139,range:357,shadows:false});

 const outbound=[236,-906],bearing=-Math.PI*.5;
 place('South ship repair reach / outbound marshalling and dispatch works',outbound,bearing,(k,detail,y)=>{
  const at=localGround(ground,outbound,bearing,y);
  shoreSlabs(k,at,{left:-11,right:22,start:-52,end:52});
  edgeLine(k,at,-10.08,-51.5,51.7,0xa7926b);
  for(const x of [-6.717,-5.282]){
   for(let z=-51;z<51;z+=5.25){
    const n=Math.min(51,z+5.24);
    k.beam('iron',oxide,[x,at(x,z)+.06,z],[x,at(x,n)+.06,n],.07,.135);
    k.beam('rail',steelLight,[x,at(x,z)+.108,z],[x,at(x,n)+.108,n],.044,.067);
   }
   for(const z of [49.2,50.24]){
    const h=footing(k,at,x,z,1.11,.59,.20);
    k.slab('iron',oxide,[x,h+.40,z],[.27,.80,.51]);
   }
  }
  // Four successive roof monitors light the dispatch workshops above the
  // platform. The lead remains open from the older covered loading gallery.
  const f=footing(k,at,11.4,6.05,20.4,54.6,.38);
  k.slab('concrete',0x9c907d,[11.9,f+3.34,6.05],[18.68,6.68,53.31]);
  k.slab('sheet',steelSheet,[1.89,f+4.74,6.06],[.24,3.89,53.49]);
  k.slab('sheet',0x727b71,[2.81,f+4.19,6.05],[4.03,.21,53.21],[0,0,.057]);
  for(const z of [-13.9,-.65,12.64,25.91]){
   k.slab('sheet',redSheet,[12,f+7.66,z],[19.47,.233,13.54],[-.147,0,0]);
   k.slab('glass',0x586c67,[12,f+7.63,z+6.32],[19.31,1.91,.15]);
   k.beam('iron',steel,[2.29,f+8.58,z+6.40],[21.69,f+8.58,z+6.40],.122,.17);
   k.slab('sheet',0x748074,[2.42,f+1.66,z],[.16,3.29,5.84]);
   k.slab('concrete',concrete,[.72,f+.091,z],[3.83,.29,7.64]);
   if(detail)for(let a=-1;a<=1;a++)k.slab('iron',steel,[12+a*4.38,f+7.63,z+6.42],[.081,1.85,.07]);
  }
  for(const [x,z,c] of [[8.62,-34.1,0],[12.71,-34.11,3],[18.2,-33.7,2],[8.58,42.40,1],[15.69,43.5,4]]){
   const base=footing(k,at,x,z,2.73,12.55,.15);
   shippingBox(k,x,base,z,freight[c],detail&&z<0);
   if(z<-30&&c===3)shippingBox(k,x,base+2.59,z,freight[4],false);
  }
 },{near:150,range:498,shadows:false});
}

export function buildWorkingReaches(context){
 northTerminal(context);
 shipFittingYards(context);
 freightAccess(context);
}
