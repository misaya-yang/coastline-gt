import {footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {freightLead} from '../estuary-rail-and-materials.mjs';

const slab=0x928b79,wetBase=0x696f66,light=0x989585,steel=0x505e59;
const sienna=0x895d46,sheet=0x77837d,railTone=0x9d8e6e;

function station(track,s,d){
 const p=track.sample(s);
 return [p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d,p.y];
}

export const eastExchangeBuildings=Object.freeze([
 {id:'north-plate-powerhouse',title:'East exchange / rail plate works and compressor house',kind:'hydraulic',pack:'north',
  point:[839,899],yaw:-1.11,range:638},
 {id:'north-plate-warehouse',title:'East exchange / plate forwarding store and packing floor',kind:'quay-store',
  point:[878,866],yaw:-.79,range:665}
]);

const bankFrontages = [
 {name:'Customs bowl / raised timber reeving and lorry dispatch bank',start:1407,offset:15.05,
  width:17.2,style:'timber',bays:[18,19,17,17,18],clad:0x8e7e6d,deckDrop:1.24},
 {name:'North interchange / upper wagon standing and fabrication bank',start:1849,offset:15.5,
  width:17.5,style:'rail',bays:[18,18,21,19,18,18],clad:0x797e72,deckDrop:1.12}
];

const timberBanks=[
 [[.57,5.35,11.3,4.75,2]],
 [[.40,5.34,10.3,4.76,5],[.77,6.1,4.0,3.76,3]],
 [[.65,6.79,7.48,4.16,2]],
 [[.49,5.72,12.4,4.81,4]],
 []
];
const sawnTones=[0xb59a72,0xa68b65,0xbca582,0x9e865f];

function timberStock(k,P,from,length,offset,index,detail){
 for(const [progress,side,run,width,lifts] of timberBanks[index]){
  const arc=from+progress*length,centre=offset+side;
  const grade=Math.max(...[-1,1].flatMap(a=>[-1,1].map(b=>P(arc+a*run*.5,centre+b*width*.5,.05)[1])));
  const end=(station,lateral,h)=>{
   const [x,,z]=P(station,lateral);
   return [x,grade+h,z];
  };
  const loadHeight=.785;
  for(const span of [-.34,.34]){
   const s=arc+span*run,l=centre-width*.5,r=centre+width*.5;
   const left=P(s,l,.04),right=P(s,r,.04);
   k.beam('concrete',slab,[left[0],left[1]-.04,left[2]],[left[0],grade+.16,left[2]],.64,.71);
   k.beam('concrete',slab,[right[0],right[1]-.04,right[2]],[right[0],grade+.16,right[2]],.64,.71);
   k.beam('iron',steel,end(s,l-.20,.25),end(s,r+.20,.25),.38,.41);
  }
  // The rail-side row holds full packets. The open side serves the lorry
  // and the cross-bay cranes, with space to run the forks under the loads.
  for(let lift=0;lift<lifts;lift++){
   const narrowing=width-lift*.13,usable=run-lift*.24,height=loadHeight+lift*.55;
   const layers=detail?3:2,board=.49/layers;
   for(const lane of [-1,1]){
    const d=centre+lane*narrowing*.25+lift*.04;
    for(let i=0;i<layers;i++){
     const tint=sawnTones[(index+lift+i+Number(lane>0))%sawnTones.length];
     const h=height-.33+board*.5+i*board,s=usable*.5-(i%2)*.17;
     k.beam('paint',tint,end(arc-s,d,h),end(arc+s,d,h),narrowing*.5-.066,board-.014);
    }
   }
   for(const spacer of [-.30,.30]){
    const s=arc+spacer*usable;
    k.beam('paint',0x665945,end(s,centre-narrowing*.49,height+.193),
     end(s,centre+narrowing*.49,height+.193),.19,.086);
   }
  }
 }
}

function raisedBank({place,track,ground},plan){
 const {name,offset,width,style,deckDrop,clad}=plan;
 const rail=style==='rail',outer=offset+width;
 const end=plan.start+plan.bays.reduce((sum,len)=>sum+len,0);
 let start=plan.start;
 for(const [index,length] of plan.bays.entries()){
  const from=start,to=from+length,mid=(from+to)*.5;
  start=to;
  const origin=station(track,mid,offset+7.2),yaw=track.sample(mid).yaw;
  place(name,origin,yaw,(k,detail,y)=>{
   const c=Math.cos(yaw),s=Math.sin(yaw);
   const P=(arc,d,h=0,base=false)=>{
    const [x,z,roadY]=station(track,arc,d),dx=x-origin[0],dz=z-origin[1];
    const land=ground(x,z),grade=Math.max(land+.11,roadY-deckDrop);
    // Keep the truck mouths connected to the adjoining flat at each end.
    const fade=Math.min(1,(arc-plan.start)/17,(end-arc)/18);
    const top=land+(grade-land)*Math.max(0,fade);
    return [c*dx-s*dz,(base?land:top)-y+h,s*dx+c*dz];
   };
   const skin=(material,tone,...points)=>k.face(material,tone,points);
   const d=offset;
   const trackCenters=rail&&index>0&&index<plan.bays.length-1?[d+6.1,d+9.4]:[];
   for(let arc=from;arc<to-.03;arc+=3.51){
    const next=Math.min(arc+3.51,to);
    const a=P(arc,d,.02),b=P(next,d,.02);
    const footA=P(arc,d-.38,-.19,true),footB=P(next,d-.38,-.19,true);
    skin('concrete',wetBase,footA,footB,b,a);
    skin('concrete',wetBase,P(arc,outer,-.23,true),P(arc,outer,.015),P(next,outer,.015),P(next,outer,-.23,true));
    for(const [l,r,tone] of [[d,d+2.1,light],[d+2.1,d+9.7,0x7d7a6c],[d+9.7,outer,slab]]){
     skin('concrete',tone,P(arc+.013,l,.042),P(next-.013,l,.042),P(next-.013,r,.042),P(arc+.013,r,.042));
    }
    const roadEdge=d-2.38;
    skin('concrete',0x7c7a6d,P(arc,roadEdge,.12,true),P(next,roadEdge,.12,true),
     P(next,d-.36,.10,true),P(arc,d-.36,.10,true));
    k.beam('concrete',light,P(arc,roadEdge,.16,true),P(next,roadEdge,.16,true),.26,.19);
    k.beam('concrete',light,a,b,.29,.34);
    const divider=rail?d+3.78:d+3.45;
    k.beam('paint',railTone,P(arc+.08,divider,.068),P(next-.12,divider,.064),.136,.02);
    for(const x of trackCenters){
     for(const side of [-.7175,.7175]){
      k.beam('iron',sienna,P(arc,x+side,.099),P(next,x+side,.099),.139,.107);
      k.beam('rail',steel,P(arc,x+side,.163),P(next,x+side,.163),.063,.069);
     }
    }
   }
   if(rail&&(index===1||index===plan.bays.length-2)){
    const arc=index===1?from+.68:to-.68;
    for(const x of trackCenters){
     k.beam('iron',sienna,P(arc,x-.88,.73),P(arc,x+.88,.73),.27,.39);
     k.beam('iron',steel,P(arc,x-.66,.14),P(arc,x+.67,.14),.31,.24);
    }
   }
   // Leave the two end bays and the middle truck crossing open to the lower
   // courts. The long inner steel frames follow the surveyed road in panels.
   const tall=rail?8.25:7.38,shift=rail?2.6:1.8;
   const open=index===0||index===plan.bays.length-1||index===(rail?3:2);
   const front=d+2.3,back=outer-.82,middle=front+(back-front)*(rail?.37:.57);
   const roof=(arc,side,h)=>P(arc,side,tall+h);
   if(!rail)timberStock(k,P,from,length,d,index,detail);
   for(const arc of [from+1.2,to-1.24]){
    for(const p of [front,back]){
     k.beam('concrete',slab,P(arc,p,-.28,true),P(arc,p,.23),.97,.83);
     k.beam('iron',steel,P(arc,p,.19),roof(arc,p,.04),rail?.46:.31,.59);
     k.beam('iron',sienna,roof(arc,p,-1.91),roof(arc,p+(p===front?1.7:-1.7),-.39),.18,.24);
    }
    k.beam('iron',steel,roof(arc,front,-.19),roof(arc,back,-.19),.26,.49);
    if(!open){
     k.beam('iron',steel,roof(arc,front,0),roof(arc,middle,shift),.24,.40);
     k.beam('iron',steel,roof(arc,middle,shift),roof(arc,back,0),.24,.40);
    }
   }
   if(open){
    for(const p of [front,back])k.beam('iron',steel,roof(from+1.19,p,-.16),roof(to-1.19,p,-.16),.43,.56);
    k.beam('iron',railTone,roof(mid,front,.19),roof(mid,back,.19),.63,.89);
    k.beam('iron',steel,roof(mid,middle,.19),P(mid,middle,2.66),.051,.061);
    k.beam('iron',sienna,P(mid-.92,middle,2.53),P(mid+.92,middle,2.53),.23,.38);
    return;
   }
   const roofSkin=(x0,x1,h0,h1,tone)=>{
    const top=[roof(from+.40,x0,h0),roof(to-.45,x0,h0),roof(to-.45,x1,h1),roof(from+.40,x1,h1)];
    const under=top.map(([x,y,z])=>[x,y-.17,z]);
    skin('sheet',tone,...top);
    skin('sheet',0x6d6a61,...under.reverse());
   };
   roofSkin(front-.36,middle,0,shift,clad);
   roofSkin(middle,back+.39,shift,-.07,rail?0x87938a:0x948168);
   for(const p of [front-.32,back+.32])
    k.beam('iron',steel,roof(from+.29,p,-.08),roof(to-.29,p,-.08),.168,.22);
   if(rail){
    skin('sheet',sheet,roof(from+.48,back,-3.55),roof(to-.48,back,-3.55),
     roof(to-.48,back,0),roof(from+.48,back,0));
    skin('glass',0x556e6b,roof(to-.4,back-.13,-1.88),roof(from+.4,back-.13,-1.88),
     roof(from+.4,back-.13,-.81),roof(to-.4,back-.13,-.81));
   }else{
    skin('sheet',0x897763,roof(from+.48,back,-2.36),roof(to-.48,back,-2.36),
     roof(to-.48,back,0),roof(from+.48,back,0));
   }
   if(detail)k.beam('iron',steel,roof(from+length*.45,front-.31,-.02),roof(from+length*.45,middle,shift+.08),.09,.12);
  },{near:113,range:489,shadows:false});
 }
}

function plateStock(k,at,detail){
 // On the road side of the rail, the unloading bench feeds three bays of
 // progressively sorted stock. The throat at +12 m stays open to the cranes.
 const stored=[[-23.9,10.8,3,false],[-10.4,11.9,6,true],[3.75,10.2,5,true],[22.6,11.6,4,false]];
 for(const [z,run,packs,racked] of stored){
  const x=-7.13,w=3.15;
  const y=footing(k,at,x,z,w+.26,run+.35,1.12);
  const tiers=racked?[.32,2.14]:[.32];
  if(racked){
   for(const dx of [-1.30,1.30])for(const load of [-.43,0,.43]){
    const cz=z+run*load;
    k.beam('enamel',0x9b967e,[x+dx,y,cz],[x+dx,y+3.09,cz],.224,.285);
   }
  }
  const count=detail?packs:Math.ceil(packs*.5),pitch=packs*.245/count;
  for(const tier of tiers){
   for(const dx of [-1.05,1.05]){
    k.slab('enamel',0x847d64,[x+dx,y+tier-.082,z],[.48,.24,run-.19]);
   }
   for(const offset of [-.31,.30]){
    k.slab('iron',steel,[x,y+tier,z+offset*run],[w,.14,.48]);
   }
   for(let i=0;i<count;i++){
    const taper=(i/count)*.62;
    const pos=[x+(i%2)*.057,y+tier+.064+(i+.5)*pitch,z+.04*i];
    k.slab('iron',i%3===1?0x917c67:0x9a9c8b,pos,[w-.20-taper,pitch-.027,run-.58-taper]);
   }
  }
 }
}

function plateMarshalling({place,ground}){
 const point=[725,984],yaw=-.11;
 place('North working district / heavy carriage apron and storage cradle lanes',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),base=at(0,0),P=(x,z,h=0)=>[x,at(x,z)+h,z];
  const x0=-8.95,x1=8.55,z0=-31.1,z1=32.3;
  shoreSlabs(k,at,{left:-9.70,right:9.79,start:z0,end:z1,light:false});
  freightLead(k,at,[-3.3,4.05],z0+.2,z1-.2,{cars:[[-3.3,4.6,0x80745b],[4.05,-18.1,0x736c58]],detail});
  const eave=base+9.60,high=eave+2.2,head=eave+.14;
  for(const z of [-25.4,-16.65,-7.92,.81,9.63,18.4,26.11]){
   for(const x of [x0,x1]){
    const f=footing(k,at,x,z,1.15,1.46,.31);
    k.beam('iron',steel,[x,f,z],[x,eave,z],.38,.44);
    k.beam('iron',steel,[x,eave-1.96,z],[x*.81,eave-.36,z],.18,.271);
   }
   if(z>9.64)continue;
   k.beam('iron',steel,[x0,eave-.11,z],[x1,eave-.11,z],.22,.48);
   const spine=-1.7;
   k.beam('iron',steel,[x0,eave,z],[spine,high,z],.26,.36);
   k.beam('iron',steel,[spine,high,z],[x1,eave,z],.26,.36);
  }
  for(const x of [x0,x1]){
   k.beam('iron',sienna,[x,eave-.59,-28.1],[x,eave-.59,28.4],.24,.53);
   k.beam('rail',steel,[x,eave-.27,-28.1],[x,eave-.27,28.4],.091);
  }
  k.slab('sheet',0x787b71,[(x0-1.70)*.5,eave+1.10,-7.90],[7.98,.21,36.8],[0,0,.294]);
  k.slab('sheet',0x889184,[(x1-1.70)*.5,eave+1.10,-7.90],[10.82,.21,36.8],[0,0,-.211]);
  k.slab('sheet',0x777f73,[x1,eave-2.2,-8.2],[.23,4.36,34.8]);
  k.beam('iron',railTone,[x0,head,20.61],[x1,head,20.61],.91,.92);
  k.slab('iron',steel,[1.91,head-.16,20.61],[2.58,.48,1.71]);
  k.beam('iron',steel,[1.91,head-.38,20.61],[1.91,base+3.52,20.61],.059);
  k.slab('iron',sienna,[1.91,base+3.47,20.61],[.81,.34,.53]);
  plateStock(k,at,detail);
  for(const z of [-21.9,-8.3,4.62]){
   const x=.38,foot=footing(k,at,x,z,2.85,4.47,.19);
   for(const edge of [-1.03,1.03]){
    k.slab('concrete',slab,[x+edge,foot+.145,z],[.36,.29,3.91]);
   }
   for(let layer=0;layer<(detail?4:2);layer++){
    k.slab('iron',layer%2?sienna:steel,[x+.03*layer,foot+.37+layer*.14,z],[2.61-layer*.10,.14,3.70]);
   }
  }
  for(let z=z0;z<z1-.5;z+=5.45){
   const n=Math.min(z1,z+5.41);
   k.beam('concrete',light,P(x0-.37,z,.63),P(x0-.37,n,.63),.73,1.14);
   if(detail)k.beam('paint',railTone,P(x0+.11,z+.16,1.205),P(x0+.11,n-.16,1.205),.10,.025);
  }
 },{near:131,range:528,shadows:false});
}

function plateDispatch({place,ground}){
 const point=[858,890],yaw=.585;
 place('East exchange / forwarding spur and fork loading lane',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  shoreSlabs(k,at,{left:-4.5,right:4.9,start:-26.4,end:27.9});
  freightLead(k,at,[-1.90],-26.1,27.6,{cars:[[-1.90,10.6,0x80745b]],detail});
  for(let z=-23.5;z<27.9;z+=3.86){
   const next=Math.min(27.85,z+3.83);
   k.beam('concrete',slab,[3.19,at(3.19,z)+.47,z],[3.19,at(3.19,next)+.47,next],1.53,.85);
  }
  const offset=2.48,z=5.47;
  const foot=footing(k,at,offset,z,2.02,5.89,.26);
  k.slab('iron',steel,[offset,foot+.031,z],[1.79,.064,5.54]);
 },{near:118,range:528,shadows:false});
}

export function buildNorthExchangeFrontages(context){
 for(const plan of bankFrontages)raisedBank(context,plan);
 plateMarshalling(context);
 plateDispatch(context);
}
