// Ginestre's irregular survey grid includes closely spaced knots at the
// road bench. Count catchment area in square metres so the result doesn't
// change colour at a transition from the close grid to the outer ridges.
export function cornicheRunoff(xs,zs,positions,setback){
 const nx=xs.length,nz=zs.length,count=nx*nz;
 const lower=new Int32Array(count).fill(-1);
 const feeds=new Uint8Array(count),queue=new Int32Array(count);
 const area=new Float32Array(count);
 const result=new Uint8Array(2*count);
 const height=k=>positions[3*k+1];
 const sat=v=>Math.max(0,Math.min(1,v));
 for(let j=1;j<nz-1;j++)for(let i=1;i<nx-1;i++){
  const k=i+nx*j,y=height(k);
  if(y<0||setback[k]<10)continue;
  area[k]=.25*(xs[i+1]-xs[i-1])*(zs[j+1]-zs[j-1]);
  let drop=0,exit=-1;
  for(let r=-1;r<=1;r++)for(let c=-1;c<=1;c++)if(r||c){
   const n=k+r*nx+c,dy=y-height(n);
   if(dy<=0)continue;
   const dx=xs[i+c]-xs[i],dz=zs[j+r]-zs[j];
   const grade=dy*dy/(dx*dx+dz*dz);
   if(grade>drop){drop=grade;exit=n;}
  }
  // An embankment ditch intercepts flow before it reaches the opposite
  // slope. Strictly descending edges make this an acyclic graph.
  if(exit>=0&&setback[exit]>=10){lower[k]=exit;feeds[exit]++;}
 }
 let tail=0;
 for(let k=0;k<count;k++)if(!feeds[k]&&area[k]>0)queue[tail++]=k;
 for(let h=0;h<tail;h++){
  const k=queue[h],dest=lower[k];
  if(dest<0)continue;
  area[dest]+=area[k];
  if(--feeds[dest]===0)queue[tail++]=dest;
 }
 // Symmetric horizons distinguish recessed couloirs from exposed ribs.
 // A flat tilted slab has zero curvature, even on the oblique grid.
 for(let j=3;j<nz-3;j++)for(let i=3;i<nx-3;i++){
  const k=i+nx*j,y=height(k);
  if(y<0||setback[k]<10)continue;
  const cover=sat((setback[k]-10)/23)*sat(y/15);
  const dx=xs[i]-xs[i-3],dz=zs[j]-zs[j-3];
  const slopeX=(height(k-3)-y)/dx+(height(k+3)-y)/(xs[i+3]-xs[i]);
  const slopeZ=(height(k-3*nx)-y)/dz+(height(k+3*nx)-y)/(zs[j+3]-zs[j]);
  const hollow=sat(.62*(slopeX+slopeZ));
  const upstream=Math.max(0,area[k]-.25*(xs[i+1]-xs[i-1])*(zs[j+1]-zs[j-1]));
  result[2*k]=Math.round(255*cover*sat(Math.log1p(upstream/410)/2.94));
  result[2*k+1]=Math.round(255*cover*hollow);
 }
 return result;
}
