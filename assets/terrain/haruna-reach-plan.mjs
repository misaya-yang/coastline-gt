// Original interpretation of Haruna's forest park access, on the fictional track.
export const harunaReachSites=[
 {id:'gate',station:2270,side:1,offset:24,halfRun:43,halfWidth:13,grade:18.65,pitch:-.025,crossfall:.035},
 {id:'shelter',station:2370,side:1,offset:21.1,halfRun:14,halfWidth:7.2,grade:17.1,pitch:-.023,crossfall:.050},
 {id:'trail',station:2629,side:-1,offset:23.5,halfRun:33,halfWidth:11.7,grade:18.1,pitch:.020,crossfall:.026},
];
// Plan control points measured against the existing Akina alignment. The
// analytical terrain can evaluate this small plan independently of Three.
const frames=[[-50.31,-213.26,1.916],[43.50,-246.99,2.022],[287.31,-242.93,1.080]];
const ease=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
for(const [i,site] of harunaReachSites.entries()){
 const [x,z,yaw]=frames[i];
 Object.assign(site,{x,z,yaw,c:Math.cos(yaw),s:Math.sin(yaw)});
}
export function reachPoint(site,u,v){
 return [site.x+site.c*site.side*u+site.s*v,site.z-site.s*site.side*u+site.c*v];
}
export function reachLocal(site,x,z){
 const a=x-site.x,b=z-site.z;
 return [(a*site.c-b*site.s)*site.side,a*site.s+b*site.c];
}
export function reachGround(x,z,off,original){
 // Include the *rotated* far edge and its berm at the trailhead.
 if(off<.96||z>-174||z<-300||x<-111||x>338)return original;
 let elevation=original;
 for(const site of harunaReachSites){
  const [u,v]=reachLocal(site,x,z);
  const d=Math.max(Math.abs(u)-site.halfWidth,Math.abs(v)-site.halfRun);
  const pad=(1-ease((d+1)/5.9))*ease((off-2.5)/2.1);
  const surface=site.grade+v*site.pitch+u*site.crossfall;
  elevation+=(surface-elevation)*pad;
  if(site.id==='gate'&&u<-9.5){
   // Only the existing 2258–2287 m rail opening admits this access.
   const drive=1-ease((Math.abs(v-1.8-.10*(u+12))-4.3)/3.6);
   const neck=drive*ease((u+17.9)/3.6)*(1-ease((u+11.2)/1.7))*ease((off-.96)/1.1);
   const ramp=18.43+.028*(u+13)-.025*v;
   elevation+=(ramp-elevation)*neck;
  }
 }
 return elevation;
}
export function clearHarunaReach(station,lateral,radius=0){
 return !harunaReachSites.some(p=>Math.sign(lateral)===p.side&&
  Math.abs(lateral-p.side*p.offset)<p.halfWidth+radius+1.5&&Math.abs(station-p.station)<p.halfRun+radius+4.5);
}
