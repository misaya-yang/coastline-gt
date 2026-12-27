// World-space survey with a road bench. Only the engineered cut follows the
// course. Small gullies on the mudstone follow the measured fall lines.
import {returnBasin,settleDivide,weatherReturn} from './return-basin.mjs';
import {mountMesaField} from './field-lod.mjs';
import {exposeSouthCut} from './south-cut.mjs';

const sat=x=>Math.max(0,Math.min(1,x));
function smooth(a,b,x){
 const t=sat((x-a)/(b-a));
 return t*t*(3-2*t);
}

// Index 6 m chords over the road's zone of influence. Far survey tiles never
// walk the entire route, even on long sight lines across the valley.
function roadIndex(track){
 const bins=new Map(),cell=36,reach=127;
 const n=Math.ceil(track.length/6),ds=track.length/n;
 for(let j=0;j<n;j++){
  const a=track.sample(j*ds),b=track.sample((j+1)*ds);
  const dx=b.x-a.x,dz=b.z-a.z;
  const seg={a,dx,dz,dy:b.y-a.y,scale:1/(dx*dx+dz*dz),s:ds*j};
  for(let row=Math.floor((a.z-reach)/cell);row<=Math.floor((a.z+reach)/cell);row++){
   for(let col=Math.floor((a.x-reach)/cell);col<=Math.floor((a.x+reach)/cell);col++){
    const key=row*8192+col;
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(seg);
   }
  }
 }
 return (x,z)=>{
  const bucket=bins.get(Math.floor(z/cell)*8192+Math.floor(x/cell));
  if(!bucket)return null;
  let best=121*121,q=null,f=0;
  for(let k=0;k<bucket.length;k++){
   const p=bucket[k],ax=x-p.a.x,az=z-p.a.z;
   const t=sat((p.dx*ax+p.dz*az)*p.scale);
   const d=(ax-t*p.dx)**2+(az-t*p.dz)**2;
   if(d<best){best=d;q=p;f=t;}
  }
  return q?{d:Math.sqrt(best),y:q.a.y+q.dy*f,s:q.s+ds*f}:null;
 };
}

function axis(start,steps){
 const out=[start];
 for(const [stop,stride] of steps){
  const count=Math.ceil((stop-start)/stride);
  for(let k=1;k<=count;k++)out.push(start+(stop-start)*k/count);
  start=stop;
 }
 return new Float32Array(out);
}
function refineMeasuredAxis(values,windows){
 const samples=[values[0]];
 for(let i=1;i<values.length;i++){
  const left=values[i-1],right=values[i],middle=(left+right)*.5;
  if(windows.some(([lo,hi,maxStep=6])=>middle>=lo&&middle<=hi&&right-left>maxStep))samples.push(middle);
  samples.push(right);
 }
 return new Float32Array(samples);
}

// The eastern return passes below the bedding at the mouth of Fruita's canyon.
// Recover the measured cliff behind the engineered apron where the wide grade
// had spread the rise from the rock toe almost to the top of the plateau.
function eastRim(x,z,road,measured,graded,correction){
 if(x<=-52||x>=180||z<=382||z>=500||road.d<=35||measured<=graded)return graded;
 const footprint=smooth(-52,-24,x)*(1-smooth(108,180,x))*
  smooth(382,412,z)*(1-smooth(466,500,z));
 const exposure=smooth(45,110,measured-road.y)*smooth(35,57,road.d);
 const wall=measured+(correction?.(x,z)??0);
 return graded+Math.max(0,wall-graded)*footprint*exposure;
}
function cellIndex(a,p){
 let i=0,j=a.length-1;
 while(j>i+1){const k=(i+j)>>1;if(p<a[k])j=k;else i=k;}
 return i;
}

// One sweep of the elevation field from the sun. Propagate the occulting
// skyline across columns in world metres, interpolating the up-sun crossing.
// This handles kilometre-long shadows outside the vehicle's local depth map.
function sunlight(xs,zs,heights,dir){
 const cols=xs.length,rows=zs.length,n=heights.length;
 const cover=new Uint8Array(n*2),horizon=new Float32Array(n);
 const side=dir.x<0?1:-1;
 for(let i=0;i<cols;i++){
  const col=side===1?i:cols-1-i;
  const delta=i?xs[col-side]-xs[col]:0;
  const rise=delta*dir.y/dir.x,shift=delta*dir.z/dir.x;
  for(let row=0;row<rows;row++){
   const p=row*cols+col,y=heights[p],z=zs[row]+shift;
   let block=y-1;
   if(i&&z>=zs[0]&&z<=zs[rows-1]){
    const r=cellIndex(zs,z),a=r*cols+col-side,t=(z-zs[r])/(zs[r+1]-zs[r]);
    block=horizon[a]+(horizon[a+cols]-horizon[a])*t-rise;
   }
   horizon[p]=Math.max(y,block);
   cover[2*p+1]=Math.round(255*(1-.985*smooth(.07,1.25,block-y)));
   // Occluded solid angle of the sky along orthogonal terrain profiles.
   let obscured=0;
   for(let b=0;b<4;b++){
    const vertical=b>1,axis=vertical?zs:xs,j=vertical?row:col,sign=b&1?-1:1;
    let slope=0;
    for(let s=1;s<=81;s*=3){
     const k=j+s*sign;
     if(k<0||k>=axis.length)break;
     const h=heights[p+(vertical?cols:1)*s*sign]-y;
     if(h>0)slope=Math.max(slope,h/Math.abs(axis[k]-axis[j]));
    }
    obscured+=slope*slope/(1+slope*slope);
   }
   cover[2*p]=Math.round(255*Math.max(.28,1-obscured*.245));
  }
 }
 return {cover,horizon};
}

export function buildField(T,track,survey,dir,cuts,{low=false}={}){
 const near=roadIndex(track);
 const lower=returnBasin(track,survey);

 function bench(r,elevation){
  const run=r.d,base=r.y-.55,fall=elevation-base;
  const length=Math.min(102,15+.77*Math.abs(fall)+5*Math.sin(.021*r.s)**2);
  return base-.22*smooth(8.65,10.8,run)*(1-smooth(11,16,run))+fall*smooth(9.7,10+length,run);
 }
 for(const cut of cuts){
  const reach=cut.span*(cut.type===1?.25:.15);
  const x=cut.x+cut.sin*reach,z=cut.z+cut.cos*reach;
  const r=near(x,z),base=bench(r,lower(x,z,survey(x,z)));
  cut.floor=base-cut.span*(cut.type===1?.132:.089);
 }
 // Subdivide the sampled outer ridges towards the survey's own cell spacing.
 // Keep every original axis point near the engineered road and switchbacks.
 const xs=refineMeasuredAxis(axis(-2300,[[-1040,9],[-500,4],[-365,1.6],[-208,.75],
  [365,1.85],[780,4],[1800,9]]),[[-1980,-1040],[780,1450]]);
 const zs=refineMeasuredAxis(axis(-1200,[[-480,8],[-235,2],[447,1.12],[880,3],
  [1930,5.5],[3500,11]]),[[419,493,.75],[1930,3040]]);
 const cols=xs.length,rows=zs.length,size=cols*rows;
 const heights=new Float32Array(size),distances=new Float32Array(size);
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const k=j*cols+i,x=xs[i],z=zs[j],r=near(x,z);
  const measured=survey(x,z);
  let y=lower(x,z,measured);
  if(r){
   // Draining ditch behind the guardrail, then the old alluvial surface.
   // The wider return grade keeps the unmodified road clear of rock walls.
   const run=r.d,shoulder=smooth(8.65,10.8,run),fall=y-r.y;
   const graded=bench(r,measured);
   const west=eastRim(x,z,r,measured,graded,survey.rimCorrection);
   if(y===measured)y=west;
   else{
    // Past the shoulder the scree follows rockfall and wash slopes, not
    // a second, constant-distance copy of the road. Retain survey gullies.
    // On the plateau the difference between the former survey datum
    // and the lowered basin is large. Retaining the old bench up to
    // 20 m leaves a wall of spoil following every bend of the road.
    const onReturn=smooth(1220,1340,r.s)*(1.-smooth(2070,2190,r.s));
    const mass=.42*Math.sin(x*.074+z*.034)+.32*Math.sin(.096*z-.108*x)
       +.26*Math.tanh((survey(x+6,z-4)-survey(x-6,z+4))*.15);
    const cut=onReturn*smooth(13.,65.,measured-y);
    const apronStart=20.8-cut*(9.6-1.12*mass);
    const toe=smooth(apronStart,30.-cut*(10.3-5.6*mass),run);
    const apron=bench(r,y);
    const breaks=survey(x+9,z-5)+survey(x-9,z+5)-2*measured;
    const drainage=Math.tanh(.23*breaks);
    const reach=smooth(7.,75.,measured-y)*smooth(20.8,36.,run)*(1.-smooth(61.,122.,run));
    const wall=.43*Math.sin(.096*x-.044*z)+.46*Math.sin(.067*z+.027*x)+.27*Math.sin(.26*z-.158*x);
    const blocks=Math.min(1.,Math.abs(apron-r.y)/14.);
    const ledge=(3.7*wall-5.6*drainage)*(.39+.61*blocks);
    y=west+(apron-west)*toe+reach*ledge;
    if(cut>0&&run>12.){
     const foot=smooth(12.,22.,run)*(1.-smooth(36.,60.,run))*cut;
     const gouge=(survey(x-.9,z+2.67)+survey(x+.9,z-2.67)-2*measured);
     const talus=2.35*mass-.91*Math.tanh(.65*gouge)-1.94*Math.max(0,drainage);
     y+=foot*talus;
    }
   }
   if(shoulder>0&&run<112){
    const fringe=shoulder*(1-smooth(29,64,run));
    const sample=survey(x+7,z+3)-survey(x+6,z+4);
    y+=fringe*(.18*Math.tanh(sample)+.12*Math.sin(.93*z+.73*x)*Math.cos(1.19*x-.363*z));
    // Grade breaks and runnels in the engineered embankment. Keep the
    // shoulder fixed and let the local survey steer runoff around hard beds.
    if(run>25&&fall>8){
     const band=smooth(25,36,run)*(1-smooth(60,101,run))*smooth(8,40,fall);
     const level=y+.168*x+.114*z;
     const ledge=Math.tanh(3.1*Math.sin(.72*level+.77*Math.sin(.17*level)));
     const channel=survey(x+2.7,z-1.4)+survey(x-2.7,z+1.4)-2*survey(x,z);
     const groove=Math.sin(.17*r.s+.27*Math.sin(.26*run)+.035*level)+.31*Math.sin(.43*r.s+.12*run);
     y+=band*(.36*ledge-.78*Math.tanh(channel*.62)-1.55*Math.exp(-groove*groove*9)+.17*Math.sin(.83*r.s+.27*run));
    }
    const bed=y;
    // Tie the backs of the exposed scans into the existing beds.
    for(const cut of cuts){
     if(cut.station>650&&cut.station<1320)continue;
     const dx=x-cut.x,dz=z-cut.z,L=cut.span;
     if(Math.abs(dx)>L*1.6||Math.abs(dz)>L*1.6)continue;
     const along=(dx*cut.cos-dz*cut.sin)/L,back=-(dx*cut.sin+dz*cut.cos)/L;
     if(back<-.31||back>1.42||Math.abs(along)>.87)continue;
     const u=sat(along+.5)*23,k=Math.min(22,Math.floor(u)),f=u-k;
     const {lip,roof}=cut.profile;
     const top=roof[k]+(roof[k+1]-roof[k])*f;
     const front=lip[k]+(lip[k+1]-lip[k])*f;
     const end=smooth(.31,.46,Math.abs(along));
     const flank=1-smooth(.46,.86,Math.abs(along)+.024*Math.sin(.41*x+.16*z));
     const edge=front*(.57+.28*end);
     const rise=smooth(-edge-.047,-edge+.16,back);
     const strength=rise*flank*(1.-smooth(.16,1.37,back));
     const cap=cut.floor+top*L*cut.vertical*(.89+.045*Math.cos(.69*z+.52*x));
     const toeStrength=cut.station>650?smooth(10.,16.,run):1;
     y=Math.max(y,bed+Math.max(0,cap-bed)*shoulder*strength*toeStrength);
    }
   }
  }
  distances[k]=r?.d??122;
  heights[k]=y;
 }
 settleDivide(xs,zs,heights,distances);
 weatherReturn(xs,zs,heights,distances,survey);
 exposeSouthCut(xs,zs,heights,distances,survey);
 // The road and scan seats stay fixed. Cut the actual DEM before computing
 // occlusion, far cast shadows and the height under loose blocks.
 const {apron}=survey;
 if(apron)for(let j=0;j<rows;j++){
  if(zs[j]<apron.z||zs[j]>=apron.z+apron.height)continue;
  for(let i=0;i<cols;i++){
   const k=j*cols+i;
   if(distances[k]>21)heights[k]+=apron.sample(xs[i],zs[j]);
  }
 }
 const {cover,horizon}=sunlight(xs,zs,heights,dir);
 function heightAt(data,x,z){
  const i=cellIndex(xs,x),j=cellIndex(zs,z),k=j*cols+i;
  const u=sat((x-xs[i])/(xs[i+1]-xs[i])),v=sat((z-zs[j])/(zs[j+1]-zs[j]));
  return u+v<=1?data[k]*(1-u-v)+u*data[k+1]+v*data[k+cols]:
    data[k+cols+1]*(u+v-1)+(1-v)*data[k+1]+(1-u)*data[k+cols];
 }
 const mounted=[];
 function mount(parent,material){
  mounted.push(mountMesaField(T,parent,material,{xs,zs,heights,distances,cover,low,start:track.sample(0)}));
 }
 function update(camera,pose){for(const updateField of mounted)updateField(camera,pose);}
 return {ground:(x,z)=>heightAt(heights,x,z),lightBoundary:(x,z)=>heightAt(horizon,x,z),near,mount,update,apron};
}
