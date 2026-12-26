import {timberHoist} from './port-industrial/north-hoists.mjs';
import {edgeLine,footing,localGround,shoreSlabs} from './estuary-working-reaches.mjs';
import {shippingBox,wagon} from './estuary-yard.mjs';

const agedSteel=0x60716c,galvanized=0x89938a,oxide=0x845b45;
const cement=0x9a9382,ballast=0x716d61;
const freight=[0x906146,0x6f827a,0x596d76,0x8b8876];

export function freightLead(k,at,centres,start,end,{cars=[],detail}={}){
 for(const center of centres){
  for(let z=start;z<end-.04;z+=5.5){
   const n=Math.min(end,z+5.5),a=at(center,z),b=at(center,n);
   k.beam('concrete',ballast,[center,a+.061,z],[center,b+.061,n],2.92,.23);
   for(const gauge of [-.7175,.7175]){
    const x=center+gauge;
    k.beam('iron',oxide,[x,a+.168,z],[x,b+.168,n],.107,.143);
    k.beam('rail',galvanized,[x,a+.257,z],[x,b+.257,n],.067,.041);
   }
  }
  for(let z=start+1.52;z<end-.43;z+=detail?.77:1.92){
   k.slab('concrete',cement,[center,at(center,z)+.162,z],[2.63,.114,.25]);
  }
  for(const [x,z,color] of cars){
   if(x===center)wagon(k,x,at(x,z)+.256,z,color,detail);
  }
 }
}

export function transferPortal(k,at,{x,z,span,top,paint,detail,truss=false}){
 const centre=at(x,z)+top;
 for(const dir of [-1,1])for(const along of [-1,1]){
  const u=x+dir*span*.5,v=z+along*3.18,f=footing(k,at,u,v,1.63,1.71,.37);
  k.slab('iron',agedSteel,[u,f+.079,v],[1.14,.16,1.30]);
  k.beam('enamel',paint,[u,f+.16,v],[x+dir*(span*.5-.67),centre,v],.51,.67);
  k.beam('iron',agedSteel,[u,f+.92,v],[u-dir*2.3,centre-.29,v],.22,.25);
  k.beam('iron',agedSteel,[u,f+2.62,v],[u-dir*.60,centre-1.1,z-along*3.18],.17,.196);
 }
 for(const side of [-1,1]){
  const q=z+side*3.18;
  k.beam('enamel',paint,[x-span*.62,centre,q],[x+span*.62,centre,q],.57,.79);
  k.beam('rail',galvanized,[x-span*.52,centre+.38,q],[x+span*.52,centre+.38,q],.085,.11);
  if(truss){
   const width=span*.98,base=x-width*.5;
   k.beam('enamel',paint,[base,centre+1.32,q],[base+width,centre+1.32,q],.22,.26);
   for(let j=0;j<6;j++){
    const a=base+j*width/6,b=a+width/6,high=centre+1.32;
    const start=j%2?high:centre+.17,end=j%2?centre+.17:high;
    k.beam('iron',agedSteel,[a,start,q],[b,end,q],.16,.15);
    if(detail)k.beam('iron',agedSteel,[a,centre+.18,q],[a,high,q],.12,.12);
   }
  }else if(detail){
   for(const off of [-.32,0,.32])
    k.slab('iron',agedSteel,[x+off*span,centre-.356,q],[.341,.16,.84]);
  }
 }
 k.slab('iron',agedSteel,[x+1.7,centre+.29,z],[2.85,1.08,6.57]);
 k.slab('glass',0x536d70,[x+3.11,centre+.63,z-1.74],[.083,.52,2.16]);
 for(const side of [-1,1]){
  k.round('iron',agedSteel,[x+1.7,centre-.3,z+side],[x+1.7,centre-3.09,z+side*.61],.047);
 }
 k.slab('iron',oxide,[x+1.7,centre-3.2,z],[1.63,.21,3.34]);
}

function gradedAccessTerrace({place,track,ground},{name,start,end,width,tone,sectionLength}){
 const originAt=(s,d)=>{
  const p=track.sample(s);
  return [p.x+d*Math.cos(p.yaw),p.z-d*Math.sin(p.yaw)];
 };
 for(let from=start;from<end-.01;from+=sectionLength){
  const to=Math.min(end,from+sectionLength),centre=(from+to)*.5;
  const origin=originAt(centre,15.8),yaw=track.sample(centre).yaw;
  place(name,origin,yaw,(k,detail,y)=>{
   const c=Math.cos(yaw),w=Math.sin(yaw),step=detail?3.18:3.98;
   const top=(s,d,lift)=>{
    const [x,z]=originAt(s,d),dx=x-origin[0],dz=z-origin[1];
    return [c*dx-w*dz,ground(x,z)-y+lift,w*dx+c*dz];
   };
   for(let s=from;s<to-.01;s+=step){
    const n=Math.min(to,s+step);
    const edge0=top(s,width-3.15,.39),edge1=top(n,width-3.15,.39);
    const toe0=top(s,width,.097),toe1=top(n,width,.097);
    const cap0=top(s,width-3.15,.62),cap1=top(n,width-3.15,.62);
    const foot0=top(s,width-3.15,-.14),foot1=top(n,width-3.15,-.14);
    const drain0=top(s,width-2.81,.122),drain1=top(n,width-2.81,.122);
    const shoulder=11.7,edge=width-3.15;
    for(let d=shoulder;d<edge-.02;d+=1.57){
     const b=Math.min(edge,d+1.57);
     const camber=x=>.29+.10*(x-shoulder)/(edge-shoulder);
     k.face('concrete',tone,[top(s,d,camber(d)),top(n,d,camber(d)),
      top(n,b,camber(b)),top(s,b,camber(b))]);
    }
    k.beam('concrete',0x8e8674,top(s,shoulder+.14,.38),top(n,shoulder+.14,.38),.24,.32);
    k.face('concrete',0x77766b,[edge0,edge1,drain1,drain0]);
    k.face('concrete',0x888578,[drain0,drain1,toe1,toe0]);
    k.face('concrete',0x8e8879,[cap0,cap1,foot1,foot0]);
    k.beam('concrete',cement,cap0,cap1,.24,.33);
   }
  },{near:118,range:326,shadows:false});
 }
}

function loadingGallery(k,at,{x,z,run,rise,detail}){
 const start=z-run*.5,end=z+run*.5;
 const base=at(x,start)+2.3,highest=at(x,end)+rise;
 const slope=(highest-base)/run,roofPitch=Math.atan2(highest-base,run);
 const middle=(base+highest)*.5;
 for(const v of [start+2.6,z-run*.18,z+run*.13,end-2.9]){
  const belt=base+(v-start)*slope;
  for(const a of [-1,1]){
   const dx=x+a*1.79,f=footing(k,at,dx,v,1.24,1.52,.39);
   k.beam('iron',agedSteel,[dx,f,v],[dx,belt-.17,v],.28,.387);
   k.beam('iron',agedSteel,[dx,f+1.31,v],[x-a*1.06,belt-.18,v],.097,.112);
  }
  k.beam('iron',oxide,[x-1.89,belt-.19,v],[x+1.89,belt-.19,v],.22,.37);
 }
 k.slab('sheet',0x7e887c,[x,middle+.49,z],[3.35,1.88,Math.hypot(run,highest-base)],[-roofPitch,0,0]);
 k.slab('sheet',0x91988c,[x,middle+1.56,z],[3.68,.21,Math.hypot(run,highest-base)+.27],[-roofPitch,0,0]);
 k.beam('iron',oxide,[x-1.95,base-.04,start],[x-1.95,highest-.04,end],.23,.32);
 k.beam('iron',galvanized,[x+1.95,base-.04,start],[x+1.95,highest-.04,end],.23,.32);
 if(detail)for(let v=start+2.3;v<end-1;v+=5.4){
  const y=base+(v-start)*slope;
  k.slab('iron',agedSteel,[x-1.69,y+.88,v],[.15,.78,.68]);
 }
 return {end,highest};
}

function aggregateCells(k,at,geometry,{x,z,stone,detail}){
 const base=footing(k,at,x,z,17.8,39.8,.31),back=x+8.25;
 for(const [i,w] of [-14.05,-3.25,8.1,17.61].entries()){
  const h=i===0||i===3?2.65:3.25;
  k.slab('concrete',i%2?0x8d8679:0x999083,[x,base+h*.43,z+w],[17.21,h,.47]);
  k.slab('concrete',cement,[x,base+h-.13,z+w],[17.40,.25,.65]);
 }
 k.slab('concrete',0x938775,[back,base+1.58,z+1.7],[.57,3.0,32.29]);
 for(const [i,[wx,wz,height]] of [[2.32,-8.44,4.07],[3.11,2.75,4.93],[2.76,13.23,3.47]].entries()){
  for(const [dx,dz,s] of detail?[[0,0,1],[-2.04,1.85,.82],[-2.14,-2.13,.74]]:[[0,0,1],[-1.93,.38,.82]]){
   k.add(geometry,'concrete',stone[i],[x+wx+dx,base-.04,z+wz+dz],[4.44*s,height*s,3.25*s],
     [0,i*.71+dx*.24,0],4);
  }
 }
}

function northTimberBasin(context){
 const {place,ground}=context;
 const western=[285.5,892],westernYaw=1.04;
 place('North turning basin / timber transfer approach',western,westernYaw,(k,detail,y)=>{
  const at=localGround(ground,western,westernYaw,y);
  shoreSlabs(k,at,{left:-8.25,right:9.05,start:-27,end:25});
  freightLead(k,at,[-3.4],-26.9,24.9,{cars:[[-3.4,-13,0],[-3.4,2.17,2]],detail});
  edgeLine(k,at,8.25,-25,24,0xada079);
  for(const [z,h] of [[-22.3,4],[-6.83,3],[9.8,5],[20.62,2]]){
   const f=footing(k,at,5.21,z,3.6,6.7,.17);
   for(const a of [-1,1])k.slab('concrete',cement,[5.21,f+.134,z+a*2.19],[3.23,.26,.41]);
   for(let i=0;i<h;i++){
    const z0=z+i*.061;
    k.slab('sheet',i%2?0x867c5f:0x9b8969,[5.21+i*.051,f+.38+i*.39,z0],[3.08,.34,6.11]);
    if(detail)for(const x of [4.42,6.24])
     k.slab('iron',agedSteel,[x,f+.383+i*.39,z0],[.074,.355,6.15]);
   }
  }
 },{near:125,range:390,shadows:false});
 const east=[319.7,910.9],eastYaw=.96;
 place('North turning basin / hardwood quay and lighter loading portal',east,eastYaw,(k,detail,y)=>{
  const at=localGround(ground,east,eastYaw,y);
  shoreSlabs(k,at,{left:-9.7,right:10.8,start:-20,end:27});
  freightLead(k,at,[-2.86],-19.9,25.66,{cars:[],detail});
  transferPortal(k,at,{x:0,z:4.6,span:17.2,top:10.38,paint:0x9f8252,detail});
  timberHoist(k,detail,at);
  for(const [z,c] of [[-12.51,1],[15.67,3]]){
   const f=footing(k,at,7.26,z,2.93,12.66,.18);
   shippingBox(k,7.26,f,z,freight[c],detail);
  }
  for(const x of [-6.21,-3.22]){
   const f=footing(k,at,x,24.9,1.05,1.08,.31);
   k.beam('enamel',0xa08d62,[x,f+.02,25.32],[x-.39,f+.65,24.55],.31,.26);
  }
  for(let z=-19.3;z<25.3;z+=5.25){
   const a=at(-9.19,z),b=at(-9.19,z+4.94);
   k.beam('concrete',cement,[-9.19,a+.22,z],[-9.19,b+.22,z+4.94],.46,.57);
   if(z%2<1){
    k.round('iron',agedSteel,[-8.78,a+.02,z],[-8.78,a+.83,z],.154);
    k.round('iron',galvanized,[-8.78,a+.76,z],[-8.78,a+.91,z],.245);
   }
  }
 },{near:140,range:420,shadows:false});

 const terrace=[391,858.8],angle=1.35;
 place('North customs reach / retaining terrace and dispatch machine room',terrace,angle,(k,detail,y)=>{
  const at=localGround(ground,terrace,angle,y);
  shoreSlabs(k,at,{left:-3.7,right:18.5,start:-25,end:29,light:true});
  const f=footing(k,at,7.4,10.1,12.3,26.6,.43);
  k.slab('concrete',0x8c7563,[7.4,f+4.07,10.1],[11.72,8.13,25.91]);
  k.slab('sheet',0x72766c,[7.4,f+8.28,10.1],[12.38,.32,26.51]);
  for(const z of [.61,6.97,13.31,19.67]){
   k.slab('concrete',0xa59782,[1.44,f+2.73,z],[.25,5.34,4.29]);
   k.slab('glass',0x546b66,[1.28,f+3.70,z],[.089,3.20,3.59]);
   k.slab('iron',agedSteel,[1.19,f+2.71,z],[.09,.13,3.63]);
   if(detail)k.slab('iron',oxide,[1.18,f+3.71,z],[.11,3.20,.067]);
  }
  k.slab('concrete',0x9a8a73,[10.2,f+9.8,18.7],[5.18,3.04,6.55]);
  k.slab('sheet',0x72766c,[10.2,f+11.42,18.7],[5.57,.22,7.10]);
  for(let z=-24.5;z<29;z+=4.4){
   const a=at(-3,z),b=at(-3,Math.min(z+4.37,29));
   k.beam('concrete',cement,[-3,a+.29,z],[-3,b+.29,Math.min(z+4.37,29)],.53,.78);
  }
  for(const [x,z,c] of [[-1,-16,1],[5,-15,0],[12,-11.7,2],[17.1,4.2,3]]){
   const p=footing(k,at,x,z,2.83,12.48,.14);
   shippingBox(k,x,p,z,freight[c],detail&&x>-1);
  }
 },{near:132,range:448,shadows:false});
 gradedAccessTerrace(context,{
  name:'North customs reach / cut embankment and drainage walk',
  start:1496,end:1556,width:24.8,tone:0x918b79,sectionLength:16
 });
}

function stockpileGeometry(T){
 const layers=[[0,1],[.13,.955],[.34,.76],[.59,.54],[.79,.33],[.95,.17],[1,.011]];
 const size=17,pos=[],uv=[],indices=[];
 for(const [j,[height,radius]] of layers.entries()){
  for(let i=0;i<size;i++){
   const angle=i*Math.PI*2/size,variation=1+.065*Math.sin(angle*3+.84*j)+.12*Math.sin(angle*2+.49);
   pos.push(radius*variation*Math.cos(angle),height+.042*radius*Math.sin(5*angle+j*.58),
     radius*variation*Math.sin(angle));
   uv.push(Math.cos(angle)*radius*.51+height*.4,Math.sin(angle)*radius*.46+height*.5);
   if(j>0){
    const a=(j-1)*size+i,b=(j-1)*size+(i+1)%size,c=j*size+i,d=j*size+(i+1)%size;
    indices.push(a,c,b,b,c,d);
   }
  }
 }
 const mesh=new T.BufferGeometry();
 mesh.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 mesh.setIndex(indices);
 mesh.computeVertexNormals();
 return mesh;
}

function southernMaterialsBelt(context){
 const {T,place,ground}=context;
 const depart=[147,-899.45],departYaw=-1.10;
 place('South outbound / rail departure yard and plate crane',depart,departYaw,(k,detail,y)=>{
  const at=localGround(ground,depart,departYaw,y);
  shoreSlabs(k,at,{left:-6,right:17.1,start:-39,end:34});
  freightLead(k,at,[.22,7.28],-39,33.95,{cars:[[.22,-23.1,0],[.22,-6.86,2],[.22,9.09,1]],detail});
  edgeLine(k,at,-4.70,-38.2,33.6,0xa49a73);
  transferPortal(k,at,{x:5.13,z:18.1,span:17.27,top:9.46,paint:0x8d7256,detail});
  for(const [z,c] of [[-23.8,2],[4.86,3],[27,1]]){
   const f=footing(k,at,13.5,z,2.84,12.73,.18);
   shippingBox(k,13.5,f,z,freight[c],detail&&z<0);
  }
 },{near:150,range:465,shadows:false});

 const geometry=stockpileGeometry(T);
 try{
  for(const [name,origin,yaw,z0,z1,colors] of [
   ['South aggregate dock / reclaimed slag storage and screening plant',[68,-852.4],-1.42,-40,41,
    [0x88735b,0x766f61,0x9e8769]],
   ['South bulk terminal / batching silos and sorted aggregate bays',[-37,-855],-1.64,-42,40,
    [0x9c8e75,0x79746a,0x978263]]
  ]){
   place(name,origin,yaw,(k,detail,y)=>{
    const at=localGround(ground,origin,yaw,y);
    shoreSlabs(k,at,{left:-10,right:23,start:z0,end:z1,light:true});
    edgeLine(k,at,-8.82,z0+.2,z1-.33,0xa09272);
    aggregateCells(k,at,geometry,{x:6.68,z:18.21,stone:colors,detail});
    const x=17.31,{end,highest}=loadingGallery(k,at,{x,z:-9.65,run:55.12,rise:11.2,detail});
    const f=footing(k,at,x,end,4.67,6.08,.36);
    k.slab('sheet',0x757f71,[x,highest+.57,end+.7],[5.08,4.06,6.80]);
    k.slab('concrete',cement,[x,f+2.46,end+1.08],[3.29,4.92,4.13]);
    k.slab('sheet',0x948470,[x,highest+2.67,end+.7],[5.65,.22,7.10]);
    for(const [j,r] of [2.85,3.54].entries()){
     const q=end-14.65-j*11.1,u=9.28-j*.56;
     const support=footing(k,at,u,q,2*r+.71,2*r+.71,.40),h=highest-2.32+j*1.80;
     k.round('concrete',0x918979,[u,support-.13,q],[u,support+.32,q],r+.29);
     k.round('vessel',j?0x8b9485:0xafa392,[u,support+.28,q],[u,h,q],r);
     k.round('iron',galvanized,[u,h-.21,q],[u,h+.14,q],r+.14);
     k.round('iron',agedSteel,[u+r*.65,h,q],[u+r*.65,h+1.14,q],.40);
     k.round('iron',oxide,[u-r*.65,h-1.7,q],[x-.37,h-1.7,q],.22);
     if(detail)for(let a=0;a<7;a++){
      const elev=support+.45+a*(h-support-.47)/7;
      k.round('iron',agedSteel,[u+r+.06,elev,q],[u+r+.06,elev+.11,q],.265);
     }
    }
   },{near:148,range:555,shadows:false});
  }
 }finally{geometry.dispose();}

 const seafront=[-228,-870],jog=-.94;
 place('South return harbour / customs siding and breakbulk staging apron',seafront,jog,(k,detail,y)=>{
  const at=localGround(ground,seafront,jog,y);
  shoreSlabs(k,at,{left:-10.3,right:14.4,start:-38,end:39,light:true});
  freightLead(k,at,[3.9],-37.72,38.2,{cars:[[3.9,-22.35,2],[3.9,-7.10,0],[3.9,8.06,1]],detail});
  edgeLine(k,at,12.88,-37.85,38.15,0xa59671);
  for(const [z,c] of [[-25,0],[-12.1,2],[2.85,1],[32.35,3]]){
   const f=footing(k,at,-7.47,z,3.20,12.67,.18);
   shippingBox(k,-7.47,f,z,freight[c],detail);
   if(c===0||c===2)shippingBox(k,-7.47,f+2.591,z,freight[c+1],false);
  }
  const h=footing(k,at,10.3,23.79,5.4,10.7,.33);
  k.slab('concrete',0x8e7a6b,[10.3,h+2.36,23.79],[5.21,4.72,10.48]);
  k.slab('sheet',0x777a6e,[10.3,h+4.83,23.61],[5.76,.332,11.0]);
  k.slab('glass',0x52696b,[7.67,h+3.36,23.79],[.126,1.06,5.91]);
 },{near:138,range:484,shadows:false});

 const inland=[-185,-778],serviceYaw=-.38;
 place('South return harbour / pump service and valve works',inland,serviceYaw,(k,detail,y)=>{
  const at=localGround(ground,inland,serviceYaw,y);
  shoreSlabs(k,at,{left:-8.53,right:16.1,start:-28,end:31});
  const f=footing(k,at,4.8,-4.4,18.8,36.1,.39);
  k.slab('concrete',0x8d6f5a,[5.73,f+3.79,-4.4],[16.68,7.58,35.71]);
  k.slab('sheet',0x757866,[5.73,f+7.76,-4.4],[17.60,.29,36.56]);
  k.slab('iron',agedSteel,[-2.31,f+4.83,-4.4],[3.46,.224,37.13],[0,0,.071]);
  for(const z of [-17.17,-6.98,3.34,13.51]){
   k.slab('concrete',0xa1917c,[-2.7,f+2.33,z],[.20,4.65,5.15]);
   k.slab('glass',0x5c6f64,[-2.81,f+3.25,z],[.117,1.73,4.55]);
   k.slab('sheet',0x777d71,[-2.84,f+1.21,z],[.11,2.40,4.19]);
   if(detail)for(const v of [-1.26,0,1.26])
    k.slab('iron',agedSteel,[-2.899,f+3.28,z+v],[.093,1.74,.086]);
  }
  const base=footing(k,at,12.4,17.6,4.24,4.23,.51);
  k.round('concrete',0x8a7362,[12.4,base,17.6],[12.4,base+14.3,17.6],1.19);
  k.round('iron',oxide,[12.4,base+14.31,17.6],[12.4,base+14.66,17.6],1.37);
  for(const x of [2.11,5.65,9.17]){
   const z=22.8,f=footing(k,at,x,z,2.52,5.34,.26);
   k.round('vessel',0x92968b,[x,f+1.31,z-1.67],[x,f+1.31,z+1.67],1.06);
   for(const q of [z-1.21,z+1.21])k.slab('iron',agedSteel,[x,f+.28,q],[1.91,.56,.32]);
  }
 },{near:140,range:469,shadows:false});
 gradedAccessTerrace(context,{
  name:'South bulk terminal / access bench and roadbed drain',
  start:4698,end:4794,width:22.6,tone:0x858173,sectionLength:24
 });
}

export function buildPortRailAndMaterialsDistricts(context){
 northTimberBasin(context);
 southernMaterialsBelt(context);
}
