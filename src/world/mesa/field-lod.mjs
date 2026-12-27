import {registerSurveyTile} from '../../render/reflector-terrain.mjs';
// Each tile keeps all original edge samples. Coarse cells meeting those edges
// are split into fans so neighbouring tiles can use independent step sizes.

function partitions(last){
 const count=Math.ceil(last/88);
 return Array.from({length:count+1},(_,i)=>Math.round(i*last/count));
}

function spans(lo,hi,stride){
 const values=[lo];
 for(let k=lo+stride;k<hi;k+=stride)values.push(k);
 values.push(hi);
 return values;
}

function topology(tile,stepX,stepZ,indexAt){
 const {left,right,top,bottom}=tile;
 const columns=spans(left,right,stepX),rows=spans(top,bottom,stepZ),indices=[];
 const at=(x,z)=>indexAt(x,z);
 for(let j=1;j<rows.length;j++)for(let i=1;i<columns.length;i++){
  const x=columns[i-1],X=columns[i],z=rows[j-1],Z=rows[j];
  const a=at(x,z),b=at(x,Z),c=at(X,z),d=at(X,Z);
  const north=z===top&&X-x>1,south=Z===bottom&&X-x>1;
  const west=x===left&&Z-z>1,east=X===right&&Z-z>1;
  // The diagonal through a double-boundary corner keeps each fan on one
  // triangle. The interior keeps the road's original low-to-high winding.
  if((north&&west)||(south&&east)){
   if(west)for(let k=z;k<Z;k++)indices.push(at(x,k),at(x,k+1),d);
   else if(south)for(let k=x;k<X;k++)indices.push(a,at(k,Z),at(k+1,Z));
   else indices.push(a,b,d);
   if(east)for(let k=Z;k>z;k--)indices.push(a,at(X,k),at(X,k-1));
   else if(north)for(let k=X;k>x;k--)indices.push(d,at(k,z),at(k-1,z));
   else indices.push(a,d,c);
  }else{
   if(west)for(let k=z;k<Z;k++)indices.push(at(x,k),at(x,k+1),c);
   else if(north)for(let k=X;k>x;k--)indices.push(b,at(k,z),at(k-1,z));
   else indices.push(a,b,c);
   if(east)for(let k=Z;k>z;k--)indices.push(b,at(X,k),at(X,k-1));
   else if(south)for(let k=x;k<X;k++)indices.push(c,at(k,Z),at(k+1,Z));
   else indices.push(c,b,d);
  }
 }
 return new Uint16Array(indices);
}

function approximation(tile,stepX,stepZ,xs,zs,h,limit){
 if(stepX===1&&stepZ===1)return 0;
 const columns=spans(tile.left,tile.right,stepX),rows=spans(tile.top,tile.bottom,stepZ);
 const width=xs.length;
 let error=0;
 for(let i=1;i<columns.length;i++)for(let j=1;j<rows.length;j++){
  const x=columns[i-1],X=columns[i],z=rows[j-1],Z=rows[j];
  const a=h[x+z*width],b=h[X+z*width],c=h[x+Z*width],d=h[X+Z*width];
  const dx=1/(xs[X]-xs[x]),dz=1/(zs[Z]-zs[z]);
  const flipped=X-x>1&&Z-z>1&&((x===tile.left&&z===tile.top)||(X===tile.right&&Z===tile.bottom));
  for(let t=z;t<=Z;t++)for(let s=x;s<=X;s++){
   const u=(xs[s]-xs[x])*dx,v=(zs[t]-zs[z])*dz;
   const estimate=flipped
    ? (v>=u?a+(c-a)*v+(d-c)*u:a+(b-a)*u+(d-b)*v)
    : (u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v));
   error=Math.max(error,Math.abs(h[s+t*width]-estimate));
   if(error>limit)return error;
  }
 }
 return error;
}

function chooseSteps(tile,xs,zs,heights,distances,budgets){
 const {left,right,top,bottom}=tile;
 const width=xs.length;
 let road=Infinity;
 for(let z=top;z<=bottom;z++)for(let x=left;x<=right;x++)road=Math.min(road,distances[z*width+x]);
 const base={x:1,z:1,error:0};
 if(road<30)return budgets.map(()=>base);
 const dx=(xs[right]-xs[left])/(right-left),dz=(zs[bottom]-zs[top])/(bottom-top);
 // Scan and plant roots remain closely aligned with the original rendered
 // grade. Outside their corridor let the measured local interpolation error
 // determine which axis has enough detail to thin further.
 const band=road<121?.022+.041*(road-30)/91:Infinity;
 const limits=budgets.map(v=>Math.min(v,band));
 const choices=budgets.map(()=>base);
 let x=1,z=1,error=0;
 while(x<16||z<16){
  if(z===16||(x<16&&x*dx<=z*dz))x*=2;
  else z*=2;
  error=Math.max(error,approximation(tile,x,z,xs,zs,heights,limits.at(-1)));
  if(error>limits.at(-1))break;
  const step={x,z,error};
  for(let j=0;j<limits.length;j++)if(error<=limits[j])choices[j]=step;
 }
 return choices;
}

function patches(tile){
 const {left,right,top,bottom}=tile;
 const cols=Math.ceil((right-left)/22),rows=Math.ceil((bottom-top)/22);
 const cells=[];
 for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)cells.push({
  left:left+Math.round(x*(right-left)/cols),right:left+Math.round((x+1)*(right-left)/cols),
  top:top+Math.round(z*(bottom-top)/rows),bottom:top+Math.round((z+1)*(bottom-top)/rows)
 });
 return cells;
}

export function mountMesaField(T,parent,material,{xs,zs,heights,distances,cover,low,start}){
 const columns=partitions(xs.length-1),rows=partitions(zs.length-1),cols=xs.length,tiles=[];
 const budgets=low?[.28,1.28,3.3,6.8,12.5]:[.18,.82,2.35,4.9,9.4];
 for(let j=1;j<rows.length;j++)for(let i=1;i<columns.length;i++){
  const left=columns[i-1],right=columns[i],top=rows[j-1],bottom=rows[j];
  let lo=Infinity,hi=-Infinity;
  for(let z=top;z<=bottom;z++)for(let x=left;x<=right;x++){
   const k=z*cols+x;
   lo=Math.min(lo,heights[k]);hi=Math.max(hi,heights[k]);
  }
  const tile={left,right,top,bottom};
  const cells=patches(tile),steps=cells.map(cell=>chooseSteps(cell,xs,zs,heights,distances,budgets));
  const levels=[];
  const vacant=65535,local=new Uint16Array((right-left+1)*(bottom-top+1)).fill(vacant);
  let points=[];
  const indexAt=(x,z)=>{
   const k=(z-top)*(right-left+1)+x-left;
   if(local[k]===vacant){local[k]=points.length;points.push(z*cols+x);}
   return local[k];
  };
  for(let j=0;j<budgets.length;j++){
   if(j&&steps.every(choice=>choice[j]===choice[j-1]))continue;
   levels.push({error:budgets[j],id:j});
  }
  function indices(level){
   if(level.attribute)return level.attribute;
   const arrays=cells.map((cell,i)=>{
    const step=steps[i][level.id];
    return topology(cell,step.x,step.z,indexAt);
   });
   const indices=new Uint16Array(arrays.reduce((total,a)=>total+a.length,0));
   let offset=0;
   for(const array of arrays){indices.set(array,offset);offset+=array.length;}
   return level.attribute=new T.BufferAttribute(indices,1);
  }
  // The coarser levels are subsets of the same sample lattice. Only prepare
  // their index arrays when visible at the chosen distance.
  const baseIndex=indices(levels[0]);
  // Use a quarter stride for the 192px reflection faces. Build it while
  // the lattice is available and keep every boundary sample, even where
  // the camera's own adaptive topology uses a different interior stride.
  const reflected=!low&&baseIndex.count>5000?new T.BufferAttribute(topology(tile,4,4,indexAt),1):null;
  const pos=new Float32Array(points.length*3),norm=new Int16Array(points.length*3);
  const range=new Uint8Array(points.length),light=new Uint8Array(points.length*2);
  for(let p=0;p<points.length;p++){
   const k=points[p],x=k%cols,z=Math.floor(k/cols);
   const a=Math.max(0,x-1),b=Math.min(cols-1,x+1),c=Math.max(0,z-1),d=Math.min(zs.length-1,z+1);
   const dx=(heights[z*cols+b]-heights[z*cols+a])/(xs[b]-xs[a]);
   const dz=(heights[d*cols+x]-heights[c*cols+x])/(zs[d]-zs[c]);
   const m=32767/Math.sqrt(1+dx*dx+dz*dz);
   const q=3*p;
   pos[q]=xs[x];pos[q+1]=heights[k];pos[q+2]=zs[z];
   norm[q]=-dx*m;norm[q+1]=m;norm[q+2]=-dz*m;
   range[p]=Math.round(distances[k]);light[2*p]=cover[2*k];light[2*p+1]=cover[2*k+1];
  }
  points=undefined;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(pos,3));
  geometry.setAttribute('normal',new T.BufferAttribute(norm,3,true));
  geometry.setAttribute('mesaRange',new T.BufferAttribute(range,1));
  geometry.setAttribute('mesaLight',new T.BufferAttribute(light,2,true));
  geometry.boundingBox=new T.Box3(new T.Vector3(xs[left],lo,zs[top]),new T.Vector3(xs[right],hi,zs[bottom]));
  geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere());
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Fruita / 3DEP terrain';
  // Test the long terrain shader against opaque road, car and cliff depth.
  mesh.renderOrder=3;
  mesh.receiveShadow=true;
  geometry.setIndex(baseIndex);
  if(!low)registerSurveyTile(mesh,reflected);
  parent.add(mesh);
  if(levels.length>1)tiles.push({geometry,levels,indices,current:0});
 }
 function update(camera,pose){
  if(!camera?.position)return;
  const {x,z}=camera.position;
  const scale=(low?.0090:.0068)*Math.min(1.28,Math.max(.60,(camera.fov??53)/53));
  const speed=pose?.speed??0;
  const lead=Math.max(-96,Math.min(96,speed*1.25));
  const nextX=x+Math.sin(pose?.yaw??0)*lead,nextZ=z+Math.cos(pose?.yaw??0)*lead;
  let pending=null,worst=0;
  for(const tile of tiles){
   const {min,max}=tile.geometry.boundingBox;
   const distance=Math.hypot(Math.max(min.x-x,x-max.x,0),Math.max(min.z-z,z-max.z,0));
   const budget=.23+distance*scale;
   let level=tile.current;
   while(level>0&&tile.levels[level].error>budget*1.15)level--;
   while(level+1<tile.levels.length&&tile.levels[level+1].error<budget*.82)level++;
   // The survey itself is resident. Only the next strip's stitched indices
   // can still be missing. Prepare at most one ahead of a fast approach,
   // keeping both contact triangles and the actual LOD thresholds untouched.
   if(Math.abs(lead)>8&&level>0&&!tile.levels[level-1].attribute){
    const edge=Math.hypot(Math.max(min.x-nextX,nextX-max.x,0),Math.max(min.z-nextZ,nextZ-max.z,0));
    const miss=tile.levels[level].error-(.23+edge*scale)*1.15;
    if(miss>worst){pending=tile;worst=miss;}
   }
   if(level===tile.current)continue;
   tile.geometry.setIndex(tile.indices(tile.levels[level]));
   tile.current=level;
  }
  if(pending)pending.indices(pending.levels[pending.current-1]);
 }
 update({position:start});
 return update;
}
