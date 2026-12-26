import {sculptAprons} from './aprons.mjs';

// Redistribute run-off on the measured rock after the road cut. Nonuniform
// sampling outside the inner field requires metric distances, not cell counts.
const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
export function weatherBeds(axis,bed,distance){
 const n=axis.length,total=n*n,fall=new Float32Array(total),flow=new Float32Array(total);
 const order=new Uint32Array(total);
 for(let i=0;i<total;i++)order[i]=i;
 order.sort((a,b)=>bed[b]-bed[a]);
 const lower=new Int32Array(8),slope=new Float64Array(8);
 for(const k of order){
  const x=k%n,z=(k/n)|0;
  if(!x||x===n-1||!z||z===n-1)continue;
  const across=.5*(axis[x+1]-axis[x-1]),along=.5*(axis[z+1]-axis[z-1]);
  flow[k]+=Math.min(100,across*along);
  let sum=0,down=0;
  for(const [u,v] of dirs){
   const j=k+u+v*n;
   if(bed[j]>=bed[k])continue;
   const dx=axis[x+u]-axis[x],dz=axis[z+v]-axis[z];
   const grade=(bed[k]-bed[j])/Math.sqrt(dx*dx+dz*dz);
   fall[k]=Math.max(grade,fall[k]);
   const weight=grade*grade*grade*grade;
   lower[down]=j;slope[down++]=weight;sum+=weight;
  }
  for(let i=0;i<down;i++)flow[lower[i]]+=flow[k]*slope[i]/sum;
 }
 const cut=new Float32Array(total),channels=new Uint8Array(total*2);
 const smooth=(a,b,x)=>{const q=Math.min(1,Math.max(0,(x-a)/(b-a)));return q*q*(3-2*q);};
 for(let i=1;i<n-1;i++)for(let j=1;j<n-1;j++){
  const k=i+j*n,extent=Math.max(Math.abs(axis[i]),Math.abs(axis[j]));
  // The east, south and north headwaters are beyond the original central
  // window. Resolve their converging gullies at survey pitch, tapering
  // where the outer grid coarsens and the measured elevations end.
  const pitch=Math.max(axis[i+1]-axis[i-1],axis[j+1]-axis[j-1])*.5;
  const inside=(1-smooth(1010,1280,extent))*(1-smooth(8.5,21,pitch));
  const edge=smooth(24,62,distance[k])*inside;
  if(edge<=0)continue;
  const stream=smooth(125,1840,flow[k])*.56+smooth(58,420,flow[k])*.44;
  const slope=smooth(.05,.58,fall[k]);
  const neighbouring=(flow[k-1]+flow[k+1]+flow[k-n]+flow[k+n])*.25;
  const focus=.44+.56*smooth(1,2.85,flow[k]/Math.max(1,neighbouring));
  const notch=stream*focus*edge;
  const fan=smooth(450,2800,flow[k])*(1-smooth(.05,.38,fall[k]))*edge;
  channels[k*2]=Math.round(Math.min(1,notch)*255);
  channels[k*2+1]=Math.round(fan*255);
  const escarpment=smooth(85,136,distance[k])*smooth(.19,.76,fall[k]);
  // Drainage trees are already in world space. Broader cuts develop only
  // on exposed steep, distant faces. The road datum remains untouched.
  const embayment=stream*smooth(.18,.72,focus)*edge*escarpment;
  cut[k]=notch*(.42+4.83*slope)+embayment*4.36-fan*.32;
 }
 sculptAprons(axis,distance,cut,channels);
 // A channel is narrowest in resistant sandstone, with softer banks
 // broadening towards the foot. Preserve the original shoulder exactly.
 for(let i=1;i<n-1;i++)for(let j=1;j<n-1;j++){
  const k=i+j*n;
  if(distance[k]<=24)continue;
  bed[k]-=.75*cut[k]+.0625*(cut[k-1]+cut[k+1]+cut[k-n]+cut[k+n]);
 }
 return channels;
}
