// Metres in the local game frame. The ridge windows and weathered relief
// cuts live in the same editable scene (tools/ginestre/topography.py).
import {Serra,Foce,Mesco,Headland,Rib,Undercut} from './ginestre-topography-data.mjs';

const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>a+t*(b-a);
function ease(a,b,x){
 const t=clamp((x-a)/(b-a));
 return t*t*(3-2*t);
}

function raster([x0,z0,pitch,width,height,unit,bytes],signed=false){
 const grid=new Float32Array(width*height);
 for(let i=0;i<grid.length;i++){
  const value=signed?(bytes.charCodeAt(i)<<24)>>24:
   bytes.charCodeAt(2*i)+(bytes.charCodeAt(2*i+1)<<8);
  grid[i]=value*unit;
 }
 return (x,z)=>{
  const u=Math.max(0,Math.min(width-1,(x-x0)/pitch));
  const v=Math.max(0,Math.min(height-1,(z-z0)/pitch));
  const i=Math.min(width-2,Math.floor(u)),j=Math.min(height-2,Math.floor(v));
  const k=j*width+i;
  return mix(mix(grid[k],grid[k+1],u-i),
   mix(grid[k+width],grid[k+width+1],u-i),v-j);
 };
}

const range=raster(Serra),inlet=raster(Foce),mesco=raster(Mesco);
const fractures=[raster(Headland,true),raster(Rib,true),raster(Undercut,true)];

// Work in the tilted rock's tangential frame so the fracture footprint
// stays broad along strike. Alternate direction and profile across
// folded contacts, and bury the outer cut of each measured section.
function relief(u,v){
 const i=Math.floor(u),j=Math.floor(v);
 const id=(Math.imul(i+3167,73856093)^Math.imul(j-4419,19349663))>>>0;
 const x=u-i,z=v-j;
 const contact=ease(.02,.18,Math.min(x,1-x,z,1-z));
 return contact*fractures[id%3]((id&4?1-x:x)*11.875,(id&8?1-z:z)*7.875);
}

// The main channels descend from the divide to the existing orchard.
// Rows give the mouth, stream head, radius, depth and lateral deflection.
const tributaries=[
 [812,-346,934,-587,31,22,21],[855,-410,827,-525,18,10,-8],
 [844,-260,1038,-435,37,26,-15],[917,-321,1033,-275,21,16,12],
 [844,-206,974,-154,24,18,13],[898,-184,1014,-220,15,9,3],
 [499,-776,654,-962,29,19,-17],[545,-705,691,-786,20,14,8],
 [557,-616,680,-693,19,10,-12],[610,-656,643,-775,12,9,9],
 [710,446,928,518,27,21,22],[822,509,909,637,18,13,-4],
 [321,907,505,1098,32,19,-15],[369,959,489,934,18,13,-3],
].map(([x,z,a,b,r,h,curve])=>{
 const length=Math.hypot(a-x,b-z);
 return {x,z,r,h,curve,length,dx:(a-x)/length,dz:(b-z)/length,
  minX:Math.min(x,a)-2*r,maxX:Math.max(x,a)+2*r,
  minZ:Math.min(z,b)-2*r,maxZ:Math.max(z,b)+2*r};
});

function channels(x,z){
 let depth=0,shoulder=0;
 for(const q of tributaries){
  if(x<q.minX||x>q.maxX||z<q.minZ||z>q.maxZ)continue;
  const u=x-q.x,v=z-q.z,t=(u*q.dx+v*q.dz)/q.length;
  if(t<0||t>1)continue;
  const offset=(u*q.dz-v*q.dx)-q.curve*Math.sin(t*Math.PI);
  const centre=offset-.22*q.curve*Math.sin(t*10.1);
  const radius=q.r*(1.28-.48*t);
  const width=Math.abs(centre)/radius;
  const height=q.h*ease(0,.26,t)*(1-ease(.74,1,t));
  depth=Math.max(depth,height*(1-ease(.03,1,width)));
  shoulder=Math.max(shoulder,height*ease(.52,.96,width)*(1-ease(1,1.81,width))*(centre<0?.12:.23));
 }
 return shoulder-depth;
}

export function extendGinestreRange(xs,zs,low){
 // New rows precede the southern limit in pairs, preserving every existing
 // triangle diagonal and thus the exact rendered grade under roads/houses.
 const pitch=low?54:34;
 const rows=low?14:22;
 const start=zs[0];
 for(let i=1;i<=rows;i++)zs.unshift(start-i*pitch);
 for(let x=xs.at(-1)+pitch;x<=2460;x+=pitch)xs.push(x);
 for(let z=zs.at(-1)+pitch;z<=2430;z+=pitch)zs.push(z);
}

// The road's precise local index ends at the edge of the cut. Beyond it a
// sparse distance field carries the *whole* winding valley up into the DEM.
// Treating the local index's 140 m sentinel as a real distance produced a
// wall at the edge of every other road cell. Keep the actual datum intact.
export function serraValley(track){
 const x0=-608,z0=-1392,pitch=16,width=115,height=175,reach=272;
 const distance=new Float32Array(width*height).fill(reach*reach);
 for(let s=0;s<track.length;s+=12){
  const p=track.sample(s),u=(p.x-x0)/pitch,v=(p.z-z0)/pitch;
  for(let j=Math.max(0,Math.floor(v)-17);j<=Math.min(height-1,v+17);j++){
   const dz=(j-v)*pitch;
   for(let i=Math.max(0,Math.floor(u)-17);i<=Math.min(width-1,u+17);i++){
    const dx=(i-u)*pitch,k=i+j*width;
    distance[k]=Math.min(distance[k],dx*dx+dz*dz);
   }
  }
 }
 for(let k=0;k<distance.length;k++)distance[k]=Math.sqrt(distance[k]);
 return (x,z)=>{
  const u=(x-x0)/pitch,v=(z-z0)/pitch;
  const i=Math.floor(u),j=Math.floor(v);
  if(i<0||j<0||i>=width-1||j>=height-1)return reach;
  const k=i+j*width;
  return mix(mix(distance[k],distance[k+1],u-i),
   mix(distance[k+width],distance[k+width+1],u-i),v-j);
 };
}

// The old height field was truncated just behind the first eastern crest.
// Continue the drainage gradient across the seam and leave the western
// coastal road open to the sea. Never raise a submerged edge or road bench.
export function measuredSerra(x,z,y,d,support=1){
 if(d<94||y<12||x< -182||!support)return y;
 const north=ease(866,1160,z)*ease(-182,80,x);
 const inland=ease(94,448,x);
 const south=ease(562,939,-z)*ease(-173,163,x);
 const belt=Math.max(north,south,inland);
 if(belt<=0)return y;
 const height=range(x,z);
 const far=Math.max(ease(893,1390,x),ease(1020,1510,Math.abs(z)));
 const ridge=ease(31,121,height);
 // Narrow streams survive the shoulder grade without cutting all the way
 // through a bearing. Out in the next watershed the DEM takes over in full.
 const shoulder=ease(50,136,y);
 const rise=height-y;
 const natural=rise>0?Math.min(rise,8+46*shoulder):Math.max(rise,-13-26*shoulder);
 const cut=mix(natural*.73,rise,far);
 const joint=x*.61+z*.792;
 const plane=.792*x-.61*z;
 const bed=relief((joint+y*.27)/127,(plane+y*.72)/94);
 const blocks=relief((plane-.32*y)/64,(joint+.55*y)/51);
 const step=(5.2*bed+2.7*blocks)*ridge*(.32+.68*shoulder);
 const spread=ease(94,228,d)*ease(12,61,y);
 const valley=channels(x,z)*ease(59,108,y)*ease(94,130,d);
 return y+support*belt*(spread*(cut+step)+valley);
}

// The shore here is a submerged side valley. Keep the mouth and the working
// quay, then climb in separate spurs behind it. The measured surface supplies
// the ridge saddles; narrow discontinuous scarps follow the local dip.
export function foceSandstone(x,z,y){
 if(x< -415||x> -44||z< -882||z> -509||y< -8)return y;
 const reach=ease(-415,-314,x)*(1-ease(-154,-44,x))*ease(-882,-727,z);
 if(!reach)return y;
 const west=inlet(x,z);
 const arch=ease(-340,-226,x)*(1-ease(-151,-75,x));
 const toe=-547+22*arch+10*ease(-253,-333,x);
 const seam=relief((x+.38*z+21)/77,(-z+.13*x+36)/51);
 const rib=relief((x-.29*z)/114,(z+x*.28)/73);
 const slope=toe-z+5.6*seam+7.7*rib;
 const front=ease(-19,78,slope);
 const shoulder=ease(-9,28,slope);
 const top=west*.67-4+4.8*rib+2.1*seam;
 const stream=x+127+(z+605)*.32-5.7*rib;
 const cut=(1-ease(1,23,Math.abs(stream)))*ease(-684,-621,z)*(1-ease(-569,-542,z));
 const target=6+shoulder*(top*.36)+front*(top*.64-6)-16*cut;
 const band=ease(-8,18,y)*ease(-18,5,slope);
 return mix(y,target,.88*reach*band);
}

export function mescoSandstone(x,z,y){
 if(x< -648||x> -196||z<660||z>1116||y< -6)return y;
 const reach=ease(-648,-482,x)*(1-ease(-267,-196,x))*
  ease(660,767,z)*(1-ease(946,1116,z));
 const face=ease(-6,24,y);
 if(!reach||!face)return y;
 const score=relief((x+.14*z)/76,(z-.53*x)/42);
 const cut=relief((x-.22*z)/43,(z+.31*x)/106);
 const rib=mesco(x,z)+2.25*score+1.59*cut;
 const altitude=Math.max(.48*y,rib);
 return mix(y,altitude,.94*reach*face);
}

// A narrow cut in the original coast must not extrude through the new
// relief when a high survey sample abuts an inlet. First cap the rise in
// both directions, then remove isolated single-cell points. The strand and
// the guarded front edge of the road-facing headland are kept fixed.
export function settleCape(p,width,height,step,sea,levante){
 const last=width*height-width-1,limit=step*1.45;
 const first=levante?677:-972,end=levante?1160:-508;
 for(const stride of [1,-1]){
  for(let i=stride>0?width+1:last;i>width&&i<=last;i+=stride){
   const k=3*i+1;
   if(p[k+1]<first||p[k+1]>end||p[k]<=sea+6||i%width===0||i%width===width-1)continue;
   const reach=ease(first,first+77,p[k+1])*(1-ease(end-42,end,p[k+1]));
   const slope=Math.min(p[k-stride*3],p[k-stride*3*width])+limit;
   p[k]=mix(p[k],Math.min(p[k],Math.max(sea+6,slope)),reach);
  }
 }
 const bed=p.slice();
 for(let i=width+1;i<=last;i++){
  const k=3*i+1;
  if(p[k+1]<first||p[k+1]>end||p[k]<=sea+6||i%width===0||i%width===width-1)continue;
  const reach=ease(first,first+77,p[k+1])*(1-ease(end-42,end,p[k+1]));
  const adjacent=.25*(bed[k-3]+bed[k+3]+bed[k-width*3]+bed[k+width*3]);
  const residual=adjacent-p[k];
  const filter=.21+.59*ease(.17,.74,Math.abs(residual)/step);
  p[k]=Math.max(sea+6,p[k]+reach*filter*residual);
 }
}
