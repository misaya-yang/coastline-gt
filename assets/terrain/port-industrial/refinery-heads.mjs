// Elevated process connections between the west tank battery and the
// instrument house, then from the inland headers to vapour recovery.
// Each trestle is founded beside the track on the actual apron.
import {footing,localGround} from '../estuary-working-reaches.mjs';

const zinc=0x93988d,pipe=0xabb4af,enamel=0x637e79,oxide=0xa66f46,steel=0x4d5f60;

export const supplyCrossings=[
 {id:'Tank metering',point:[804.4,-307],yaw:0,left:-24.4,right:21.4,reach:[-30.0,30.22],
  low:12.30,depth:3.75,frame:4.54,colour:oxide},
 {id:'Vapour recovery',point:[701.5,-449.3],yaw:Math.PI*.5,left:-20.2,right:18.3,reach:[-35.1,26.30],
  low:13.47,depth:2.56,frame:3.19,colour:enamel}
];

function supportedHeader({place,ground},plan){
 const {id,point,yaw,left,right,reach,low,depth,frame,colour}=plan;
 place('Meridian process / '+id+' bridge',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),bottom=low-y,top=bottom+depth;
  const width=frame*.5,span=right-left;
  const beam=(a,b,w,h,c=steel)=>k.beam('iron',c,a,b,w,h);
  for(const [j,x] of [left,right].entries()){
   // Separate shoes, bolsters and rigid knees. Centre bay has no piers.
   for(const z of [-width,width]){
    const base=footing(k,at,x,z,1.97,1.77,.33);
    k.slab('concrete',0x9c9480,[x,base+.71,z],[1.46,1.42,1.35]);
    k.slab('iron',steel,[x,base+1.48,z],[1.02,.18,1.05]);
    k.slab('enamel',colour,[x,(base+1.54+top)*.5,z],[.54,top-base-1.54,.57]);
    beam([x,base+2.11,z],[x,bottom-.21,-z],.22,.28);
    beam([x,bottom-2.94,z],[x+(j?-2.96:2.96),bottom,z],.29,.35,colour);
    beam([x,bottom-2.94,z],[x+(j?2.37:-2.37),bottom,z],.25,.33,colour);
   }
   for(const h of [bottom-2.91,bottom-.26,top])
    beam([x,h,-width-.33],[x,h,width+.33],.41,.34);
  }
  const bays=Math.ceil(span/4.19);
  for(const z of [-width,width]){
   k.slab('enamel',colour,[(reach[0]+reach[1])*.5,bottom,z],[reach[1]-reach[0],.49,.44]);
   k.slab('iron',steel,[(reach[0]+reach[1])*.5,bottom-.24,z],[reach[1]-reach[0],.062,.60]);
   k.slab('enamel',colour,[(left+right)*.5,top,z],[span+.77,.36,.34]);
   for(let i=0;i<bays;i++){
    const a=left+span*i/bays,b=left+span*(i+1)/bays;
    const q=i<bays*.5?top:bottom;
    beam([a,q,z],[b,top+bottom-q,z],.17,.22,colour);
    if(i>0)beam([a,bottom,z],[a,top,z],.16,.17);
    if(detail){
     k.slab('iron',steel,[a,bottom+.26,z],[.68,.58,.28]);
     beam([a,top,z],[b,top,-z],.109,.13,zinc);
    }
    if(z>0)beam([a,bottom+.36,-width],[a,bottom+.36,width],.21,.23);
   }
  }
  // Radiused pipe elbows bend into the existing dock manifolds. No solid
  // panel behind the braces. Sunlight can still enter between the pipes.
  const sizes=depth>3?[.52,.44,.33]:[.46,.31];
  const bend=(a,b,r,c)=>k.round('iron',c,a,b,r);
  for(const [i,r] of sizes.entries()){
   const z=(i-(sizes.length-1)*.5)*1.29,h=bottom+.47+r;
   const colour=i?pipe:zinc;
   bend([reach[0]+1,h,z],[reach[1]-1,h,z],r,colour);
   for(const [j,end] of reach.entries()){
    const sign=j?1:-1;
    let p=[end-sign,h,z];
    for(let n=1;n<=4;n++){
     const a=Math.PI*.125*n,q=[end-sign*(1-Math.sin(a)),h+Math.cos(a)-1,z];
     bend(p,q,r,colour);
     p=q;
    }
    const f=at(end,z);
    bend(p,[end,f+.41,z],r,colour);
    k.slab('concrete',0x9a947f,[end,f+.15,z],[1.1,.67,1.24]);
    for(const u of [f+1.12,h-2.4])bend([end,u,z],[end,u+.17,z],r+.095,steel);
    if(detail){
     const mid=end-sign*2.9;
     bend([mid-.12,h,z],[mid+.12,h,z],r+.077,steel);
    }
   }
  }
  if(depth>3){
   const center=(left+right)*.5;
   k.slab('sheet',0x728482,[center,top+.27,.0],[span+.73,.16,frame+.58],[.04,0,0]);
   for(const z of [-width,width])
    beam([left,top+.32,z],[right,top+.32,z],.17,.21,zinc);
  }
 },{bridge:true,near:128,range:683});
}

export function buildRefineryHeaders(context){
 for(const plan of supplyCrossings)supportedHeader(context,plan);
}
