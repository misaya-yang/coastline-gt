import {mesaRunoff} from './drainage.mjs';

// The real east plateau rises 300 m above the fictional back straight.
// Cut a broad relief basin rather than carving a narrow slot with two
// identical steep banks. Only the return loop uses this game datum.
// Preserve the heights on the road, the drainage ditch and the west rim.
const clamp=t=>Math.min(1,Math.max(0,t));
function step(a,b,x){const f=clamp((x-a)/(b-a));return f*f*(3-2*f);}

export function returnBasin(track,survey){
 const knots=[];
 for(let s=680;s<=2200;s+=30){
  const {x,z,y}=track.sample(s);
  // A wider sunlit basin alternates with the narrow north and south throats.
  const apron=10+24*step(1490,1630,s)*(1-step(1700,1790,s))+
    27*step(830,940,s)*(1-step(985,1080,s));
  knots.push({x,z,shift:Math.max(0,survey(x,z)-y-apron)});
 }
 const edgeX=-228,edgeZ=-810,stepM=8,cols=128,rows=157;
 const offset=new Float32Array(cols*rows);
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const x=edgeX+i*stepM,z=edgeZ+j*stepM;
  let num=0,den=0,dMin=Infinity;
  for(const q of knots){
   const d=(x-q.x)**2+(z-q.z)**2;
   dMin=Math.min(dMin,d);
   const w=1/(d+2050)**2.2;
   den+=w;num+=w*q.shift;
  }
  const lip=-155-71*(1-step(-275,-120,z))+18*step(170,330,z);
  const flank=step(lip,lip+99,x)*(1-step(340,415,z))*step(-806,-551,z)*(1-step(450,770,x));
  const mouth=1-step(93,420,Math.sqrt(dMin));
  offset[j*cols+i]=num/den*flank*mouth;
 }
 return (x,z,altitude)=>{
  if(x<=edgeX||z<=edgeZ||x>=edgeX+(cols-1)*stepM||z>=edgeZ+(rows-1)*stepM)return altitude;
  const u=(x-edgeX)/stepM,v=(z-edgeZ)/stepM,i=Math.floor(u),j=Math.floor(v),k=j*cols+i;
  const f=u-i,g=v-j;
  const lowering=(1-g)*(offset[k]*(1-f)+offset[k+1]*f)+g*(offset[k+cols]*(1-f)+offset[k+cols+1]*f);
  if(lowering<.001)return altitude;
  const lowered=altitude-lowering;
  // The western gullies already cut to the valley floor. Keep the existing
  // stream bed there while tapering the edge of the raised terrace.
  const floor=Math.min(altitude,2+.12*Math.max(0,-z-155));
  return Math.min(altitude,.5*(lowered+floor+Math.hypot(lowered-floor,7.)));
 };
}

// Between two successive legs, a nearest-road excavation produces an
// artificial knife edge where the closest station abruptly changes. Relax
// loose spoil towards the lower of the two faces. Spacing differs by axis.
// Stay outside the shoulder and away from the surveyed sandstone scarps.
export function settleDivide(xs,zs,height,distance){
 const width=xs.length;
 const x0=xs.findIndex(x=>x>=-39),x1=xs.findIndex(x=>x>=83);
 const z0=zs.findIndex(z=>z>=75),z1=zs.findIndex(z=>z>=209);
 if(x0<1||z0<1||x1<=x0||z1<=z0)return;
 const count=(x1-x0)*(z1-z0),weight=new Float32Array(count),slope=new Float32Array(count);
 const next=new Float32Array(count);
 for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
  const x=xs[i],z=zs[j],k=i-x0+(j-z0)*(x1-x0);
  const apron=step(-39,-12,x)*(1-step(53,83,x))*step(75,111,z)*(1-step(169,209,z));
  weight[k]=apron*step(20.8,26.5,distance[i+j*width]);
  slope[k]=.74+.11*Math.sin(.17*x-.06*z)+.065*Math.sin(.18*z+.12*x);
 }
 for(let pass=0;pass<12;pass++){
  let k=0;
  for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++,k++){
   const p=i+j*width;
   if(!weight[k]){next[k]=height[p];continue;}
   const r=slope[k],a=height[p-1],b=height[p+1],c=height[p-width],d=height[p+width];
   const wall=Math.min(a+r*(xs[i]-xs[i-1]),b+r*(xs[i+1]-xs[i]),
                      c+r*(zs[j]-zs[j-1]),d+r*(zs[j+1]-zs[j]));
   // Carry part of the spoil down into fissures without flattening the
   // broad forms. The small diffusion term rounds only the crest.
   const fill=.24*((a+b+c+d)*.25-height[p]);
   const collapse=.72*Math.max(0,height[p]-wall);
   next[k]=height[p]+weight[k]*(fill-collapse);
  }
  for(let j=z0;j<z1;j++){
   const start=(j-z0)*(x1-x0);
   height.set(next.subarray(start,start+x1-x0),j*width+x0);
  }
 }
}

// Resistant beds retain a shallow upper bench. Steeper risers and softer
// recesses follow the regional dip, with different thickness at each bed.
const bedLimits=[-100,-40,-14,-1.5,7.2,18.0,22.6,34.7,41.4,55.0,74.6,81.5,94.2,
  115.7,127.1,143.9,150.2,175.8,191.2,200,218.9,249.1,265.4,300,370,440,530];
function terrace(level,cement){
 let i=1;
 while(i<bedLimits.length-1&&level>bedLimits[i])i++;
 const lo=bedLimits[i-1],span=bedLimits[i]-lo,t=clamp((level-lo)/span);
 const rise=step(.23+.12*cement,.74-.08*cement,t);
 const hard=.58+.22*Math.sin(i*7.3482)+.16*cement;
 return (rise-t)*Math.min(19,span)*hard;
}

// Several broad shaly fans have identifiable feeder gullies. Follow the dip
// from the head of each fan and open into gravel at the foot of the slope.
const feederGullies=[
 [-162,-429,-134,-386,-4.8,6.7,4.8],[-107,-436,-81,-381,4.2,7.7,5.9],
 [-65,-443,-46,-381,-3.2,8.2,6.8],[-21,-424,-28,-385,4.4,5.5,3.5],
 [-520,-167,-499,-277,-6.0,13.0,6.0],[-603,-107,-548,-290,9.3,14.5,7.5],
 [-496,-145,-459,-223,4.5,9.7,4.7],[-556,-159,-538,-281,-6.5,10.0,5.4]
];
function gullyDepth(x,z){
 let depth=0;
 for(const [x0,z0,x1,z1,bend,width,deep] of feederGullies){
  const t=(z-z0)/(z1-z0);
  if(t<=0||t>=1||x<Math.min(x0,x1)-width-10||x>Math.max(x0,x1)+width+10)continue;
  const axis=x0+(x1-x0)*t+bend*Math.sin(Math.PI*t);
  const r=Math.abs(x-axis)/(width*(.64+.57*t));
  depth=Math.max(depth,deep*(1-step(.15,1,r))*step(0,.25,t)*(1-step(.76,1,t)));
 }
 return depth;
}

function limitIsolatedPinnacles(xs,zs,surface,distance){
 const width=xs.length;
 const i0=xs.findIndex(x=>x>-58),i1=xs.findIndex(x=>x>202);
 const j0=zs.findIndex(z=>z>-461),j1=zs.findIndex(z=>z>-148);
 if(i0<0||i1<=i0||j0<0||j1<=j0)return;
 const w=i1-i0,h=j1-j0,dx=xs.subarray(i0,i1),dz=zs.subarray(j0,j1);
 let values=new Float32Array(w*h);
 for(let j=0;j<h;j++)values.set(surface.subarray(i0+(j+j0)*width,i1+(j+j0)*width),j*w);
 let other=new Float32Array(values.length);
 // A six-metre support footprint preserves ledges and removes the single
 // triangular tips that arise when a sharp crest crosses a DEM tile.
 for(const select of [Math.min,Math.max]){
  for(const vertical of [false,true]){
   const axis=vertical?dz:dx,stride=vertical?w:1;
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=i+j*w,a=vertical?j:i;
    let value=values[k];
    for(let q=a-1;q>=0&&axis[a]-axis[q]<5.6;q--)value=select(value,values[k+(q-a)*stride]);
    for(let q=a+1;q<axis.length&&axis[q]-axis[a]<5.6;q++)value=select(value,values[k+(q-a)*stride]);
    other[k]=value;
   }
   [values,other]=[other,values];
  }
 }
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=i+i0+(j+j0)*width,x=dx[i],z=dz[j];
  const fade=step(-58,-28,x)*(1-step(174,199,x))*step(-458,-428,z)*(1-step(-179,-151,z))*step(19.6,31,distance[k]);
  if(!fade)continue;
  const excess=surface[k]-values[i+j*w];
  surface[k]-=fade*Math.max(0,excess-.74)*step(1.2,4.8,excess);
 }
}

export function weatherReturn(xs,zs,heights,distances,survey){
 const stride=xs.length,a=xs.findIndex(x=>x>=-780),b=xs.findIndex(x=>x>657);
 const c=zs.findIndex(z=>z>=-846),d=zs.findIndex(z=>z>332);
 if(a<4||b<=a||c<4||d<=c)return;
 const width=b-a,rows=d-c,size=width*rows;
 const surface=new Float32Array(size),strength=new Float32Array(size),score=new Float32Array(size);
 for(let j=c;j<d;j++)for(let i=a;i<b;i++){
  const x=xs[i],z=zs[j],k=i+j*stride,m=i-a+(j-c)*width,alt=heights[k],clearance=distances[k];
  surface[m]=alt;
  if(clearance<19.6||alt<11)continue;
  const returnFootprint=step(-430,-198,x)*(1-step(429,651,x))*
        step(-840,-649,z)*(1-step(263,330,z));
  const innerDivide=step(-36,-12,x)*(1-step(51,92,x))*step(76,111,z)*(1-step(170,210,z));
  const badlands=step(-777,-625,x)*(1-step(-406,-351,x))*step(-425,-312,z)*(1-step(-27,104,z))*step(19,36,alt);
  if((returnFootprint<.003&&badlands<.003)||innerDivide>.97)continue;
  const raw=survey(x,z);
  const rebuilt=step(13,69,raw-alt);
  const mask=Math.max(returnFootprint*rebuilt,.78*badlands)*(1-innerDivide)*step(19.6,28,clearance);
  if(mask<.003)continue;
  const gx=(heights[k+2]-heights[k-2])/(xs[i+2]-xs[i-2]);
  const gz=(heights[k+2*stride]-heights[k-2*stride])/(zs[j+2]-zs[j-2]);
  const grade=Math.hypot(gx,gz);
  if(grade<.15)continue;
  const tx=-gz/grade,tz=gx/grade;
  const lo=survey(x-tx*8.4,z-tz*8.4),hi=survey(x+tx*8.4,z+tz*8.4);
  const spur=raw-(lo+hi)*.5;
  const crest=heights[k]-.25*(heights[k-3]+heights[k+3]+heights[k-3*stride]+heights[k+3*stride]);
  const bedding=alt+.168*x+.114*z+1.42*Math.sin(.019*x-.024*z)+.69*Math.sin(.047*z+.033*x);
  const lens=.51+.32*Math.sin(x*.018+z*.013)+.13*Math.sin(x*.063-z*.049);
  const expose=step(.28,1.06,grade)*(1-.35*step(2.95,4.2,grade));
  const age=.49+.51*step(12,37,alt);
  // Concentrate the main rock ribs on measured headlands. Opposite sides of
  // a concave wash agree on its position regardless of the road's tangent.
  const headland=3.6*Math.tanh(spur*.38)+1.5*Math.tanh(crest*.55);
  const facet=step(.12,.9,Math.abs(spur))*Math.tanh((hi-lo)*.17);
  const rock=survey.returnCorrection?.(x,z)??0;
  const bank=1-step(34,69,clearance);
  // At the original grade cut, a lower resistant bench interrupts the long
  // even bank. Fissures in the survey remain the weakest parts of that bench.
  const benchLevel=bedding*.94+1.5*spur;
  const lowerBench=bank*step(.29,.85,grade)*terrace(benchLevel+8.,lens)*.64;
  const thinBedded=terrace(1.34*bedding+12.4,lens)*.45*badlands;
  surface[m]+=mask*(age*((terrace(bedding,lens)+thinBedded)*expose+headland*.91+facet*.75+rock*.70+lowerBench)-gullyDepth(x,z));
  strength[m]=mask*step(.19,.90,grade)*(.72+.28*age);
  score[m]=step(-.38,3.5,-spur);
 }
 const grid={x:xs.subarray(a,b),z:zs.subarray(c,d)};
 const {area,grade}=mesaRunoff(width,rows,1,surface,grid);
 const incision=new Float32Array(size);
 for(let m=0;m<size;m++){
  if(!strength[m])continue;
  // Shallow washes enter the valley as paired ribs, then coalesce into
  // confined gulches. The distribution follows uphill contributing area.
  const catchment=step(51,1250,area[m]);
  incision[m]=strength[m]*(3.8*score[m]+(5.4+2.5*score[m])*catchment)*
    step(.16,.57,grade[m])*(1-.61*step(1.84,3.3,grade[m]));
 }
 for(let j=1;j<rows-1;j++)for(let i=1;i<width-1;i++){
  const m=i+j*width;
  if(!strength[m])continue;
  const k=i+a+(j+c)*stride;
  const banks=incision[m-1]+incision[m+1]+incision[m-width]+incision[m+width];
  const fan=incision[m-width-1]+incision[m-width+1]+incision[m+width-1]+incision[m+width+1];
  heights[k]=surface[m]-.51*incision[m]-.102*banks-.021*fan;
 }
 limitIsolatedPinnacles(xs,zs,heights,distances);
}
