// Metrically modelled 730 mm crane wheels and two equalized truck groups per rail.
export const gantryLegStations=Object.freeze([-8.15,8.15]);
export const gantryWheelOffsets=Object.freeze([-1.23,-.16,.91]);
const wheelRadius=.365;
const black=0x424440,pin=0x73756a,zinc=0x7f857a,grease=0x383b36;
const dull=0x67695f,amber=0xa78b51;
const railsafety=0xba9859;
const footPalette=[0x786651,0x6d6b5c,0x675d4d,0x646a60];

function wheel(k,x,z,close){
 const base=[[-.239,.338,grease],[-.193,.365,dull],[-.146,.365,pin],[-.093,.359,zinc],
  [.096,.365,0x848981],[.156,.365,0x838379],[.205,.350,0x595b55],[.237,.332,grease]];
 const rings=close?base:[base[0],base[1],base[5],base.at(-1)];
 const point=(u,r,a)=>[x+u,wheelRadius+r*Math.cos(a),z+r*Math.sin(a)];
 const n=close?16:8;
 for(let j=0;j<n;j++){
  const a=Math.PI+Math.PI*2*j/n,b=Math.PI+Math.PI*2*(j+1)/n;
  for(let i=0;i<rings.length-1;i++){
   const [u,r,c]=rings[i],[v,s]=rings[i+1];
   k.face('metal',c,[point(u,r,a),point(u,r,b),point(v,s,b),point(v,s,a)]);
  }
  for(const side of [-1,1]){
   const u=side*.237,r=side<0?.338:.332;
   const q=[point(u,r,a),point(u,r,b),point(u,.149,b),point(u,.149,a)];
   k.face('metal',side<0?0x535650:0x4a504a,side<0?q.reverse():q);
  }
 }
 for(const side of [-1,1])k.round('metal',grease,[x+side*.224,wheelRadius,z],[x+side*.324,wheelRadius,z],.151);
}

export function travelGear(k,{x,z,paint,close}){
 const outward=Math.sign(x);
 const wheelbed=gantryWheelOffsets.map(d=>d+z);
 const supportZ=z-.12;
 const one=(kind,color,a,b)=>k.round(kind,color,a,b,.028);
 for(const zw of wheelbed)wheel(k,x,zw,close);

 // The web plates span all three wheel centers. The truck saddle above
 // them has a separate pivot, so the load reaches the two girders evenly.
 const outline=[[-1.61,.416],[-1.49,.77],[-1.02,.95],[.69,.95],[1.34,.73],[1.42,.43],
  [1.17,.37],[.72,.46],[-.26,.46],[-.56,.35],[-1.43,.35]].map(([a,b])=>[z+a,b]);
 const webOffset=.349,webWidth=.147;
 for(const side of [-1,1]){
  const bx=x+side*webOffset;
  k.profile('paint',side===outward?paint:footPalette[3],outline,webWidth,{x:bx,bevel:.021});
  k.round('metal',0x4b534a,[bx-side*.08,.831,supportZ],[bx+side*.125,.831,supportZ],.151);
  k.round('metal',pin,[bx+side*.119,.831,supportZ],[bx+side*.163,.831,supportZ],.102);
  for(const zw of wheelbed){
   k.slab('paint',footPalette[(side+3)%4],[bx,.473,zw],[.169,.431,.394]);
   k.round('metal',0x4e564e,[bx,.373,zw],[bx+side*.171,.373,zw],.150);
   k.round('metal',pin,[bx+side*.17,.373,zw],[bx+side*.206,.373,zw],.092);
   if(close)for(const a of [-.74,1.15,3.23,4.91]){
    one('metal',0x887d65,
     [bx+side*.093,.373+.149*Math.cos(a),zw+.149*Math.sin(a)],
     [bx+side*.134,.373+.149*Math.cos(a),zw+.149*Math.sin(a)]);
   }
  }
 }

 k.slab('paint',paint,[x,1.108,supportZ],[1.11,.31,2.41]);
 k.slab('metal',dull,[x,1.291,supportZ],[1.20,.106,1.96]);
 k.slab('paint',paint,[x,1.44,z],[1.40,.226,1.49]);
 const plate=z+(z<0?-1.50:1.39);
 k.slab('paint',0x86734d,[x,.84,plate],[1.04,.417,.23]);
 k.slab('metal',black,[x,.853,plate+(z<0?-.115:.12)],[.695,.213,.116]);
 for(const f of [-1,1]){
  k.beam('paint',paint,[x+f*.605,1.303,z-.53],[x+f*.433,2.41,z-.33],.148,.131);
  k.beam('paint',paint,[x+f*.605,1.307,z+.56],[x+f*.44,2.41,z+.41],.144,.124);
 }

 // A drive cartridge on the outside connects to the rear axle. The inner
 // guard has more clearance beside the rail depression than the motor.
 const engineZ=z+(z<0?.91:-1.23),mx=x+outward*.683;
 k.slab('paint',0x67746a,[mx,.568,engineZ],[.61,.52,.605]);
 k.round('metal',0x646d65,[mx,.532,engineZ],[mx+outward*.46,.532,engineZ],.231);
 k.round('metal',dull,[mx+outward*.462,.532,engineZ],[mx+outward*.51,.532,engineZ],.179);
 const bed={x,halfWidth:webOffset+webWidth*.5,outline};
 if(!close)return bed;
 for(let i=0;i<5;i++){
  const u=outward*(.13+.058*i);
  k.round('metal',0x768074,[mx+u,.532,engineZ],[mx+u+outward*.021,.532,engineZ],.242);
 }
 const anchor=x-outward*.66;
 k.beam('metal',dull,[anchor,.395,z-.61],[anchor,.395,z+.61],.101,.19);
 k.slab('metal',black,[anchor,.261,z-.107],[.254,.318,.41]);
 k.round('metal',0x858175,[anchor,.408,z-.25],[anchor,.671,z-.25],.095);
 k.beam('metal',pin,[x+outward*.59,.620,engineZ+.151],[x+outward*.597,1.252,z+.139],.045);
 k.beam('metal',pin,[x+outward*.597,1.252,z+.139],[x+outward*.694,1.673,z+.037],.042);
 return bed;
}

export function hangingCable(k,from,to,sag,r,color=black,segments=10){
 let previous=from;
 for(let i=1;i<=segments;i++){
  const u=i/segments;
  const p=from.map((a,j)=>a+(to[j]-a)*u-(j===1?4*sag*u*(1-u):0));
  k.round('metal',color,previous,p,r);previous=p;
 }
}

export function travelAccess(k,{x,z,steel,low=false}){
 const sx=x+1.46,z0=z+1.63,cz=z0+.14;
 const platform=5.16;
 const point=(y,u,d=0)=>[sx+d,y,z0+u];
 k.slab('paint',steel,[sx+.19,platform-.11,cz],[1.36,.174,2.15]);
 k.slab('paint',amber,[sx+.84,platform-.045,cz],[.105,.168,2.19]);
 k.beam('paint',steel,point(platform,0,.79),point(platform-1.27,0,-.68),.151,.153);
 for(const u of [-.48,.49]){
  k.round('metal',railsafety,point(.41,u),point(platform+1.01,u),.049);
  for(const h of [.62,2.82,platform-.10])k.beam('metal',dull,point(h,u),point(h,u,-1.35),.077,.102);
 }
 for(let y=.55;y<platform-.09;y+=low?.36:.286){
  k.round('metal',y>platform-1.8?amber:zinc,point(y,-.46),point(y,.46),.033);
 }
 for(const h of [platform+.52,platform+1.02]){
  k.round('metal',railsafety,[sx+.816,h,cz-.92],[sx+.816,h,cz+1.04],.046);
  k.round('metal',railsafety,[sx-.44,h,cz+1.04],[sx+.816,h,cz+1.04],.043);
 }
 for(const u of [-.92,.17,1.04])k.round('metal',amber,[sx+.816,platform,cz+u],[sx+.816,platform+1.035,cz+u],.042);
}

export function fitRailClamp(k,x,z,paint,close){
 const q=z-1.71;
 k.slab('paint',paint,[x,.98,q],[.66,.53,.59]);
 k.slab('paint',amber,[x,.672,q],[.55,.18,.56]);
 k.round('metal',dull,[x,.53,q],[x,1.22,q],.118);
 k.round('metal',zinc,[x,.45,q],[x,.665,q],.058);
 for(const side of [-1,1]){
  const U=x+side*.23;
  k.beam('metal',dull,[U,.884,q],[x+side*.154,.211,q],.110,.127);
  k.slab('metal',black,[x+side*.127,.13,q],[.101,.215,.351]);
  if(close){
   k.round('metal',pin,[U-side*.086,.344,q],[U+side*.105,.344,q],.096);
   k.slab('paint',railsafety,[U,.837,q-.276],[.109,.182,.053]);
  }
 }
 if(close)hangingCable(k,[x+.022,1.235,q],[x+.46,1.507,z-.61],.159,.029,grease,6);
}

export function travelReel(k,x,z,paint,near){
 const rx=x+1.54,rz=z+.78,ry=2.51;
 for(const a of [-.54,.54]){
  k.beam('paint',paint,[rx+a,1.45,rz-.49],[rx+a,ry,rz],.156,.122);
  k.beam('paint',paint,[rx+a,1.45,rz+.46],[rx+a,ry,rz],.146,.139);
  k.round('metal',0x5c625a,[rx+a-.044,ry,rz],[rx+a+.044,ry,rz],.781);
  k.round('metal',pin,[rx+a-.068,ry,rz],[rx+a+.069,ry,rz],.144);
 }
 k.round('metal',grease,[rx-.51,ry,rz],[rx+.51,ry,rz],.632);
 if(near)for(let i=0;i<7;i++){
  const u=rx-.47+i*.156;
  k.round('metal',0x51534c,[u,ry,rz],[u+.081,ry,rz],.645+.006*(i%2));
 }
 k.slab('paint',0x70766b,[rx-.92,1.43,rz],[.46,1.22,.682]);
 hangingCable(k,[rx+.22,ry-.31,rz-.58],[x+.52,.15,z-1.83],.22,.050,black,near?7:4);
 hangingCable(k,[x+.52,.15,z-1.83],[x+.93,.075,z-3.5],.027,.053,black,near?5:3);
}
