import {buildFreightFrontages} from './port-industrial/freight-frontage.mjs';

const CONTAINER_LENGTH=12.192,CONTAINER_WIDTH=2.438,CONTAINER_HEIGHT=2.591;
const cargoPaint=[0x965b46,0x5a7775,0x82725c,0x516b79,0x929082,0x776155];
const dark=0x45494c,steel=0x7b8586,concrete=0x969188;

export function shippingBox(k,x,y,z,color,detail){
  const L=CONTAINER_LENGTH,W=CONTAINER_WIDTH,H=CONTAINER_HEIGHT;
  k.slab('sheet',color,[x,y+H*.5,z],[W-.10,H-.16,L-.15]);
  for(const d of [-1,1]){
    for(const h of [.09,H-.09])k.slab('enamel',color,[x+d*(W*.5-.035),y+h,z],[.083,.17,L]);
    for(const m of [-1,1])k.slab('enamel',color,[x+d*(W*.5-.067),y+H*.5,z+m*(L*.5-.062)],[.153,H,.153]);
  }
  if(!detail)return;
  const face=z+L*.5+.012;
  for(const a of [-.59,.59]){
    k.slab('enamel',color,[x+a,y+H*.5,face],[1.07,H-.38,.035]);
    for(const d of [-.31,.31]){
      k.round('iron',steel,[x+a+d,y+.21,face+.048],[x+a+d,y+H-.21,face+.048],.021);
      k.slab('iron',0x918b77,[x+a+d+.101,y+.80,face+.055],[.22,.029,.032]);
      for(const h of [.39,1.18,1.97])k.slab('enamel',color,[x+a+d*.4,y+h,face+.050],[.32,.051,.069]);
    }
  }
}

export function wagon(k,x,y,z,i,detail){
  const L=14.35;
  k.slab('iron',0x5c5149,[x,y+.95,z],[2.88,.35,L]);
  for(const side of [-1,1]){
    for(const t of [-1,1]){
      k.slab('iron',dark,[x+side*.96,y+.46,z+t*4.6],[.45,.48,2.0]);
      const offsets=detail?[-.62,.62]:[0];
      for(const off of offsets)k.round('iron',0x515150,[x+side*.60,y+.42,z+t*4.6+off],[x+side*1.00,y+.42,z+t*4.6+off],.417);
    }
  }
  for(const a of [-1,1])k.slab('iron',dark,[x,y+.58,z+a*7.3],[.44,.21,.76]);
  shippingBox(k,x,y+1.16,z,cargoPaint[i%cargoPaint.length],detail);
}

function yards(k,ground,x0,z0,low){
  // Rail centres share the railhead elevations with the parked wheelsets.
  for(const [n,x] of [227,232.2,237.4,242.6,247.8].entries()){
    const center=x-x0;
    for(let z=-72;z<71;z+=11){
      const h0=ground(x,z0+z),h1=ground(x,z0+z+11);
      k.beam('concrete',0x6d695f,[center,h0+.03,z],[center,h1+.03,z+11.04],3.28,.22);
      for(const side of [-1,1]){
        const rx=center+side*.7175;
        k.beam('iron',0x72574b,[rx,h0+.17,z],[rx,h1+.17,z+11.025],.119,.17);
        k.beam('rail',0xa3a5a0,[rx,h0+.269,z],[rx,h1+.269,z+11.025],.072,.031);
      }
    }
    const spacing=low?1.86:.62;
    for(let z=-69+(n%2)*.12;z<70;z+=spacing){
      const h=ground(x,z0+z);
      k.slab('concrete',0x8e887e,[center,h+.132,z],[2.55,.14,.238]);
    }
    if([0,2,3].includes(n)){
      const length=n===2?5:3;
      for(let i=0;i<length;i++){
        const z=-46+n*13+i*14.65;
        wagon(k,center,ground(x,z0+z)+.284,z,i+n,!low);
      }
    }
  }
}

function railCrane(k,low){
  const paint=0xb29051,iron=0x71684f,gauge=29.4,span=gauge/2,top=22.1;
  for(const side of [-1,1]){
    for(const lane of [-1,1]){
      k.beam('enamel',paint,[side*span,1.45,lane*5.7],[side*(span-.92),top,lane*4.1],1.36,1.12);
      k.slab('concrete',concrete,[side*span,-.35,lane*5.73],[3.6,1.35,5.6]);
      k.slab('iron',iron,[side*span,.86,lane*5.7],[1.99,1.44,4.05]);
      if(!low)for(const d of [-1,0,1])k.round('iron',dark,
        [side*span-.90,.44,lane*5.7+d*1.02],[side*span+.91,.44,lane*5.7+d*1.02],.61);
    }
    k.slab('enamel',paint,[side*span,5.7,0],[1.09,.78,11.3]);
    k.beam('iron',iron,[side*span,5.6,-4.2],[side*(span-.5),14.2,4.0],.51,.51);
  }
  for(const lane of [-1,1]){
    k.slab('enamel',paint,[.75,top,lane*4.1],[39.4,1.66,1.27]);
    k.slab('enamel',paint,[3.0,top+3.38,lane*4.1],[35.3,.71,.78]);
    for(let i=0;i<9;i++){
      const x=-14.6+i*3.9;
      k.beam('enamel',paint,[x,top+.8,lane*4.1],[x+3.9,top+3.31,lane*4.1],.26);
      k.beam('iron',iron,[x,top+.8,lane*4.1],[x,top+3.38,lane*4.1],.21);
    }
    if(!low){
      k.slab('iron',iron,[.4,top-1.01,lane*5.12],[39.1,.19,1.18]);
      for(let i=0;i<10;i++)k.beam('iron',steel,[-18+i*4.1,top-.87,lane*5.71],[-18+i*4.1,top+.35,lane*5.71],.054);
      k.beam('iron',steel,[-18.9,top+.34,lane*5.72],[20.2,top+.34,lane*5.72],.061);
    }
  }
  k.slab('enamel',0xb0a285,[3.7,top+.86,0],[3.15,1.35,9.2]);
  k.slab('iron',iron,[3.7,top-.59,3.7],[2.55,.26,2.26]);
  k.slab('glass',0x5b7376,[3.7,top+.06,4.0],[2.36,1.34,1.89]);
  for(const a of [-1,1])for(const b of [-1,1])k.round('iron',0x515657,
    [3.7+a*1.05,top-.1,b*2.34],[3.7+a*1.05,9.4,b*2.34],.038);
  k.slab('enamel',paint,[3.7,9.4,0],[2.51,.41,12.14]);
  k.slab('enamel',paint,[3.7,9.11,0],[1.03,.22,13.4]);
  if(!low)ladder(k,span+.79,5.5,20.8,-.54);
}

function ladder(k,x,z,top,y=0){
  for(const side of [-1,1])k.beam('iron',steel,[x+side*.27,y,z],[x+side*.27,top,z],.055);
  for(let h=y+.22;h<top;h+=.36)k.beam('iron',steel,[x-.27,h,z],[x+.27,h,z],.036);
}

function loadingHall(k,{w,d,h,color,low}){
  const roofPitch=.133,base=.78,eaves=base+h,rise=w*.5*roofPitch,front=d*.5;
  k.slab('concrete',concrete,[0,base*.5-.31,0],[w+1.31,base+.62,d+1.18]);
  k.slab('sheet',color,[0,base+h*.5,-front+.08],[w,h,.16]);
  k.slab('sheet',color,[0,(4.64+eaves)*.5,front-.08],[w,eaves-4.64,.16]);
  const bays=[];
  for(let x=-w*.5+4.1;x<w*.5-2.5;x+=6.3)bays.push(x);
  let edge=-w*.5;
  for(const x of bays){
    const left=x-2.01;
    if(left>edge)k.slab('sheet',color,[(left+edge)*.5,2.32,front-.09],[left-edge,4.64,.18]);
    edge=x+2.01;
  }
  if(edge<w*.5)k.slab('sheet',color,[(edge+w*.5)*.5,2.32,front-.09],[w*.5-edge,4.64,.18]);
  k.slab('concrete',0x716f66,[0,.37,-.32],[w-.26,.22,d-.30]);
  k.slab('rubber',0x383a39,[0,3.0,front-7.6],[w-.41,5.58,.08]);
  for(const side of [-1,1]){
    k.slab('sheet',0x778182,[side*w*.255,eaves+rise*.49,0],[Math.hypot(w*.52,rise),.24,d+1.93],[0,0,-side*Math.atan(roofPitch)]);
    k.slab('iron',steel,[side*(w*.5+.51),eaves-.04,0],[.27,.22,d+2.07]);
    k.slab('sheet',color,[side*(w*.5-.06),base+h*.5,0],[.12,h,d]);
    k.slab('concrete',0x7f7e73,[side*(w*.5-.018),1.19,0],[.09,1.44,d+.065]);
    for(let z=-d*.5+4.7;z<d*.5-1.7;z+=7.35){
      k.slab('glass',0x657d7a,[side*(w*.5+.037),eaves-1.06,z],[.092,1.05,5.88]);
      k.slab('iron',0x89939a,[side*(w*.5+.07),eaves-1.55,z],[.131,.071,6.14]);
      if(!low)for(const a of [-1,0,1])k.slab('iron',steel,[side*(w*.5+.087),eaves-1.06,z+a*1.77],[.093,1.05,.06]);
    }
  }
  k.slab('iron',steel,[0,eaves+rise+.027,0],[.31,.185,d+1.86]);
  const colours=[0x5c666a,0x6f7a79,0x87877d];
  for(const [i,x] of bays.entries()){
    const opened=i%4===1;
    if(!opened)k.slab('iron',0x33373a,[x,2.42,front+.18],[4.33,4.18,.27]);
    else k.slab('iron',0x53564f,[x,4.28,front+.20],[4.33,.32,.38]);
    if(!opened)k.slab('sheet',colours[i%3],[x,2.49,front+.337],[3.65,3.86,.018]);
    if(opened&& !low){
      k.slab('concrete',0x6d6c64,[x,.25,front-1.42],[3.98,.26,2.67]);
      for(const side of [-1,1])k.beam('iron',0x626b69,[x+side*1.98,.45,front-.14],[x+side*1.98,eaves-.13,front-.14],.16,.25);
      k.slab('enamel',0x818373,[x+.76,.74,front-2.65],[.88,.51,1.57]);
      k.slab('iron',0x766b56,[x+.76,.43,front-2.65],[1.16,.118,1.74]);
    }
    for(const edge of [-1,1]){
      k.slab('rubber',0x383c3b,[x+edge*1.81,2.42,front+.48],[.175,4.05,.36]);
      k.slab('paint',0xad9256,[x+edge*2.31,.68,front+1.62],[.21,1.36,.21]);
    }
    k.slab('concrete',0x80817b,[x,.31,front+.80],[4.68,.62,1.76]);
    k.slab('enamel',0x587479,[x,4.73,front+.68],[5.1,.23,1.82],[.12,0,0]);
  }
  if(!low)for(let z=-d*.29;z<d*.42;z+=9.8){
    k.slab('enamel',0x849084,[w*.26,eaves+rise*.44+.27,z],[1.71,.56,2.25]);
    k.slab('iron',0x666e6c,[w*.26,eaves+rise*.44+.57,z],[1.90,.105,2.47]);
  }
  // Closed gable with a continuous ridge. The end faces have independent winding.
  for(const side of [-1,1]){
    const z=side*(front+.001);
    const ends=[[-w*.5,eaves-.21,z],[w*.5,eaves-.21,z],[0,eaves+rise,z]];
    k.face('sheet',color,side>0?ends:ends.reverse());
  }
  if(!low)ladder(k,w*.5+.44,-d*.5+4.3,eaves+.49,-.15);
}

function truck(k,x,z,color,low){
  const y=0;
  k.slab('iron',dark,[x,y+.71,z],[2.55,.36,10.62]);
  k.slab('sheet',color,[x,y+2.24,z+1.41],[2.53,2.74,8.6]);
  k.slab('enamel',0xb2b2a3,[x,y+1.60,z-4.1],[2.39,2.80,2.58]);
  k.slab('glass',0x526d72,[x,y+2.26,z-5.41],[2.19,.79,.068]);
  k.slab('rubber',dark,[x,y+.93,z-5.43],[2.47,.36,.176]);
  for(const side of [-1,1]){
    k.slab('glass',0x596b6c,[x+side*1.21,y+2.27,z-4.40],[.071,.69,1.06]);
    for(const zz of [-3.8,2.81,4.01])k.round('rubber',0x333738,[x+side*.68,y+.49,z+zz],[x+side*1.24,y+.49,z+zz],.47);
    if(!low)k.slab('iron',steel,[x+side*1.42,y+2.14,z-5.40],[.16,.32,.128]);
  }
}

export function buildEstuaryYard(context){
  const {place,ground}=context;
  for(const [z,tag] of [[636,'arrival tracks'],[779,'intermodal sidings']]){
    const x=238;
    place('East rail / '+tag,[x,z],0,(k,detail,y)=>yards(k,(x,z)=>ground(x,z)-y,x,z,!detail),{near:160});
  }
  for(const [x,z] of [[237,710],[240,789],[614,1008]]){
    place('East rail / double-girder transfer crane',[x,z],0,(k,detail)=>railCrane(k,!detail),{near:155});
  }
  const halls=[
    [157,479,Math.PI*.53,50,37,10.4,0x889394,'Gatehouse / wagon repair'],
    [366,553,Math.PI*.5,41,34,9.4,0x827763,'East rail / freight office'],
    [432,838,0,66,50,13.9,0x8f9796,'North terminal / bonded warehouse'],
    [518,828,.03,58,56,13.1,0x99958b,'North terminal / reefer works'],
    [550,968,Math.PI*.89,61,29,12.1,0x859184,'North terminal / inbound inspection shed'],
    [662,1011,Math.PI,83,31,14.6,0x9e968a,'North terminal / customs transit shed'],
    [559,733,Math.PI*.52,64,43,10.3,0x7a8580,'North terminal / cross-dock'],
    [778,807,-Math.PI*.5,65,34,10.5,0x8c9287,'North terminal / truck sorting bay'],
    [763,438,Math.PI*.14,55,37,11.4,0x7f8b8c,'Causeway / engineering stores'],
    [135,-625,Math.PI*.61,43,35,9.0,0x969085,'South dyke / maintenance depot'],
    [82,-468,Math.PI*.52,47,32,10.6,0x96948a,'South dyke / electrical workshop'],
    [191,-396,-Math.PI*.55,51,34,12.2,0x7d8686,'South dyke / municipal service hall']
  ];
  for(const [x,z,yaw,w,d,h,color,name] of halls){
    place(name,[x,z],yaw,(k,detail)=>loadingHall(k,{w,d,h,color,low:!detail}),{near:170});
  }
  for(const [x,z,yaw] of [[429,863,0],[505,865,0],[599,737,-Math.PI*.5],[782,471,-.15],[83,-449,Math.PI*.46]]){
    place('Freight / parked curtain-siders',[x,z],yaw,(k,detail)=>{
      for(const [n,d] of [-7.1,.1,7.0].entries())truck(k,d,n%2?3.8:0,cargoPaint[n+1],!detail);
    },{near:120});
  }
  for(const [x,z,yaw] of [[269,630,0],[279,780,.03],[489,922,Math.PI*.5],[607,989,Math.PI*.51],[627,914,Math.PI*.55],[681,991,Math.PI*.53],[716,1027,-.34],[764,582,-.89],[198,-437,.03]]){
    place('Freight / marked container rows',[x,z],yaw,(k,detail)=>{
      for(let a=0;a<3;a++)for(let b=0;b<2;b++){
        shippingBox(k,(a-1)*3.38,.11,(b-.5)*15.17,cargoPaint[(a+2*b)%6],detail);
        if(b+a!==2)shippingBox(k,(a-1)*3.38,2.711,(b-.5)*15.17,cargoPaint[(2*a+b+2)%6],false);
      }
    },{near:110});
  }
  buildFreightFrontages(context,shippingBox,wagon);
}
