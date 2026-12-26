// Local dimensions in metres. The plate shop's upper hauling floor bears on
// the five existing pile bents. The fitting shop has a separate extraction
// lantern carried by roof trusses. Neither closes the route through the doors.
const iron=0x455253,pipe=0x8d9183,oxide=0x9f5836,zinc=0x727e78;
const clay=0x755544,sand=0xc1b697,glass=0x405557;

function craneLights(k,{a,b,bottom,height,across,detail}){
 const row=(u,y,d)=>across(u,y,d);
 const bar=(u,y,du,dy,tone,thick,reach=0,kind='iron')=>{
  const from=row(u,y,reach),to=row(u+du,y+dy,reach);
  k.beam(kind,tone,from,to,thick,thick);
 };
 const count=Math.ceil((b-a)/4.4);
 for(let i=0;i<count;i++){
  const start=a+(b-a)*i/count,end=a+(b-a)*(i+1)/count;
  const head=bottom+height;
  const face=[row(start,bottom,-.18),row(end,bottom,-.18),row(end,head,-.18),row(start,head,-.18)];
  k.face('glass',i%4===2?0x617571:glass,face);
  k.face('glass',glass,face.slice().reverse());
  for(const u of [start,end])bar(u,bottom,0,height,iron,.19);
  if(detail)for(let m=1;m<=3;m++)bar(start+(end-start)*m/4,bottom,0,height,pipe,.071,-.065);
  bar(start,bottom+height*.61,end-start,0,iron,.114,-.05);
 }
 for(const h of [bottom,bottom+height])bar(a,h,b-a,0,iron,.26,.06);
}

function leaningRoof(k,{left,top,right,start,end,base,rise,sheet}){
 const r=base+rise,run=end-start,z=(start+end)*.5;
 for(const x of [left,right]){
  const angle=Math.atan(rise/(top-x));
  k.slab('sheet',sheet,[(x+top)*.5,base+rise*.5,z],[Math.hypot(x-top,rise)+.42,.28,run+.47],[0,0,angle]);
  k.beam('iron',iron,[x,base,start-.32],[x,base,end+.32],.31,.42);
 }
 for(const q of [start,end]){
  const tri=[[left,base,q],[right,base,q],[top,r,q]];
  k.face('sheet',sheet,q===start?tri.reverse():tri);
  for(const x of [left,right])
   k.beam('iron',sand,[top,r+.046,q],[x,base+.046,q],.27,.51);
 }
 k.beam('iron',zinc,[top,r+.096,start-.27],[top,r+.096,end+.27],.38,.31);
}

function flue(k,x,y,z,diameter,height,detail){
 const r=diameter*.5,at=h=>[x,y+h,z];
 k.round('iron',iron,at(0),at(height),r);
 for(const h of detail?[.15,1.38,height*.61,height-.85,height-.39]:[.15,height-.85])
  k.round('enamel',h<height-1.2?pipe:clay,at(h),at(h+.22),r+.08);
 k.round('iron',pipe,at(height),at(height+.14),r+.14);
 k.round('rubber',0x282b26,at(height+.14),at(height+.15),r-.09);
}

export function haulerHouse(k,top,detail){
 const spring=top+11.44,upper=spring+4.62;
 const stations=[-24.21,-12.67,.87,13.31,25.53];
 // Crane bay. Through-glazed upper workshop with an offset lantern over
 // the winding drums. Both end walls stop above the actual travelling beam.
 for(const z of stations){
  for(const x of [-9.82,7.75]){
   k.slab('iron',iron,[x,spring+2.25,z],[.45,4.64,.58]);
   k.beam('iron',oxide,[x,spring+2.36,z],[x-Math.sign(x)*2.74,upper-.13,z],.23,.29);
  }
  k.beam('iron',iron,[-9.87,upper,z],[7.86,upper,z],.34,.56);
  k.beam('iron',oxide,[-9.73,spring+.50,z],[-5.97,spring+3.94,z],.21,.24);
 }
 for(const x of [-9.79,7.74]){
  const d=Math.sign(x);
  for(let i=0;i<stations.length-1;i++){
   const a=stations[i],b=stations[i+1];
   const y=spring+1.23,z=(a+b)*.5,L=b-a;
   k.slab('sheet',i===0||i===2?clay:0x84624f,[x,y,z],[.26,2.50,L]);
   craneLights(k,{a,b,bottom:spring+2.46,height:1.91,detail,across:(u,h,q)=>[x+d*q,h,u]});
   k.beam('iron',iron,[x+d*.2,spring+.13,a],[x+d*.2,spring+.13,b],.29,.47);
   k.beam('iron',oxide,[x+d*.19,spring+.23,a],[x+d*.19,spring+2.38,b],.14,.18);
   if(detail)for(let j=a+.73;j<b;j+=.81)
    k.slab('iron',oxide,[x+d*.16,spring+1.26,j],[.086,2.31,.091]);
  }
 }
 for(const [z,side] of [[-24.23,-1],[25.54,1]]){
  const y=spring+1.16;
  k.slab('sheet',clay,[-1.03,y,z],[17.93,2.46,.31]);
  craneLights(k,{a:-9.75,b:7.65,bottom:spring+2.43,height:1.98,detail,across:(u,h,q)=>[u,h,z+side*q]});
  k.slab('iron',iron,[-1.05,spring+.57,z+side*.84],[18.39,.26,1.86]);
  for(let i=0;i<=8;i++){
   const x=-9.72+2.18*i;
   k.beam('iron',pipe,[x,spring+.61,z+side*1.65],[x,spring+1.74,z+side*1.65],.073);
   k.beam('iron',iron,[x,spring+.49,z+side*1.56],[x,spring-.43,z+side*.11],.139,.18);
  }
  for(const h of [.99,1.73])k.beam('iron',pipe,[-9.81,spring+h,z+side*1.65],[7.87,spring+h,z+side*1.65],.081);
 }
 leaningRoof(k,{left:-10.43,top:-4.2,right:8.33,start:-24.56,end:25.77,base:upper,rise:2.72,sheet:0x586967});
 const x=-4.29;
 for(const [a,b,height] of [[-22.81,-6.52,3.66],[-3.09,22.21,1.87]]){
  const z=(a+b)*.5,H=upper+2.82;
  k.slab('sheet',zinc,[x,H-.65,z],[5.35,1.93,b-a]);
  for(const d of [-1,1]){
   craneLights(k,{a,b,bottom:H+.28,height:height-.28,detail,across:(u,h,q)=>[x+d*(2.65+q),h,u]});
   const end=d===1?b:a;
   k.slab('sheet',zinc,[x,H+height*.5,end],[5.31,height,.26]);
   if(detail)for(let i=.41;i<height;i+=.31)
    k.slab('iron',iron,[x,H+i,end+d*.16],[4.38,.14,.34]);
  }
  leaningRoof(k,{left:x-3.03,top:x,right:x+3.03,start:a-.19,end:b+.19,base:H+height,rise:.98,sheet:zinc});
 }
 for(const z of [-18.87,-15.71])flue(k,x,upper+7.27,z,1.06,z< -18?4.77:3.69,detail);
}

export function hullShopExtraction(k,{x,z,a,b,u,v,eave,top,detail}){
 const H=top+3.54,right=x+6.54,left=x-8.21,front=v+.17,back=u+1.11;
 k.slab('sheet',iron,[(left+right)*.5,top-.44,(front+back)*.5],[right-left,1.76,front-back]);
 for(const s of [-1,1]){
  const face=s===1?right:left;
  craneLights(k,{a:back,b:front,bottom:top+.43,height:2.83,detail,across:(q,h,n)=>[face+n*s,h,q]});
  for(const h of [top+.37,H-.16])k.slab('iron',oxide,[face,h,z],[.43,.39,v-u+.91]);
  const end=s===1?front:back;
  k.slab('sheet',0x8b6248,[(left+right)*.5,top+1.73,end],[right-left,3.50,.27]);
  for(let i=0;i<3;i++){
   const cx=left+2.57+i*4.77;
   k.slab('rubber',0x333a37,[cx,top+1.95,end+s*.18],[3.93,2.42,.21]);
   for(let m=0;m<(detail?7:4);m++)
    k.slab('iron',pipe,[cx,top+.98+m*(detail?.33:.66),end+s*.39],[3.98,.157,.42],[.24*s,0,0]);
  }
 }
 leaningRoof(k,{left:left-.47,top:x-1.61,right:right+.47,start:back-.21,end:front+.28,base:H,rise:1.63,sheet:0x536869});
 // Wind bracing transfers the extended clerestory load into the outside
 // portal posts. Lift-out end is left open below the hoist guide rail.
 for(const sx of [a,b]){
  const s=sx<x?-1:1;
  const wall=s===1?right:left;
  k.slab('iron',iron,[sx,eave-1.36,v+.66],[.72,3.69,1.23]);
  k.beam('iron',oxide,[sx,eave-.09,v+.67],[wall,H-.32,v+.67],.47,.42);
  for(let j=0;j<=6;j++){
   const dx=sx+(wall-sx)*j/6;
   const h=eave+.08+(H-eave-.41)*j/6;
   k.beam('iron',iron,[dx,eave-.23,v+.63],[dx,h+.13,v+.63],.17,.21);
   if(j<6)k.beam('iron',pipe,[dx,h,v+.58],[dx+(wall-sx)/6,eave-.28,v+.58],.103);
  }
 }
 for(const [sx,rz,diam,h] of [[x-3.9,z+9.33,1.91,8.37],[x-3.9,z+4.7,1.91,7.37],[x+2.1,z-9.53,1.26,4.88]])
  flue(k,sx,H+.51,rz,diam,h,detail);
}
