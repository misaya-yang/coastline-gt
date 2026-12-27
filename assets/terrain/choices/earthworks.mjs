// Cut and fill only inside the road reservation. The open roads sit on
// different levels from the main loop. Feeding their equivalent lap metres
// into the main height survey would cut through the wrong side of the pass.
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const ease=(a,b,x)=>{const f=clamp((x-a)/(b-a),0,1);return f*f*(3-2*f);};
const mix=(a,b,t)=>a+(b-a)*t;
function interval(axis,v){
 let i=0,j=axis.length-1;
 while(j-i>1){
  const n=(i+j)>>1;
  if(axis[n]>v)j=n;else i=n;
 }
 return i;
}
function refine(axis,lo,hi,pitch){
 const out=[axis[lo]];
 for(let i=lo;i<hi;i++){
  const a=axis[i],b=axis[i+1],n=Math.ceil((b-a)/pitch);
  for(let j=1;j<n;j++)out.push(mix(a,b,j/n));
  out.push(b);
 }
 return out;
}
// Match the two triangles actually submitted, including their diagonal.
function triangle(xs,zs,x,z,i=interval(xs,x),j=interval(zs,z)){
 const u=clamp((x-xs[i])/(xs[i+1]-xs[i]),0,1),v=clamp((z-zs[j])/(zs[j+1]-zs[j]),0,1);
 const n=xs.length,k=i+j*n;
 return u+v<=1?[k,k+1,k+n,1-u-v,u,v]:[k+1+n,k+n,k+1,u+v-1,1-u,1-v];
}
const at=(a,[i,j,k,u,v,w],n=1,lane=0)=>a[i*n+lane]*u+a[j*n+lane]*v+a[k*n+lane]*w;
function corridor(road,margin){
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(let s=0;s<=road.length+1;s++){
  const p=road.sample(s);
  minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
  minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);
 }
 return {road,minX:minX-margin,maxX:maxX+margin,minZ:minZ-margin,maxZ:maxZ+margin};
}

// Do not change the DEM along an entire row or column to resolve a narrow
// service cut. Each inset inherits the old triangulated surface at the edge,
// and actually replaces its parent faces. No second surface or depth bias.
export function forkEarthworks(T,track,datum,axis,low){
 const id=track.circuitId,quay=id==='city',mesa=id==='desert';
 const radius=quay?12:mesa?25:19, resolution=low?2.35:1.65;
 const strips=track.branches.map(b=>corridor(b,radius+2));
 const nearMain=datum.near,nearBranch=track.nearbyBranch;
 // Existing placements query the reservation before emitting instances.
 // Keep the original survey completely independent of this clearance test.
 datum.near=(x,z)=>{
  const main=nearMain(x,z),hit=nearBranch(x,z);
  return hit&&hit.distance<radius&&hit.distance<main.d?{d:hit.distance,y:hit.y,branchId:hit.branchId}:main;
 };
 const cells=new Map(),n=axis.length;
 for(const strip of strips){
  const i0=interval(axis,strip.minX),i1=interval(axis,strip.maxX)+1;
  const j0=interval(axis,strip.minZ),j1=interval(axis,strip.maxZ)+1;
  const xs=refine(axis,i0,i1,resolution),zs=refine(axis,j0,j1,resolution);
  const count=xs.length*zs.length,geometry=new T.BufferGeometry();
  const pos=new T.Float32BufferAttribute(new Float32Array(count*3),3);
  const uv=new T.Float32BufferAttribute(new Float32Array(count*2),2);
  const color=new T.Float32BufferAttribute(new Float32Array(count*3),3);
  geometry.setAttribute('position',pos);geometry.setAttribute('uv',uv);geometry.setAttribute('color',color);
  const indices=[],inset={xs,zs,pos,color};
  // Replace only parent cells intersecting the reservation, not the entire
  // rectangle of a diagonal switchback. Keep the boundary on the old lattice.
  for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
   const x=axis[i],z=axis[j],dx=axis[i+1]-x,dz=axis[j+1]-z;
   const hit=strip.road.project(x+dx*.5,z+dz*.5);
   if(hit.distance>radius+Math.hypot(dx,dz)*.5)continue;
   const key=i+n*j;
   if(cells.has(key))throw Error('Overlapping terrain cuts at '+strip.road.id);
   cells.set(key,inset);
  }
  // Reuse the interpolation factors when the detailed elevation survey
  // arrives. Flat typed arrays avoid a retained object graph per vertex.
  const w=xs.length,knots=new Uint32Array(count*3),weights=new Float32Array(count*3);
  const target=new Float32Array(count),cut=new Float32Array(count),lift=new Float32Array(count),active=new Float32Array(count);
  const ix=xs.map(x=>interval(axis,x)),iz=zs.map(z=>interval(axis,z));
  for(let j=0;j<zs.length;j++)for(let i=0;i<w;i++){
   const x=xs[i],z=zs[j],k=i+j*w;
   const t=triangle(axis,axis,x,z,ix[i],iz[j]);
   for(let l=0;l<3;l++){knots[k*3+l]=t[l];weights[k*3+l]=t[l+3];}
   pos.setXYZ(k,x,0,z);uv.setXY(k,x*.112,z*.112);
   if(i+1<w&&j+1<zs.length&&cells.get(ix[i]+n*iz[j])===inset)
    indices.push(k,k+w,k+1,k+1,k+w,k+w+1);
   const q=nearBranch(x,z);
   if(!q||q.branchId!==strip.road.id||q.distance>=radius)continue;
   const margin=q.distance-q.width,main=nearMain(x,z);
   cut[k]=1-ease(q.width+2.75,radius-1.4+1.25*Math.sin(q.s*.075),q.distance);
   target[k]=Math.min(q.y-.63-.052*clamp(margin,0,4),main.d<track.width+4?main.y-.48:Infinity);
   // A piled ramp is above the wharf. Only excavate there, never raise the
   // surrounding freight yard into the deck.
   if(!quay)lift[k]=cut[k]*(1-ease(3,10,margin));
   active[k]=ease(0,1,margin)*cut[k]*(mesa?.18:quay?.09:.27);
  }
  function interpolate(a,k,size,l){
   const i=k*3;
   return a[knots[i]*size+l]*weights[i]+a[knots[i+1]*size+l]*weights[i+1]+a[knots[i+2]*size+l]*weights[i+2];
  }
  geometry.setIndex(indices);
  function update(source,runoff){
   const parent=source.attributes;
   for(const name of ['landformCurvature','alpineSurveyWeight','arroyos']){
    const src=name==='arroyos'?runoff:parent[name];
    if(!src)continue;
    if(!geometry.hasAttribute(name)){
     const ArrayType=src.array.constructor;
     geometry.setAttribute(name,new T.BufferAttribute(new ArrayType(count*src.itemSize),src.itemSize,src.normalized));
    }
    const dst=geometry.attributes[name],size=dst.itemSize;
    for(let k=0;k<count;k++)for(let l=0;l<size;l++)dst.array[k*size+l]=interpolate(src.array,k,size,l);
    dst.needsUpdate=true;
   }
   const face=mesa?[.40,.185,.098]:quay?[.15,.155,.16]:[.17,.153,.127];
   for(let k=0;k<count;k++){
    const original=interpolate(parent.position.array,k,3,1);
    const y=mix(original,target[k],target[k]<original?cut[k]:lift[k]);
    pos.setY(k,y);
    const exposure=Math.min(1,Math.abs(y-original)/3)*active[k];
    for(let l=0;l<3;l++)color.array[3*k+l]=mix(interpolate(parent.color.array,k,3,l),face[l],exposure);
   }
   pos.needsUpdate=color.needsUpdate=true;
   geometry.computeVertexNormals();
   const normals=geometry.attributes.normal;
   for(let k=0;k<count;k++){
    if(cut[k]>.999)continue;
    for(let l=0;l<3;l++)normals.array[3*k+l]=mix(interpolate(parent.normal.array,k,3,l),normals.array[3*k+l],cut[k]);
   }
   geometry.computeBoundingBox();geometry.computeBoundingSphere();
  }
  // The inset alone cannot see ridges beyond its boundary. Blend the
  // local horizon back into the regional one using the same bank taper.
  function blendHorizon(parent,local){
   for(let k=0;k<count;k++)for(let c=0;c<2;c++){
    const h=interpolate(parent,k,2,c),i=k*2+c;
    local[i]=Math.round(mix(h,local[i],cut[k]));
   }
  }
  Object.assign(strip,{geometry,update,blendHorizon});
 }
 return {
  has:k=>cells.has(k),
  update(source,runoff){for(const s of strips)s.update(source,runoff);},
  mount(group,material,label){
   for(const {road,geometry,blendHorizon} of strips){
    const mesh=new T.Mesh(geometry,material);
    mesh.name=label+' / Surveyed road cut / '+road.name;
    mesh.userData.forkCut=road.id;mesh.userData.blendHorizon=blendHorizon;
    mesh.receiveShadow=true;group.add(mesh);
   }
  },
  sample(x,z,i,j,site){
   const inset=cells.get(i+j*n);
   if(!inset)return;
   const t=triangle(inset.xs,inset.zs,x,z);
   const y=at(inset.pos.array,t,3,1);
   if(!site)return y;
   site.y=y;site.hab=0;
   site.r=at(inset.color.array,t,3,0);site.g=at(inset.color.array,t,3,1);site.b=at(inset.color.array,t,3,2);
   return site;
  }
 };
}
