import {OUTER_HARBOUR} from '../estuary-landform.mjs';
import {footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {freightLead,transferPortal} from '../estuary-rail-and-materials.mjs';
import {railCurve} from './transit-belt.mjs';

const stone=0xa29c8a,soaked=0x67756b,iron=0x536762,red=0x9c7553;
const steel=0x858c79,slab=0x969285,tide=OUTER_HARBOUR.tide;

export const westFreightBuildings=Object.freeze([
 {id:'west-bulk-coastal-sorting',kind:'freight-exchange',pack:'belt',
  title:'West freight harbour / sorting hall and customs rail shed',point:[-48,-943],yaw:1.58,range:645},
 {id:'west-rolling-plant',kind:'open-workshop',
  title:'West freight harbour / shunter plant and wheel shop',point:[-62,-834],yaw:1.07,range:525},
 {id:'west-quay-slip-stock',kind:'quay-store',
  title:'West freight harbour / seaward transit stores',point:[-232,-919],yaw:.21,range:665},
 {id:'west-quay-power',kind:'pump-exchange',
  title:'West freight harbour / quay hydraulic power room',point:[-232,-875],yaw:.3,range:695},
 {id:'west-quay-shell-receiving',kind:'open-workshop',
  title:'West freight harbour / open machinery receiving bays by the ship',point:[-251,-840],yaw:1.71,range:615},
 {id:'return-coast-customs-library',kind:'market-hall',
  title:'Outer harbour town / customs and harbour-master offices',point:[-249,-678],yaw:.17,range:725},
 {id:'return-coast-breakwater-plant',kind:'pump-exchange',
  title:'Outer harbour town / compressor, signal tower and customs power',point:[-227,-642],yaw:-.97,range:775},
 {id:'return-coast-shift-workers',kind:'worker-street',
  title:'Outer harbour town / staggered shift-workers terraces',point:[-244,-610],yaw:1.51,range:745},
 {id:'return-coast-rail-goods',kind:'quay-store',
  title:'Outer harbour town / northern goods reception',point:[-205,-590],yaw:1.57,range:795}
]);

function sortingReach({place,ground}){
 const point=[-46,-922],yaw=1.58;
 place('West freight harbour / raised customs turnout and transfer bays',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),P=(x,z,h)=>[x,at(x,z)+h,z];
  shoreSlabs(k,at,{left:-6.35,right:8.65,start:-47.8,end:53.8});
  freightLead(k,at,[-.57,4.87],-47.5,53.5,{cars:[[-.57,-27.4,0x7f7565],[4.87,42.8,0x776855]],detail});
  for(const z of [-25.1,25.7]){
   transferPortal(k,at,{x:1.32,z,span:10.42,top:12.2,paint:0xa28f5b,detail,truss:true});
  }
  for(let z=-47.75;z<53.4;z+=4.9){
   const end=Math.min(53.8,z+4.9);
   for(const [x,color] of [[-5.93,stone],[8.17,steel]]){
    k.beam('concrete',color,P(x,z,.43),P(x,end,.43),.46,.65);
   }
   if(z>4.1&&z<22.9)continue;
   k.beam('paint',0xad9a6c,P(-4.46,z+.13,.112),P(-4.46,end-.13,.11),.125,.021);
  }
  // The unloading side of the siding is a single raised turnout platform.
  // It keeps the rail track clear and the centre open for vehicle access.
  for(const [z,length,tiers] of [[-39.2,14.1,3],[-16.9,11.1,4],[35.4,15.5,2]]){
   const x=-3.3,w=3.11,deck=footing(k,at,x,z,w,length,.36);
   for(const p of [-1.02,1.02])k.slab('concrete',stone,[x+p,deck+.125,z],[.36,.25,length-.31]);
   for(let n=0;n<tiers;n++)k.slab('iron',n%2?red:steel,[x+.07*n,deck+.33+.29*n,z],
    [w-.24-.14*n,.23,length-.36-.23*n]);
  }
 },{near:135,range:608,shadows:false});
}

function crane(k,z,deck,{lift,long,detail}){
 const x0=-9.92,x1=4.59,end=long?-33.45:-27.21,back=long?13.0:11.8;
 const base=deck+lift,railHeight=base-.40;
 for(const dz of [-3.45,3.45])for(const x of [x0,x1]){
  const centre=x===x0?x0+.74:x1-.51;
  k.slab('concrete',stone,[x,deck+.40,z+dz],[1.46,.80,2.95]);
  k.slab('iron',steel,[x,deck+1.12,z+dz],[1.15,.66,2.55]);
  k.beam('enamel',red,[x,deck+1.43,z+dz],[centre,railHeight,z+dz*.87],.47,.60);
  k.beam('iron',iron,[x,deck+4.71,z+dz],[centre,base-.94,z-dz*.78],.29,.30);
 }
 const tip=base+(long?1.26:1.92),backTop=base+(long?2.64:2.25);
 for(const dz of [-3.0,3.0]){
  const q=z+dz;
  k.beam('enamel',red,[end,tip,q],[x0,base,q],.67,.86);
  k.beam('enamel',red,[x0,base,q],[back,backTop,q],.68,.82);
  const crown=base+(long?4.74:5.13),mastX=-3.45;
  k.beam('iron',iron,[mastX,base+.23,q],[mastX,crown,q],.39,.50);
  k.beam('iron',steel,[end+1.28,tip+.19,q],[mastX,crown,q],.213,.25);
  k.beam('iron',steel,[back,backTop+.12,q],[mastX,crown,q],.22,.25);
  for(const e of [-21.60,-15.10,-7.60,1.36,7.58]){
   const roof=e<mastX?tip+.21+(crown-tip)*(e-end)/(mastX-end):crown+(backTop-crown)*(e-mastX)/(back-mastX);
   const bottom=base+(e>x0?(backTop-base)*(e-x0)/(back-x0):(tip-base)*(x0-e)/(x0-end));
   k.beam('iron',iron,[e,bottom,q],[e,roof,q],.23,.28);
  }
 }
 const ax=long?-21.0:-13.25,loadHeight=deck+(long?3.34:4.94);
 k.slab('enamel',steel,[back-2.15,backTop-.96,z],[4.22,1.69,6.61]);
 k.slab('iron',steel,[ax,base+.35,z],[2.21,.69,7.15]);
 for(const dz of [-1.29,1.29]){
  k.round('iron',iron,[ax,base+.04,z+dz],[ax,loadHeight,z+dz],detail?.051:.063);
 }
 k.slab('enamel',red,[ax,loadHeight,z],[.92,.32,4.66]);
}

function westQuay({place,ground}){
 const point=[-273,-815],yaw=0;
 place('West freight harbour / piled deep-water quay and two berth cranes',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),deck=tide+2.98-y;
  const bays=[[-69,-59,-8.5,14.5],[-59,18,-18.9,15.4],[18,44,-18.9,6.5],[44,66,-14.2,1.1]];
  for(const [start,end,left,right] of bays)for(let z=start;z<end-.025;z+=5.39){
   const n=Math.min(end,z+5.39),mid=(z+n)*.5,half=(right-left)*.5,delta=n-z;
   k.slab('concrete',slab,[left+half,deck-.24,mid],[right-left,.52,delta+.015]);
   k.slab('concrete',stone,[left+.22,deck-.45,mid],[.77,.52,delta+.014]);
   k.slab('concrete',soaked,[left+.28,deck-1.05,mid],[.68,.67,delta+.014]);
   for(const x of [left+1.14,left+half,right-1.05]){
    const bottom=Math.min(at(x,mid)-.50,tide-y-3.1);
    k.round('concrete',soaked,[x,bottom,mid],[x,deck-.47,mid],.69);
    k.slab('concrete',stone,[x,deck-.47,mid],[1.48,.42,1.81]);
   }
   k.slab('rubber',0x404a43,[left-.32,deck-.81,mid],[.49,1.48,1.47]);
   if(detail||Math.round((z-start)/5.39)%2===0)
    k.round('iron',iron,[left+.86,deck,mid],[left+.86,deck+.68,mid],.19);
   const bank=Math.max(deck-.50,Math.min(at(right+4.95,mid)+.08,deck+.50));
   k.face('concrete',0x8d907d,[[right,deck,mid-delta*.5],[right,deck,mid+delta*.5],
    [right+5.35,bank,mid+delta*.5],[right+5.35,bank,mid-delta*.5]]);
  }
  for(const x of [-10.0,4.63]){
   k.beam('iron',red,[x,deck+.08,-57.6],[x,deck+.08,43.7],.32,.17);
   k.beam('rail',steel,[x,deck+.18,-57.6],[x,deck+.18,43.7],.115,.077);
  }
  for(const s of [22,37,51,62]){
   const shore=s<44?-18.1:-13.4;
   k.beam('iron',iron,[shore,deck+.22,s],[-21.79,deck+.92,s+4.35],.047,.061);
  }
  crane(k,-20.1,deck,{lift:19.1,long:true,detail});
  crane(k,23.5,deck,{lift:14.5,long:false,detail});
 },{near:160,range:718,shadows:false,datum:tide});
}

function farShore({place,ground}){
 const point=[-263,-650],yaw=.025;
 place('Outer harbour town / northern quay bench and cargo spur',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),top=tide-y+2.67;
  for(let z=-43.8;z<49;z+=6.6){
   const end=Math.min(z+6.6,49),m=(z+end)*.5;
   k.slab('concrete',slab,[-4.2,top-.15,m],[12.4,.37,end-z+.01]);
   k.slab('concrete',stone,[-10.25,top-.67,m],[.98,1.40,end-z+.01]);
   k.slab('concrete',soaked,[-10.12,top-1.98,m],[.74,1.25,end-z+.01]);
   k.face('concrete',0x818574,[[2,top,z],[2,top,end],[10.4,at(10.4,end)+.055,end],[10.4,at(10.4,z)+.055,z]]);
   if(z<-11||z>8.8)k.slab('rubber',0x4f594f,[-10.77,top-.58,m],[.34,1.25,1.11]);
  }
  freightLead(k,()=>top-.02,[-3.55],-41.3,47.2,{cars:[],detail});
 },{near:139,range:709,shadows:false,datum:tide});
}

export function buildWestFreightHarbour(context){
 sortingReach(context);
 railCurve(context,'West freight harbour / dispatch lead to the deep-water quay',
  [[-93.2,-921.0],[-120,-921.2],[-147,-901.5],[-174,-885],[-199,-884],[-221.5,-878.4]],29);
 westQuay(context);
 farShore(context);
}
