import {EAST_CANAL,OUTER_HARBOUR} from '../estuary-landform.mjs';
import {footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {freightLead,transferPortal} from '../estuary-rail-and-materials.mjs';
import {railCurve} from './transit-belt.mjs';

const concrete=0xa09b88,pile=0x697870,cap=0x908c77;
const weathered=0x53655e,oxide=0x9a7652,steel=0x748779;
const tide=OUTER_HARBOUR.tide;

export const eastBasinBuildings=Object.freeze([
 {id:'east-water-gates-house',kind:'canal-house',pack:'east-basin',
  title:'East Basin / canal goods house and gate controls',point:[921,92],yaw:.96,range:740},
 {id:'east-basin-water-store',kind:'quay-store',
  title:'East Basin / masonry waterside customs stores',point:[965,36],yaw:-1.97,range:690},
 {id:'east-basin-steam-workshop',kind:'hydraulic',pack:'north',
  title:'East Basin / inland steam plant and works lift',point:[736,-278],yaw:1.52,range:645},
 {id:'east-refinery-rail-shop',kind:'coldstore',pack:'north',
  title:'East Basin / insulated short-dwell transfer store',point:[869,-329],yaw:-.68,range:715,
  replaces:[861,-325],replacesName:'East refinery / storage vessel 8'},
 {id:'east-basin-bonded-frontage',kind:'bonded',pack:'north',
  title:'East Basin / converted bonded transfer hall',point:[939,-319],yaw:-1.20,range:695,replaces:[943,-315]},
 {id:'east-basin-hull-release',kind:'hull-hall',pack:'south',
  title:'East Basin / structural dispatch and machinery hall',point:[853,-462],yaw:-.42,range:705,replaces:[960,-404]},
 {id:'east-basin-tanker-office',kind:'market-hall',
  title:'East Basin / lorry release and crew accommodation',point:[903,-416],yaw:-1.16,range:655},
 {id:'east-basin-reefer-depot',kind:'dispatch',pack:'south',
  title:'East Basin / forwarding depot and refrigerated plant',point:[916,-443],yaw:-.33,range:655}
]);

function canalLanding({place,ground}){
 const point=[921,128],yaw=-.04;
 place('East Basin / canal gate apron and canal-side train bank',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),level=tide+2.66-y;
  const left=-25.6,right=29.4;
  for(let x=left;x<right-.025;x+=5.42){
   const n=Math.min(right,x+5.42),m=(x+n)*.5;
   const edge=u=>EAST_CANAL.centre(point[0]+u)-EAST_CANAL.halfWidth*.66-point[1];
   const a=edge(x),b=edge(n),front=level-.028;
   const back=-15.39;
   const q=(u,z,h)=>[u,h,z];
   k.face('concrete',cap,[q(x,back,front),q(x,a,level),q(n,b,level),q(n,back,front)]);
   k.beam('concrete',concrete,[x,level-.21,a],[n,level-.21,b],.66,.46);
   k.beam('concrete',pile,[x,level-.79,a],[n,level-.79,b],.73,.68);
   for(const z of [-9.38,-.65,(a+b)*.5-.84]){
    const bottom=Math.min(tide-y-2.62,at(m,z)-.52);
    k.round('concrete',pile,[m,bottom,z],[m,level-.31,z],.53);
    k.slab('concrete',concrete,[m,level-.38,z],[1.22,.31,1.45]);
   }
   const end=(a+b)*.5;
   k.slab('rubber',0x404d45,[m,level-.73,end+.31],[.91,1.21,.43]);
   if(detail)k.round('iron',weathered,[m,level,end-.8],[m,level+.57,end-.8],.145);
   k.face('concrete',concrete,
    [[x,at(x,back-4.2)+.09,back-4.2],[x,front,back],[n,front,back],[n,at(n,back-4.2)+.09,back-4.2]]);
  }
  for(const d of [-.7175,.7175]){
   k.beam('iron',oxide,[left+.21,level+.10,-5.2+d],[right-.26,level+.10,-5.2+d],.146,.18);
   k.beam('rail',steel,[left+.19,level+.235,-5.2+d],[right-.24,level+.235,-5.2+d],.065,.078);
  }
  const z=2.30,x=4.6,top=level+8.63;
  for(const u of [-7.38,7.38])for(const v of [-3.12,3.48]){
   const pad=[x+u,level+.27,z+v];
   k.slab('concrete',concrete,pad,[1.17,.54,1.52]);
   k.beam('iron',weathered,[x+u,level+.55,z+v],[x+u,top,z+v],.42,.51);
   k.beam('iron',oxide,[x+u,top-2.21,z+v],[x+u*.64,top-.13,z+v],.19,.25);
  }
  for(const v of [-3.12,3.48]){
   k.beam('enamel',oxide,[x-8.93,top,z+v],[x+8.97,top,z+v],.65,.72);
   const outer=13.95;
   k.beam('iron',weathered,[x-1.4,top,z+v],[x-1.4,top+.37,outer],.36,.48);
  }
  k.slab('iron',weathered,[x-1.4,top+.64,7.8],[3.03,.57,4.62]);
  for(const v of [-.42,.42])k.round('iron',weathered,[x-1.4+v,top+.36,8.1],
    [x-1.4+v,level+3.33,8.1],detail?.042:.060);
  k.slab('iron',oxide,[x-1.4,level+3.24,8.1],[2.09,.22,.73]);
 },{near:142,range:679,shadows:false,datum:tide});
}

function roadBlock({place,ground},plan){
 const {point,yaw,width,length,title,tracks}=plan;
 place(title,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),h=width*.5,L=length*.5;
  const P=(x,z,d=0)=>[x,at(x,z)+d,z];
  shoreSlabs(k,at,{left:-h,right:h,start:-L,end:L});
  freightLead(k,at,tracks,-L+.22,L-.16,{cars:[],detail});
  for(let z=-L;z<L-.04;z+=5.04){
   const n=Math.min(L,z+5.04);
   k.beam('concrete',concrete,P(-h+.23,z,.32),P(-h+.23,n,.32),.51,.57);
   k.beam('concrete',cap,P(h-.32,z,.19),P(h-.32,n,.19),.63,.37);
   if(Math.floor((z+L)/5.04)%3!==1)
    k.beam('paint',0xafa077,P(-h+5.76,z+.15,.112),P(-h+5.76,n-.16,.11),.113,.021);
  }
  const baseX=-h+2.53;
  for(const [i,z] of [-L+13,-L+34,L-11.0].entries()){
   const base=footing(k,at,baseX,z,3.92,13.73,.72);
   const tiers=detail?3+i:2+i;
   for(const x of [-1.24,1.24])
    k.slab('concrete',concrete,[baseX+x,base+.13,z],[.43,.26,13.02]);
   for(let t=0;t<tiers;t++)
    k.slab('iron',t%2?oxide:steel,[baseX+t*.07,base+.35+t*.349,z+.15*t],
     [3.49-t*.13,.315,12.60-t*.32]);
  }
  if(width>25){
   for(const [z,lift] of [[-16.89,11.33],[15.9,9.78]])
    transferPortal(k,at,{x:4.57,z,span:h*.86,top:lift,paint:0x9e8e63,detail,truss:true});
   // A continuous loading sill makes the conduit connect the process lines
   // at the adjoining halls, rather than ending above the court.
   for(const x of [h-3.9,h-2.42]){
    for(let z=-L+3;z<L-3;z+=9.23){
     const f=footing(k,at,x,z,.95,1.20,.26);
     k.beam('iron',weathered,[x,f,z],[x,5.91,z],.223,.277);
     if(z+9.23<L){
      k.round('iron',steel,[x,6.14,z],[x,6.14,z+9.23],.231);
      k.round('iron',oxide,[x,5.56,z],[x,5.56,z+9.23],.114);
     }
    }
   }
  }
 },{near:125,range:590,shadows:false});
}

export function buildEastBasinDistrict(context){
 canalLanding(context);
 for(const site of [
  {title:'East Basin / steam and inland receiving sidings',point:[759,-284],yaw:.23,width:17.75,length:53.2,tracks:[2.72]},
  {title:'East Basin / dock wagon transfer and long press court',point:[855,-398],yaw:.16,width:34.60,length:82.5,tracks:[2.14,6.05]},
  {title:'East Basin / outbound cold-chain and bonded apron',point:[896,-477],yaw:.25,width:21.5,length:53.6,tracks:[.68]}
 ])roadBlock(context,site);
 railCurve(context,'East Basin / dispatch lead shared by bonded halls',
  [[865,-433],[880,-446],[891,-459],[897,-478],[892,-497],[885,-517]],25);
}
