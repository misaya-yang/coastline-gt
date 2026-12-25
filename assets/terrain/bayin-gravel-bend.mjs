// One small tributary catchment above the long route's gravel bend.
// Metres in the same terrain frame as the SRTM watershed. The toe is
// outside the old road cut, where the hard gravel gives way to thin turf.
const headX=673,headZ=-827,runX=-87,runZ=79;
const reach=Math.hypot(runX,runZ),east=runX/reach,north=runZ/reach;
const smooth=(a,b,x)=>{const s=Math.max(0,Math.min(1,(x-a)/(b-a)));return s*s*(3-2*s);};
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

export function bayinGravelBend(x,z,margin,out){
 out.delta=out.seep=out.shale=out.gravel=out.sod=0;
 if(!margin||x<537||x>738||z< -898||z> -699)return out;
 const dx=x-headX,dz=z-headZ;
 const t=(dx*east+dz*north)/reach,v=dx*north-dz*east;
 if(t<=-.10||t>=1.15||Math.abs(v)>53)return out;
 const window=smooth(-.10,.17,t)*(1-smooth(.88,1.15,t))*(1-smooth(36,53,Math.abs(v)))*margin;
 const path=8.4*Math.sin(6.7*t+.61)+2.6*Math.sin(15.9*t);
 const cross=v-path,width=8.3+9.6*smooth(.1,.88,t);
 const trench=(1-smooth(.10,cross<0?1.13:.94,Math.abs(cross)/width))*(1-smooth(.63,1.07,t));
 const split=v-(path+23-20*smooth(.13,.64,t));
 const tributary=(1-smooth(1.2,9.3,Math.abs(split)))*smooth(.06,.28,t)*(1-smooth(.52,.78,t));
 const bench=smooth(4.3,13.6,cross)*(1-smooth(16.0,29.2,cross))*(1-smooth(.54,.91,t));
 const fracture=.47+.53*Math.sin(17*t+.17*v+.64*Math.cos(9.8*t))**2;
 const lobe=smooth(.36,.72,t)*(1-smooth(.90,1.13,t))*
  (1-smooth(2.2,27+8*t,Math.abs(cross+7+5*Math.sin(t*9.3))))*(1-.49*trench)*
  (.78+.22*Math.sin(16.2*t+.173*v+.8*Math.cos(v*.16))**2);
 const sward=(1-smooth(1.1,8.0,Math.abs(cross+width+5.1)))*smooth(.35,.67,t)*
  (1-smooth(.92,1.15,t))*(.58+.42*Math.cos(.21*v+22*t)**2);
 out.delta=window*(-5.7*trench-2.7*tributary+2.2*bench*fracture+3.9*lobe);
 out.shale=Math.min(1,window*(.89*trench+.52*tributary+.63*bench*fracture));
 out.gravel=Math.min(1,window*(.91*lobe+.41*bench)*(1-.51*trench));
 out.seep=Math.min(1,window*(.38*trench+.32*tributary+.77*sward));
 out.sod=window*sward;
 return out;
}

export function gravelBendFragments(track,surface,low=false){
 if(track.layout!=='grand')return [];
 const rnd=rng(146511),out=[],field={};
 let coarse=0;
 for(let i=0;i<125&&out.length<(low?11:23);i++){
  const t=.18+rnd()*.79,v=(rnd()-.5)*76;
  const x=headX+t*runX+v*north,z=headZ+t*runZ-v*east;
  const q=track.project(x,z),d=Math.abs(q.lateral);
  if(d<track.width+26)continue;
  const bed=bayinGravelBend(x,z,smooth(track.width+23,track.width+42,d),field);
  if(bed.gravel+.30*bed.shale<.23||bed.seep>.38||rnd()>.42+bed.gravel)continue;
  const gx=(surface(x+1,z)-surface(x-1,z))*.5,gz=(surface(x,z+1)-surface(x,z-1))*.5;
  const grade=Math.hypot(gx,gz);
  if(grade>.84)continue;
  const large=!low&&t>.49&&t<.80&&bed.gravel>.33&&coarse<3&&rnd()<.31;
  const radius=large?1.11+1.22*rnd():.16+.91*rnd()**1.59;
  if(out.some(row=>Math.hypot(x-row.x,z-row.z)<1.1+row.radius+radius))continue;
  const height=radius*(.47+.43*rnd());
  const y=surface(x,z)-height*(.36+.43*grade);
  out.push({x,y,z,s:q.s,d:q.lateral,radius,height,long:1.2+.7*rnd(),heading:Math.atan2(east,north)+.91*(rnd()-.5),
   large,variant:Math.floor(3*rnd()),tint:[0x94866a,0xaa9b80,0x838278][Math.floor(3*rnd())]});
  if(large)coarse++;
 }
 return out;
}

export function gravelBendSward(track,surface,low=false){
 if(track.layout!=='grand')return [];
 const rnd=rng(44723),plants=[],field={};
 for(let i=0;i<210&&plants.length<(low?14:30);i++){
  const t=.51+rnd()*.60,v=(rnd()-.5)*65;
  const x=headX+t*runX+v*north,z=headZ+t*runZ-v*east;
  const q=track.project(x,z),d=Math.abs(q.lateral);
  if(d<track.width+24)continue;
  const bed=bayinGravelBend(x,z,smooth(track.width+23,track.width+42,d),field);
  if(bed.sod<.12||bed.gravel>.41||rnd()>.22+bed.sod*1.5)continue;
  const dx=(surface(x+.6,z)-surface(x-.6,z))/1.2,dz=(surface(x,z+.6)-surface(x,z-.6))/1.2;
  if(Math.hypot(dx,dz)>.63||plants.some(row=>Math.hypot(row.x-x,row.z-z)<.85))continue;
  const h=.27+.48*rnd()**1.38;
  plants.push({x,y:surface(x,z)-.032,z,s:q.s,d:q.lateral,h,width:h*(.95+.85*rnd()),heading:rnd()*6.283,
   tint:[0x75814f,0x858451,0x8e8b55][Math.floor(3*rnd())]});
 }
 return plants;
}
