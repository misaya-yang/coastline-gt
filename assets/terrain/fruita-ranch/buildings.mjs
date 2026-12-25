import {assembly} from '../port-industrial/geometry.mjs';

const silvered=[0x846c52,0x91765d,0x927b65,0x7c6856,0xa6876c,0x96816c,0x81715f];
const edge=[0x857057,0x9b846c,0x73634e,0xb89471];
const iron=[0x847e75,0x817b72,0x898074,0x8e8175,0x827e77,0x887e74,0x807a72];
const fill=[0xa27e5e,0xc49b74,0xb78965,0xa78060,0x922f1d,0xb1886c,0xc0a089];
const plank=(i)=>silvered[(i*5+Math.floor(i/6))%silvered.length];
const sample=(p,i)=>p[((i%p.length)+p.length)%p.length];

export function barnShell(T,mats,site,low){
 const b=assembly(T,mats,{segments:low?6:10}), w=3.82,l=5.07, eave=3.05, ridge=5.17;
 const deck=.20, leanX=6.93, leanA=-3.40, leanB=5.00, leanHigh=2.98, leanLow=2.14;
 const level=site.sill;
 const base=(x,z)=>site.localGround(x,z)-level;
 const cubic=(kind,color,x,y,z,sx,sy,sz,rot)=>b.slab(kind,color,[x,y,z],[sx,sy,sz],rot);
 const wood=(c,a,d,w,s=w)=>b.beam('timber',c,a,d,w,s);
 function board(kind,c,p,w,h,depth,alongX){
  const [x,y,z]=p;
  if(h>.025)cubic(kind,c,x,y+h*.5,z,alongX?w:depth,h,alongX?depth:w);
 }
 function roof(a,outer,endA,endB,top,bottom){
  const dx=outer-a, dy=bottom-top, span=Math.hypot(dx,dy),slope=Math.atan(dy/dx);
  const count=Math.round((endB-endA)/(low?.80:.56)), step=(endB-endA)/count;
  for(let i=0;i<count;i++){
   const z=endA+(i+.5)*step;
   cubic('roof',sample(iron,i+Math.round(a*11)),(a+outer)*.5,(top+bottom)*.5,z,span,.043,step+.006,[0,0,slope]);
   if(!low||i%2===0)cubic('roof',sample(iron,i-1),(a+outer)*.5,(top+bottom)*.5+.034,z+step*.5,span,.024,.044,[0,0,slope]);
  }
  wood(edge[1],[outer,bottom-.082,endA],[outer,bottom-.082,endB],.11,.19);
  for(const z of [endA+.032,endB-.032])wood(edge[1],[a,top-.076,z],[outer,bottom-.076,z],.12,.15);
 }
 function stones(a,d){
  const length=Math.hypot(a[0]-d[0],a[1]-d[1]);
  const n=Math.ceil(length/(low?1.65:.88));
  for(let i=0;i<n;i++){
   const lerp=(q,r,f)=>q+(r-q)*f;
   const x=lerp(a[0],d[0],i/n),z=lerp(a[1],d[1],i/n);
   const ex=lerp(a[0],d[0],(i+1)/n),ez=lerp(a[1],d[1],(i+1)/n);
   const y0=base(x,z)-.17,y1=base(ex,ez)-.17;
   b.face('stone',sample(fill,i===4?5:i),[[x,y0,z],[ex,y1,ez],[ex,deck,ez],[x,deck,z]]);
   if(!low){
    const off=i%3===0?.14:.08;
    // Masonry courses project from the parged foundation face.
    cubic('stone',sample(fill,(i+2)%4),(x+ex)*.5,deck-.195,(z+ez)*.5,
      Math.abs(ex-x)+off,.20,Math.abs(ez-z)+off);
   }
  }
 }
 stones([-w,-l],[w,-l]); stones([w,-l],[w,l]); stones([w,l],[-w,l]); stones([-w,l],[-w,-l]);
 cubic('timber',edge[2],0,deck-.024,0,2*w+.13,.17,2*l+.13);
 cubic('dark',0x393020,0,deck+.022,0,2*w-.27,.023,2*l-.27);
 const n=low?29:37;
 for(let i=0;i<n;i++){
  const p=-w+(i+.5)*2*w/n, widths=2*w/n-(i%4)*.0035-.011;
  const roofY=eave+(ridge-eave)*(1-Math.abs(p)/w)-.035;
  const j=(i%6)*.012;
  const inDoor=Math.abs(p)<1.29;
  const inHay=Math.abs(p-.45)<.48;
  if(!inDoor)board('timber',plank(i),[p,deck,-l+(i%4)*.006],widths,eave-deck,.102,true);
  else if(roofY>2.69)board('timber',plank(i),[p,2.64,-l],widths,eave-2.64,.10,true);
  if(!inHay)board('timber',plank(i+7),[p,eave+j,-l],widths,roofY-eave-j,.087,true);
  else{
   board('timber',plank(i+11),[p,eave+j,-l],widths,3.48-eave-j,.087,true);
   board('timber',plank(i+3),[p,4.25,-l],widths,roofY-4.25,.087,true);
  }
  board('timber',plank(i+4),[p,deck,l],widths,roofY-deck,.101,true);
 }
 for(const x of [-w,w]){
  const count=low?31:43;
  for(let i=0;i<count;i++){
   const z=-l+(i+.5)*2*l/count, dz=2*l/count-.012;
   if(x<0||!((z>.0&&z<1.84)||(z<-2.57&&z>-3.82))){
    board('timber',plank(i+(x<0?5:1)),[x,deck,z],dz,eave-deck+(i%3)*.012,.098,false);
   }else{
    const sill=z>0?2.43:1.51;
    if(z<0)board('timber',plank(i),[x,deck,z],dz,sill-deck,.092,false);
    board('timber',plank(i+2),[x,z>0?sill:2.42,z],dz,eave-(z>0?sill:2.42),.10,false);
   }
  }
  for(const z of [-l,l])wood(edge[0],[x,deck-.03,z],[x,eave+.05,z],.147);
 }
 // The two leaves hang from one track and leave a real lit aperture into the barn.
 for(const [x,sw] of [[-1.57,1.04],[2.14,1.29]]){
  const z=-l-.21;
  for(let i=0;i<6;i++)board('timber',plank(i+x*2+6|0),[x-sw/2+(i+.5)*sw/6,deck+.02,z],sw/6-.012,2.36,.105,true);
  for(const y of [.46,1.45,2.46])wood(edge[1],[x-sw*.5,y,z-.072],[x+sw*.5,y,z-.072],.12,.075);
  wood(edge[1],[x-sw*.48,.52,z-.079],[x+sw*.48,2.40,z-.079],.12,.11);
  cubic('iron',0x51493c,x+sw*.32,1.26,z-.14,.16,.055,.070);
 }
 cubic('iron',0x51463c,.063,2.69,-l-.247,6.04,.072,.098);
 for(const x of [-1.28,1.28])wood(edge[2],[x,deck,-l-.05],[x,2.65,-l-.06],.177);
 wood(edge[1],[-1.4,2.65,-l-.04],[1.4,2.65,-l-.04],.17);
 cubic('dark',0x302822,.43,3.871,-l+.17,.98,.781,.12);
 for(const x of [-.02,.92])wood(edge[2],[x,3.45,-l-.036],[x,4.265,-l-.038],.089);
 for(const y of [3.47,4.255])wood(edge[1],[-.027,y,-l-.061],[.93,y,-l-.061],.10);
 for(let i=0;i<5;i++)wood(plank(i),[.009,3.57+i*.132,-l-.08],[.912,3.57+i*.132,-l-.08],.063);
 cubic('dark',0x2d3025,w-.04,1.957,-3.18,.071,.898,1.20);
 for(const z of [-3.82,-2.55])wood(edge[1],[w+.08,1.44,z],[w+.08,2.47,z],.122);
 for(const y of [1.47,2.42])wood(edge[0],[w+.08,y,-3.87],[w+.08,y,-2.5],.122);
 for(const z of [-3.50,-2.87])wood(edge[3],[w+.085,1.52,z],[w+.085,2.368,z],.052);
 wood(edge[3],[w+.09,1.96,-3.76],[w+.09,1.96,-2.57],.054);
 for(const z of [-l+.02,-2.49,0,2.49,l-.02]){
  const h=[0,ridge-.09,z];
  wood(edge[2],h,[-w,eave,.001+z],.15);wood(edge[2],h,[w,eave,.001+z],.15);
  wood(edge[2],[-w,eave,z],[w,eave,z],.145);
  wood(edge[2],[0,eave,z],h,.123);
  if(!low){
   wood(edge[2],[-1.89,eave,z],h,.113);wood(edge[2],[1.89,eave,z],h,.113);
   wood(edge[0],[-w-.34,eave-.085,z],[-w+.30,eave+.13,z],.062);
   wood(edge[0],[w+.34,eave-.085,z],[w-.30,eave+.13,z],.062);
  }
 }
 roof(0,-w-.41,-l-.47,l+.42,ridge+.04,eave-.09);
 roof(0,w+.41,-l-.47,l+.42,ridge+.04,eave-.09);
 cubic('roof',0x897c71,0,ridge+.075,0,.22,.077,2*l+.93);
 // Lower shed roof runs across the ribbed main wall. Posts and diagonal
 // struts are open and the loading dock connects to the smaller side door.
 roof(w+.009,leanX+.29,leanA-.23,leanB+.22,leanHigh,leanLow);
 for(const z of [leanA+.06,-.48,2.36,leanB-.04]){
  const bottom=base(leanX,z);
  cubic('stone',0xb58f6c,leanX,bottom+.045,z,.40,.42,.41);
  wood(edge[1],[leanX,bottom+.07,z],[leanX,leanLow-.04,z],.22);
  wood(edge[0],[leanX,leanLow-.68,z],[leanX-.71,leanLow+.10,z],.126);
  wood(edge[0],[leanX,leanLow-.70,z],[leanX,leanLow-.115,z+(z>2?-.63:.65)],.123);
  wood(edge[2],[w-.008,leanHigh-.136,z],[leanX+.23,leanLow-.122,z],.12);
 }
 wood(edge[0],[leanX,leanLow-.154,leanA],[leanX,leanLow-.154,leanB],.205,.16);
 cubic('timber',edge[0],5.19,deck-.058,1.44,2.88,.25,5.73);
 for(let i=0;i<16;i++){
  const zz=-1.34+.36*i;
  cubic('timber',plank(i),5.21,deck+.049,zz,2.93,.076,.349);
 }
 for(const x of [4.06,6.45])for(const z of [-1.32,4.1])wood(edge[2],[x,base(x,z)-.07,z],[x,deck-.13,z],.18);
 // Side loading ramp runs down to the uneven turning pad.
 const rampHigh=deck+.07,rampLow=base(8.27,1.53)+.052;
 const dx=8.32-6.68,dy=rampLow-rampHigh,wRamp=Math.hypot(dx,dy);
 cubic('timber',edge[1],7.5,(rampHigh+rampLow)*.5,1.53,wRamp,.083,1.75,[0,0,Math.atan2(dy,dx)]);
 for(let i=0;i<7;i++){
  const t=(i+.5)/7;
  cubic('timber',sample(edge,i),6.68+dx*t,rampHigh+dy*t+.053,1.53,.097,.052,1.69);
 }
 for(const [x,z,count,rot] of [[4.95,3.28,2,.045],[5.8,3.75,1,-.11],[6.27,3.12,1,.17],[4.49,-.87,1,0],[5.04,-.82,1,.09]]){
  for(let i=0;i<count;i++){
   const y=deck+.106+i*.43;
   cubic('dark',0x423326,x,y+.18,z,.72,.33,.50,[0,rot,0]);
   for(let j=0;j<3;j++)cubic('timber',plank(j+i+count),x,y+.068+j*.109,z-.25,.786,.086,.034,[0,rot,0]);
   for(const ax of [-.42,.42])for(const az of [-.27,.27])cubic('timber',edge[0],x+ax,y+.179,z+az,.064,.365,.062);
  }
 }
 return b.finish('Fruita / frame barn with open loading porch');
}

export function smokehouse(T,mats,site,low){
 const b=assembly(T,mats,{segments:7});
 const x0=8.4,z0=12.2,a=1.67,bw=1.92;
 const at=(x,y,z)=>[x0+x,y,z0+z];
 const floor=Math.max(...[-a,a].flatMap(x=>[-bw,bw].map(z=>site.localGround(x+x0,z+z0))))-site.sill+.10;
 const e=floor+2.31,r=floor+3.40;
 const stone=(x0a,x1,z0a,z1)=>[
  at(x0a,site.localGround(x0a+x0,z0a+z0)-site.sill-.15,z0a),
  at(x1,site.localGround(x1+x0,z1+z0)-site.sill-.15,z1),at(x1,floor+.16,z1),at(x0a,floor+.16,z0a)];
 const fillWall=(points,c=0xbeb19a)=>b.face('plaster',c,points.map(([x,y,z])=>at(x,y,z)));
 for(const [x,u,z,v] of [[-a,a,-bw,-bw],[a,a,-bw,bw],[a,-a,bw,bw],[-a,-a,bw,-bw]])b.face('stone',0xb49473,stone(x,u,z,v));
 fillWall([[-a,floor,-bw],[-.43,floor,-bw],[-.43,e,-bw],[-a,e,-bw]]);
 fillWall([[.47,floor,-bw],[a,floor,-bw],[a,e,-bw],[.47,e,-bw]],0xc7b397);
 fillWall([[-.43,floor+1.75,-bw],[.47,floor+1.75,-bw],[.47,e,-bw],[-.43,e,-bw]]);
 fillWall([[-a,e,-bw],[a,e,-bw],[0,r,-bw]]);
 fillWall([[-a,floor,bw],[a,floor,bw],[a,e,bw],[0,r,bw],[-a,e,bw]]);
 fillWall([[-a,floor,-bw],[-a,floor,bw],[-a,e,bw],[-a,e,-bw]],0xb4a48d);
 for(const [lo,hi,z,bz] of [[floor,e,-bw,.05],[floor,e,.73,bw],[floor,floor+1.27,.05,.73],[floor+1.87,e,.05,.73]]){
  fillWall([[a,lo,z],[a,hi,z],[a,hi,bz],[a,lo,bz]],0xcbb799);
 }
 b.slab('dark',0x3a2d27,at(a-.103,floor+1.57,.40),[.12,.615,.70]);
 for(const z of [.09,.70])b.beam('timber',edge[2],at(a+.006,floor+1.27,z),at(a+.006,floor+1.87,z),.092);
 b.beam('timber',edge[0],at(a+.106,floor+1.23,-.03),at(a+.106,floor+1.23,.81),.073,.112);
 for(const z of [-.41,.43])b.beam('timber',edge[2],at(z,floor,-bw-.056),at(z,floor+1.78,-bw-.056),.10);
 b.beam('timber',edge[2],at(-.48,floor+1.76,-bw-.056),at(.50,floor+1.76,-bw-.056),.102);
 b.slab('dark',0x2d2821,at(.02,floor+.854,-bw+.24),[.87,1.73,.048]);
 for(const sign of [-1,1]){
  const run=a+.21,height=r-e+.09,slope=Math.atan(-height/(run*sign));
  for(let j=0;j<(low?5:8);j++){
   const n=low?5:8,step=4.38/n;
   b.slab('roof',sample(iron,j+2),at(sign*run/2,r-height/2,-2.19+(j+.5)*step),
    [Math.hypot(run,height),.052,step-.008],[0,0,slope]);
  }
  for(const z of [-2.19,2.19])b.beam('timber',edge[2],at(0,r-.081,z),at(sign*run,r-height-.081,z),.088,.104);
 }
 b.slab('stone',0xac8f78,at(-.75,r+.09,.94),[.41,1.02,.43]);
 for(const d of [-.26,.02,.31])b.slab('stone',0xad9582,at(-.75,r+d,.94),[.428,.035,.454]);
 b.slab('stone',0xb69d8a,at(-.75,r+.64,.94),[.49,.151,.50]);
 b.slab('dark',0x45382b,at(-.75,r+.728,.94),[.28,.016,.29]);
 const step=site.localGround(x0,z0-bw-.4)-site.sill+.09;
 b.slab('stone',0xae9376,at(.026,(floor+.01+step)*.5,-bw-.37),[1.28,floor+.12-step,.58]);
 return b.finish('Fruita / plastered fruit store and chimney');
}
