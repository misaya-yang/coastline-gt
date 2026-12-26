// Original metre-scale bunchgrass for the Bayanbulak meadow and wet banks.
import {bayinRiverFrame} from '../track/routes.mjs';
import {buildBayinPools,installBayinRiverSurface} from './bayin-pools.mjs';
import {installBayinOpeningBanks} from './bayin-bank-lips.mjs';
import {bayinPools,bayinPoolSpan,bayinPiedmont} from './bayin-alluvium.mjs';
import {bayinPastureSite,buildBayinPasture} from './bayin-pasture.mjs';
import {installBayinFlock} from './bayin-flock.mjs';
import {mountBayinGraminoids} from './bayin-graminoids.mjs';
import {buildBayinWinterFold} from './bayin-winterfold.mjs';

const TAU=2*Math.PI,CELL=54;
const clamp=x=>Math.max(0,Math.min(1,x));
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const straw=[0xa49a65,0xb7a36c,0xa99f75,0xaaa064,0x83844f];
const sedge=[0x626f41,0x777a42,0x5c6b3a,0x636940,0x8e8b4b];
const meadow=[0x797e43,0x8f8f53,0x9e9c60,0xaaa360,0x999259];
const pastureSeed=[0x8b874e,0xae9d69,0xa39a65,0xa68751,0x857948];

export function bayinSteppePlan({track,datum,surface,low=false}){
 const rnd=rng(637425),river=bayinRiverFrame(track);
 const rows=[],seated=new Set(),minOffset=track.width+3.6;
 function plant(s,d,margin=false){
  if(Math.abs(d)<minOffset)return;
  const p=track.sample(s),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
  if(datum.near(x,z).d<minOffset)return;
  const v=river.at(x,z),bank=Math.abs(v.d)-v.width;
  const y=surface(x,z);
  if(Math.abs(v.u)<711&&(bank<1.4||y<v.wy+.28&&bank<9))return;
  const sx=(surface(x+.55,z)-surface(x-.55,z))/1.1;
  const sz=(surface(x,z+.55)-surface(x,z-.55))/1.1;
  if(Math.hypot(sx,sz)>.86)return;
  const cell=Math.floor(x/.54)+','+Math.floor(z/.54);
  if(seated.has(cell))return;
  seated.add(cell);
  const wet=.82*clamp(1-bank/28)*clamp(1-Math.abs(v.u)/735)*
    clamp(1-(y-v.wy)/9)+.13*clamp((sz-.08)/.32);
  const isWet=rnd()<wet;
  const height=rnd(),mix=margin?.38*height+.62*height**.5:height**1.5;
  const h=(isWet?.24:.16)+(isWet?.34:.44)*mix;
  const spread=(margin?.86:.69)+.50*rnd();
  const palette=isWet?sedge:straw;
  rows.push({x,y:y-.041,z,h,spread,heading:rnd()*TAU,tint:palette[Math.floor(rnd()*palette.length)],wet:isWet});
 }
 for(let s=5;s<track.length;s+=11+21*rnd()){
  for(const side of [-1,1]){
   const covers=.46+.31*Math.sin(s*.016+side*.66)+.20*Math.sin(s*.042-side*.82);
   if(rnd()>covers+.17)continue;
   const clumpS=s+7*(rnd()-.5),clumpSide=minOffset+2.5+48*rnd()**2.7;
   const along=3.8+13*rnd(),across=2.2+6.8*rnd();
   const count=Math.ceil((low?8:17)*(covers*.66+.45));
   for(let k=0;k<count;k++){
    const theta=rnd()*TAU,r=Math.sqrt(rnd());
    plant(clumpS+along*r*Math.cos(theta),side*(clumpSide+across*r*Math.sin(theta)));
   }
  }
 }
 // Short fescue aprons at the pasture entrance and upper shoulder give a
 // perspective break between the guardrail, exposed fill and distant turf.
 const drifts=[[17,-1,2.8,4.9],[28,1,2.2,3.9],[42,-1,3.7,6.3],
  [58,1,4.3,4.9],[80,-1,5.9,7.3],[104,1,3.4,8.1],[132,-1,5.9,7.4],
  [1916,1,2.9,6.2],[1941,-1,3.8,5.7],[1978,1,5.2,7.9]];
 for(const [s,side,offset,size] of drifts){
  const groups=low?2:4;
  for(let patch=0;patch<groups;patch++){
   const base=s+(patch-(groups-1)/2)*size*.54+(rnd()-.5)*3;
   const depth=minOffset+offset+.52*patch;
   for(let i=0;i<(low?6:9);i++){
    const a=i*2.39996323+.37*rnd(),r=.21+.66*Math.sqrt(i)+.54*rnd();
    plant(base+Math.cos(a)*r*1.36,side*(depth+Math.sin(a)*r*.65),true);
   }
  }
 }
 // Grazed turf recovers first in low pockets away from the road and behind
 // the poor, stony watershed toes. Loose groups leave continuous meadow.
 const pastures=[[47,-51,5.8],[97,72,8.8],[172,-74,8.1],[216,126,12.4],
  [276,-109,12.1],[329,65,10.8],[443,-132,13.4],[529,87,10.3],[647,-78,12.3]];
 for(const [s,d,r] of pastures){
  for(let i=0;i<(low?3:13);i++){
   const angle=i*2.39996323+.31*rnd(),reach=r*(.22+.71*Math.sqrt(rnd()));
   const u=s+reach*Math.cos(angle)*1.64,side=d+reach*Math.sin(angle)*.74;
   plant(u,side,true);
   if(!low)plant(u+.74+rnd()*.86,side-.61,false);
  }
 }
 // The downstream edge of the meadow reads in the near and middle ground
 // as longer fescue and broken seed heads. Broad patches vary independently
 // along the old path, so the verge keeps clear stretches between them.
 const strands=[[22,-1,5.9],[58,1,10.1],[129,-1,15],[213,1,16],
  [307,-1,14],[424,1,19],[612,-1,14],[761,1,20],[901,-1,17],
  [1229,-1,15],[1536,1,12],[1783,-1,17],[1949,1,19],
  [2023,-1,14],[2296,1,12],[2587,-1,16]];
 for(const [s,side,depth] of strands){
  for(let j=0;j<(low?14:33);j++){
   const u=rnd(),a=rnd()*TAU,r=Math.sqrt(rnd());
   const oldCount=rows.length;
   plant(s+13*Math.cos(a)*r+7*(u-.5),side*(minOffset+depth+7*Math.sin(a)*r),true);
   if(rows.length===oldCount)continue;
   const row=rows[oldCount];
   if(!row.wet){
    row.tint=pastureSeed[Math.floor(rnd()*pastureSeed.length)];
    row.h=Math.max(.155,Math.min(.590,row.h*(.67+.42*rnd())));
    row.spread*=1.0+.28*rnd();
   }
  }
 }
 return rows;
}

// The old road-coordinate placement cannot describe vegetation away from the
// verge. This survey samples the alluvial terraces in world space, accepting
// wet growth only along a bank and dry turf on the stable gravel deposits.
export function bayinSwardSites(track,datum,surface,alluvium,{low=false}={}){
 const sites=[],rngSite=rng(936417),sample={},river=bayinRiverFrame(track),seen=new Set();
 const grazing=bayinPastureSite(track,datum,surface);
 const plots=[
  [-437,-204,36,93],[-302,-183,62,106],[-497,-85,37,72],
  [-230,15,60,70],[-428,168,69,109],[-182,218,66,76],
  [-54,220,62,83],[39,259,57,56],[133,263,73,73],
  [213,-252,83,78],[379,-245,71,82],[-191,-362,60,64],
  [282,38,37,64],[347,-88,46,51],[391,-317,51,43],
 ];
 const step=low?5.0:3.0;
 for(const [cx,cz,rx,rz] of plots){
  for(let j=-rz;j<=rz;j+=step)for(let i=-rx;i<=rx;i+=step){
   if((i/rx)**2+(j/rz)**2>1)continue;
   const x=cx+i+step*.8*(rngSite()-.5),z=cz+j+step*.8*(rngSite()-.5);
   const cell=Math.floor(x/step)+','+Math.floor(z/step);
   if(seen.has(cell))continue;
   if(grazing&&Math.hypot(x-grazing.x,z-grazing.z)<7.4)continue;
   const setback=datum.near(x,z).d;
   if(setback<track.width+4.1)continue;
   const y=surface(x,z),r=river.at(x,z),bank=Math.abs(r.d)-r.width;
   if(Math.abs(r.u)<710&&bank<1.6)continue;
   if(bayinPools.some(pool=>bayinPoolSpan(pool,x,z)<1&&y<pool.y+.05))continue;
   const profile=alluvium(x,z,y,setback,sample);
   // A flood crest is wet but offers no rooting for the grazed pasture.
   // Leave the new channels open and their bare silt tongues to the rushes.
   if(profile.inundation>.04||profile.meadowMud>.68)continue;
   const slope=Math.hypot(surface(x+.75,z)-surface(x-.75,z),surface(x,z+.75)-surface(x,z-.75))/1.5;
   if(slope>.67)continue;
   const grain=Math.sin(x*.103-z*.078+Math.sin(x*.053+z*.025))*.36+
     Math.cos(x*.065+z*.041)*.27;
   const chance=.16+profile.damp*.49+profile.sediment*.22+grain;
   if(rngSite()>chance)continue;
   seen.add(cell);
   const wet=profile.riparian>.32||profile.damp>.52&&
    profile.meadowReeds>.15&&rngSite()<profile.damp;
   const palette=wet?sedge:meadow;
   sites.push({x,y:y-.027,z,h:wet?.34+.36*rngSite():.20+.25*rngSite(),
    spread:.76+.85*rngSite(),heading:rngSite()*TAU,
    tint:palette[Math.floor(rngSite()*palette.length)],wet,sward:true});
  }
 }
 return sites;
}

export function bayinMeadowSedges(track,datum,surface,alluvium,{low=false}={}){
 const rand=rng(367702),rows=[],sample={},seated=new Set();
 const plots=[[-523,-147,80,177],[-261,-114,84,134],[119,-548,132,76],[-460,-119,37,57]];
 const step=low?6.8:4.3;
 for(const [x0,z0,rx,rz] of plots){
  for(let dz=-rz;dz<rz;dz+=step)for(let dx=-rx;dx<rx;dx+=step){
   if((dx/rx)**2+(dz/rz)**2>1)continue;
   const x=x0+dx+step*.72*(rand()-.5),z=z0+dz+step*.72*(rand()-.5),y=surface(x,z);
   const d=datum.near(x,z).d;
   if(d<track.width+32)continue;
   const site=alluvium(x,z,y,d,sample);
   if(site.inundation>.04||site.meadowReeds<.23||rand()>.91*site.meadowReeds)continue;
   const cell=Math.floor(x/step)+','+Math.floor(z/step);
   if(seated.has(cell))continue;
   seated.add(cell);
   const lean=Math.atan2(surface(x+1.6,z)-surface(x-1.6,z),
    surface(x,z+1.6)-surface(x,z-1.6));
   rows.push({x,y:y-.049,z,h:.38+.44*site.meadowReeds*(.64+.36*rand()),
    spread:1.33+1.23*rand(),heading:lean+1.12*(rand()-.5),
    tint:sedge[Math.floor(rand()*sedge.length)],wet:true,sward:true,reedbed:true});
  }
 }
 return rows;
}

export function bayinPoolSward(track,datum,surface,{low=false}={}){
 const rand=rng(764189),rows=[];
 for(const pool of bayinPools.filter(pool=>pool.braid)){
  let planted=0;
  for(let i=0;i<(low?150:240)&&planted<(low?23:67);i++){
   const a=i*2.39996323,band=.69+.48*rand();
   const u=band*Math.sin(a)*pool.rx,v=band*Math.cos(a)*pool.rz;
   const x=pool.x+pool.c*u+pool.s*v,z=pool.z-pool.s*u+pool.c*v;
   const distance=datum.near(x,z).d,y=surface(x,z),edge=bayinPoolSpan(pool,x,z);
   if(distance<track.width+24||edge<.53||edge>1.19||y<pool.y+.025||y>pool.y+1.45)continue;
   const sheet=Math.sin(4.1*a+.73)+.46*Math.sin(9.4*a);
   if(rand()>.53+.42*sheet)continue;
   rows.push({x,y:y-.035,z,h:.31+.38*rand(),spread:1.0+1.12*rand(),heading:rand()*TAU,
    tint:sedge[Math.floor(rand()*sedge.length)],wet:true,sward:true,reedbed:true});
   planted++;
  }
 }
 return rows;
}

function tuftGeometry(T,wet,low,sward=false){
 const p=[],color=[],indices=[];
 const tint=new T.Color(),base=new T.Color(wet?0x625f41:0x755c3e);
 const leaf=new T.Color(wet?0xbbb782:0xcac299);
 const tip=new T.Color(wet?0xb8b278:0xedd6a9);
 const draw=(x,y,z,t)=>{p.push(x,y,z);color.push(t.r,t.g,t.b);return p.length/3-1;};
 const leaves=sward?(low?3:6):low?8:13;
 for(let i=0;i<leaves;i++){
  const direction=i*2.39996323,dx=Math.cos(direction),dz=Math.sin(direction);
  const inner=i%5===2,stem=i%4===3;
  const height=(stem?.79:inner?.77:.46)+.18*Math.sin(i*25.7);
  const length=(stem?.093:inner?.15:.31)+.055*Math.cos(i*14.79);
  const width=(stem?.005:wet?.023:.016)*(1+.24*Math.sin(i*4.1))*(sward?1.22:1);
  let last=null;
  const steps=sward?3:stem?5:4;
  for(let k=0;k<steps;k++){
   const t=k/(steps-1),r=.027+.035*Math.sin(i*11)**2+length*t*t;
   const y=height*(t-.24*t**4),w=width*(stem?1:(1-t)**.62);
   tint.copy(t<.4?base:leaf).lerp(t<.4?leaf:tip,t<.4?t*2.5:(t-.4)/.6);
   const a=draw(r*dx-dz*w,y,r*dz+dx*w,tint);
   if(!stem&&k===steps-1){indices.push(last[0],a,last[1]);break;}
   const b=draw(r*dx+dz*w,y,r*dz-dx*w,tint);
   if(last)indices.push(last[0],a,last[1],last[1],a,b);
   last=[a,b];
  }
  if(stem){
   const k=p.length/3,h=height*.76,r=.027+.035*Math.sin(i*11)**2+length;
   const capH=wet?.154:.21,w=wet?.011:.013;
   draw(r*dx,h+capH,r*dz,tip);
   for(let a=0;a<3;a++){
    const a0=direction+a*TAU/3,r0=r+.021;
    draw(r0*dx+Math.cos(a0)*w,h+capH*.44,r0*dz+Math.sin(a0)*w,leaf);
   }
   draw(r*dx,h,r*dz,tip);
   for(let a=0;a<3;a++){const jl=k+1+a,jr=k+1+(a+1)%3;indices.push(k,jl,jr,k+4,jr,jl);}
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 // Broad upward scattering approximates thin, translucent blades in backlight.
 const n=geometry.attributes.normal;
 const v=new T.Vector3();
 for(let i=0;i<n.count;i++){
  v.fromBufferAttribute(n,i);
  v.y=Math.max(.20,v.y*.45+.52);
  v.normalize();
  n.setXYZ(i,v.x,v.y,v.z);
 }
 return geometry;
}

// The basin is open herbaceous wetland. Small shrub-meadow islands root
// above the channel on separated terrace pockets, leaving long bare gaps.
export function bayinTerraceShrubPlan(track,datum,surface,{low=false}={}){
 const river=bayinRiverFrame(track),rand=rng(282479),rows=[];
 const pockets=[[-492,-1,8,18],[-347,1,9,13],[-198,-1,10,19],[-107,-1,6,12],
  [93,1,8,19],[227,-1,11,18],[398,1,10,23],[536,-1,12,20]];
 for(const [u0,side,runup,radius] of pockets){
  const width=river.width(u0);
  for(let i=0,added=0;i<24&&added<(low?2:4);i++){
   const direction=i*2.39996+rand()*.42,spread=.24+.74*Math.sqrt(rand());
   const u=u0+radius*spread*Math.cos(direction);
   const bank=runup+spread*radius*.39*Math.sin(direction);
   const [x,z]=river.world(u,side*(width+bank));
   const h=surface(x,z),water=river.at(x,z);
   if(datum.near(x,z).d<track.width+15||Math.abs(water.d)<water.width+4.6||
      h-water.wy<.77||h-water.wy>8.2||rows.some(p=>Math.hypot(p.x-x,p.z-z)<2.4))continue;
   const slope=Math.hypot(surface(x+.78,z)-surface(x-.78,z),surface(x,z+.78)-surface(x,z-.78))/1.56;
   if(slope>.51)continue;
   const y=Math.min(h,surface(x+.46,z),surface(x-.46,z),surface(x,z+.46),surface(x,z-.46))-.08;
   rows.push({x,y,z,h:.50+1.05*rand()**1.13,w:.70+.98*rand(),yaw:rand()*TAU,variant:added%2});
   added++;
  }
 }
 return rows;
}

export function bayinFoothillSites(track,datum,surface,low=false){
 const rand=rng(519389),sites=[];
 const sampleStep=low?43:33;
 // Screen from both directions of the outer climb. Sparse bushes occupy
 // sheltered gullies in the foreground of the high peaks, leaving open ridges.
 for(let v=-1050;v<=825;v+=sampleStep)for(let u=-1060;u<=1160;u+=sampleStep){
  const x=u+sampleStep*.81*(rand()-.5),z=v+sampleStep*.78*(rand()-.5);
  const y=surface(x,z),clear=datum.near(x,z).d;
  if(clear<track.width+50||y<42||y>146)continue;
  const a=surface(x-18,z),b=surface(x+18,z),c=surface(x,z-18),d=surface(x,z+18);
  const dx=(b-a)/36,dz=(d-c)/36,slope=Math.hypot(dx,dz);
  const bowl=.25*(a+b+c+d)-y,exposure=.69*dx+.27*dz;
  const cover=clamp((bowl-.50)*.37)*clamp((.24-exposure)*2.8)*clamp((.67-slope)*3.4);
  if(slope<.078||rand()>.59*cover)continue;
  const count=low?3:4+Math.floor(rand()*4),heading=Math.atan2(dx,dz);
  for(let j=0;j<count;j++){
   const side=4.5*(rand()-.5),along=2+12*rand();
   const xx=x+Math.sin(heading)*along+Math.cos(heading)*side,zz=z+Math.cos(heading)*along-Math.sin(heading)*side;
   const root=surface(xx,zz);
   if(Math.abs(root-y)>7||datum.near(xx,zz).d<track.width+45)continue;
   sites.push({x:xx,y:root-.12,z:zz,h:.65+.65*rand(),w:.93+1.19*rand(),
    yaw:rand()*TAU,variant:j%2});
  }
 }
 return sites;
}

function fanTurfSites(track,datum,surface,alluvium,low){
 const rand=rng(277417),points=[],profile={};
 const gap=track.width+13;
 for(const [x0,z0,x1,z1,width] of bayinPiedmont){
  const dx=x1-x0,dz=z1-z0,length=Math.hypot(dx,dz);
  for(let j=0;j<(low?120:310);j++){
   const t=.17+.87*rand(),across=(rand()-.5)*width*1.89;
   const x=x0+t*dx+dz/length*across,z=z0+t*dz-dx/length*across;
   const d=datum.near(x,z).d,y=surface(x,z);
   if(d<gap||y>105||y<19)continue;
   const p=alluvium(x,z,y,d,profile);
   const grade=Math.hypot(surface(x+1.1,z)-surface(x-1.1,z),surface(x,z+1.1)-surface(x,z-1.1))/2.2;
   if(grade>.58||rand()>.15+.68*p.damp-.38*p.sediment)continue;
   const wet=p.damp>.24;
   const shades=wet?sedge:pastureSeed;
   points.push({x,y:y-.041,z,h:.18+.53*rand()**1.2,spread:.95+.52*rand(),
    heading:rand()*TAU,tint:shades[Math.floor(rand()*shades.length)],wet,sward:true});
  }
 }
 return points;
}

function terraceCrown(T,variant,low){
 const rnd=rng(183913+variant*288949);
 const p=[],colors=[],ix=[],tint=new T.Color();
 const leafs=[0x566242,0x657353,0x6f7953,0x818360,0x929071,0x586342];
 const bark=[0x655143,0x615847,0x744f3e];
 function point(v){
  p.push(v.x,v.y,v.z);colors.push(tint.r,tint.g,tint.b);return p.length/3-1;
 }
 const from=new T.Vector3(),tip=new T.Vector3(),mid=new T.Vector3();
 const side=new T.Vector3(),normal=new T.Vector3();
 const up=new T.Vector3(0,1,0);
 function twig(a,b,r){
  const base=p.length/3;
  side.copy(b).sub(a).cross(up).normalize();
  normal.copy(b).sub(a).cross(side).normalize();
  tint.set(bark[Math.floor(rnd()*bark.length)]);
  for(const [c,w] of [[a,r],[b,r*.31]])for(let i=0;i<5;i++){
   const a0=i*TAU/5;
   point(c.clone().addScaledVector(side,w*Math.cos(a0)).addScaledVector(normal,w*Math.sin(a0)));
  }
  for(let i=0;i<5;i++){
   const k=base+i,j=base+(i+1)%5;
   ix.push(k,j,k+5,j,j+5,k+5);
  }
 }
 const stems=low?7:10;
 for(let stem=0;stem<stems;stem++){
  const a=stem*2.39996+variant*1.62,r=.37+.43*rnd(),dx=Math.cos(a),dz=Math.sin(a);
  const height=.47+.43*rnd(),lean=.14;
  from.set(dx*.085,-.035,dz*.086);
  tip.set(dx*r+lean,height,dz*r);
  mid.copy(from).lerp(tip,.55);
  mid.y+=.083;
  twig(from,mid,.022);
  twig(mid,tip,.013);
  for(let j=0;j<(low?12:19);j++){
   const t=.36+.66*rnd(),phase=j*2.39996+.37*a;
   const w=(.08+.18*rnd())*Math.sin(t*Math.PI*.94);
   const x=dx*r*t+lean*t+Math.cos(phase)*w,z=dz*r*t+Math.sin(phase)*w;
   const y=height*t+.048+Math.sin(phase*1.7)*w;
   const size=.045+.075*rnd(),u=Math.cos(phase)*size,v=Math.sin(phase)*size;
   tint.set(leafs[Math.floor(rnd()*leafs.length)]);
   const k=point(new T.Vector3(x-u*.52,y-.28*size,z-v*.52));
   point(new T.Vector3(x-v*.26,y+.22*size,z+u*.26));
   point(new T.Vector3(x+u,y+.43*size,z+v));
   point(new T.Vector3(x+v*.30,y+.09*size,z-u*.30));
   ix.push(k,k+1,k+2,k,k+2,k+3);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setIndex(ix);g.computeVertexNormals();
 return g;
}

function terraceShrubs(T,group,rows,low,foothill=false){
 const branches=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,side:T.DoubleSide,envMapIntensity:.23});
 const transform=new T.Object3D(),geometries=[],meshes=[];
 for(const variant of [0,1]){
  const sites=rows.filter(x=>x.variant===variant);
  if(!sites.length)continue;
  const geometry=terraceCrown(T,variant,low||foothill);
  const mesh=new T.InstancedMesh(geometry,branches,sites.length);
  mesh.name=foothill?'Bayanbulak / sheltered canyon gullies':'Bayanbulak / isolated stream terrace shrubs';
  mesh.receiveShadow=true;
  for(const [i,s] of sites.entries()){
   transform.position.set(s.x,s.y,s.z);
   transform.rotation.y=s.yaw;
   transform.scale.set(s.w,s.h,s.w);
   transform.updateMatrix();
   mesh.setMatrixAt(i,transform.matrix);
  }
  mesh.computeBoundingSphere();group.add(mesh);
  geometries.push(geometry);meshes.push(mesh);
 }
 return {
  update(camera){
   for(const mesh of meshes){
    const bound=mesh.boundingSphere;
    mesh.visible=(bound.center.x-camera.position.x)**2+(bound.center.z-camera.position.z)**2<
      ((foothill?(low?475:720):(low?240:365))+bound.radius)**2;
   }
  },
  dispose(){for(const mesh of meshes)mesh.dispose();for(const g of geometries)g.dispose();branches.dispose();},
 };
}

export function installBayinSteppe(T,parent,{track,datum,groundY,low=false,weather='clear'}){
 const surface=groundY.rendered||groundY;
 const rows=bayinSteppePlan({track,datum,surface,low});
 const habitat=groundY.bayinWetlands;
 const sward=habitat?[
  ...bayinSwardSites(track,datum,surface,habitat,{low}),
  ...fanTurfSites(track,datum,surface,habitat,low),
  ...bayinMeadowSedges(track,datum,surface,habitat,{low}),
  ...bayinPoolSward(track,datum,surface,{low}),
 ]:[];
 const placements=new Map();
 for(const row of [...rows,...sward]){
  const cell=row.sward?CELL*2:CELL;
  const key=[Math.floor(row.x/cell),Math.floor(row.z/cell),+row.wet,+Boolean(row.sward),+Boolean(row.reedbed)].join(',');
  if(!placements.has(key))placements.set(key,[]);
  placements.get(key).push(row);
 }
 const group=new T.Group();group.name='Bayanbulak / dry bunchgrass and river sedge';
 const pools=habitat?buildBayinPools(T,group,track,datum,surface,low,weather,habitat.reaches,habitat.belt):null;
 const grazing=groundY.bayinWetlands?buildBayinPasture(T,track,datum,surface,{low,weather}):null;
 if(grazing)group.add(grazing);
 const winterFold=habitat?buildBayinWinterFold(T,track,datum,surface,low,weather):null;
 if(winterFold)group.add(winterFold);
 const flock=habitat?installBayinFlock(T,group,{track,datum,ground:surface,low,stockyard:grazing?.position}):null;
 const shrubRows=bayinTerraceShrubPlan(track,datum,surface,{low});
 const shrubs=terraceShrubs(T,group,shrubRows,low);
 const farShrubs=groundY.bayinWetlands?bayinFoothillSites(track,datum,surface,low):[];
 const gullies=terraceShrubs(T,group,farShrubs,low,true);
 const material=new T.MeshStandardMaterial({
  vertexColors:true,side:T.DoubleSide,roughness:.88,envMapIntensity:.21,
  emissive:0x3b3216,emissiveIntensity:.13,
 });
 const wind={value:0};
 const reedMaterial=material.clone();
 function animateTufts(mat,near,far){
  mat.customProgramCacheKey=()=> 'bayin-tuft-wind-'+near+'-'+far;
  mat.onBeforeCompile=s=>{
   s.uniforms.bayinWind=wind;
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float bayinWind;')
    .replace('#include <begin_vertex>',`#include <begin_vertex>
     vec3 tuftRoot=instanceMatrix[3].xyz;
     float windPhase=dot(tuftRoot.xz,vec2(.064,-.041));
     float blade=position.y*position.y;
     transformed.x+=blade*(.15*sin(2.0*bayinWind+windPhase)+.055*sin(5.3*bayinWind+.41*windPhase));
     transformed.z+=.15*blade*sin(1.49*bayinWind-.7*windPhase);
     transformed.y*=1.-smoothstep(${near}.,${far}.,length(tuftRoot.xz-cameraPosition.xz));`);
  };
 }
 animateTufts(material,low?96:138,low?148:205);
 animateTufts(reedMaterial,low?146:204,low?205:317);
 const geometries=[tuftGeometry(T,false,low),tuftGeometry(T,true,low),
  tuftGeometry(T,false,low,true),tuftGeometry(T,true,low,true)];
 const transform=new T.Object3D(),tint=new T.Color(),meshes=[];
 let triangles=0;
 for(const batch of placements.values()){
  const geometry=geometries[+batch[0].wet+(batch[0].sward?2:0)];
  const reedbed=batch[0].reedbed;
  const mesh=new T.InstancedMesh(geometry,reedbed?reedMaterial:material,batch.length);
  mesh.userData.reach=reedbed?(low?205:317):(low?148:205);
  mesh.name=reedbed?'Bayin meadow / sedges on abandoned channels':batch[0].sward?(batch[0].wet?'Bayin shore / marsh sward':'Bayin pasture / short sward'):
   batch[0].wet?'Bayin shore / sedge':'Bayin pasture / Stipa and fescue';
  mesh.receiveShadow=true;
  for(const [i,p] of batch.entries()){
   transform.position.set(p.x,p.y,p.z);
   transform.rotation.y=p.heading;
   transform.scale.set(p.spread,p.h/.70,p.spread);
   transform.updateMatrix();
   mesh.setMatrixAt(i,transform.matrix);
   mesh.setColorAt(i,tint.setHex(p.tint));
  }
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius+=.26;
  mesh.visible=false;
  group.add(mesh);meshes.push(mesh);
  triangles+=mesh.geometry.index.count*batch.length/3;
 }
 parent.add(group);
 let graminoids=null,riverSurface=null,bankLips=null,disposed=false;
 let riverLookup=track.layout==='grand'?120:0;
 const vegetation=mountBayinGraminoids(T,group,{track,datum,surface,habitat,rows:[...rows,...sward],low,weather})
  .then(layer=>{
   if(!layer)return;
   if(disposed){layer.dispose();return;}
   graminoids=layer;
   for(const mesh of meshes){mesh.visible=false;mesh.removeFromParent();}
  }).catch(error=>console.warn('Optional Bayanbulak grass meshes:',error.message));
 const nearBanks=habitat?.reaches?installBayinOpeningBanks(T,group,{track,datum,surface,habitat,low,weather})
  .then(layer=>{if(disposed)layer?.dispose();else bankLips=layer;})
  .catch(error=>console.warn('Optional Bayanbulak soil banks:',error.message)):null;
 return {
  group,ready:Promise.all([grazing?.userData.ready,flock?.ready,vegetation,nearBanks]),
  stats:{shrubs:shrubRows.length,foothill:farShrubs.length,tufts:rows.length,sward:sward.length,wet:rows.filter(p=>p.wet).length,tiles:meshes.length,triangles},
  update(time,camera){
   wind.value=Number.isFinite(time)?time:0;
   pools?.update(wind.value,camera);
   if(riverLookup>0){
    const stream=parent.getObjectByName('Nine bends / wetland shallows and main stream');
    if(stream){riverSurface=installBayinRiverSurface(T,stream,surface,weather);riverLookup=0;}
    else riverLookup--;
   }
   riverSurface?.update(wind.value);
   if(!camera?.position)return;
   bankLips?.update(camera);
   shrubs.update(camera);
   gullies.update(camera);
   flock?.update(camera);
   if(grazing)grazing.visible=(grazing.position.x-camera.position.x)**2+
    (grazing.position.z-camera.position.z)**2<(low?240:395)**2;
   if(winterFold)winterFold.visible=(winterFold.position.x-camera.position.x)**2+
    (winterFold.position.z-camera.position.z)**2<(low?220:365)**2;
   if(graminoids){graminoids.update(wind.value,camera);return;}
   for(const m of meshes){
    const bound=m.boundingSphere;
    m.visible=(bound.center.x-camera.position.x)**2+(bound.center.z-camera.position.z)**2<
      (m.userData.reach+bound.radius)**2;
   }
  },
  dispose(){
   disposed=true;graminoids?.dispose();riverSurface?.dispose();bankLips?.dispose();
   group.removeFromParent();pools?.dispose();shrubs.dispose();gullies.dispose();
   flock?.dispose();
   if(grazing)grazing.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
   winterFold?.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
   for(const mesh of meshes)mesh.dispose();
   for(const g of geometries)g.dispose();
   material.dispose();
   reedMaterial.dispose();
  },
 };
}
